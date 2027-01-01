const fs = require('node:fs');
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const state = path.dirname(__dirname);
const tools = fs.realpathSync(path.join(__dirname, 'capture-tools'));
config.watchFolders.push(fs.realpathSync(path.join(__dirname, 'node_modules')), tools);
config.resolver.nodeModulesPaths = [path.join(__dirname, 'node_modules'), tools];
config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  if (!req.url.startsWith('/__preview/')) return middleware(req, res, next);
  if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) {
    console.error('Rejected non-local preview request');
    res.writeHead(403).end();
    return;
  }
  if (req.url === '/__preview/ready' && req.method === 'POST') {
    fs.writeFileSync(path.join(state, 'ready'), '');
    res.setHeader('Cache-Control', 'no-store');
    res.end(fs.existsSync(path.join(state, 'capture')) ? 'capture' : 'wait');
    return;
  }
  const match = /^\/__preview\/(light|dark)$/.exec(req.url);
  if (!match || req.method !== 'POST') return middleware(req, res, next);
  const file = path.join(state, 'home-' + match[1] + '.png');
  let body = '';
  req.setEncoding('ascii');
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > 8 * 1024 * 1024) req.destroy();
  });
  req.on('end', () => {
    fs.writeFileSync(file + '.part', body, 'base64');
    fs.renameSync(file + '.part', file);
    res.end('ok');
  });
};

module.exports = config;
