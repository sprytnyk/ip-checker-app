import assert from 'node:assert/strict';
import test from 'node:test';

import { createIpApi } from '../src/lib/api.ts';
import { LookupError } from '../src/lib/ip.ts';

const address = { ip: '2001:db8::10', version: 6 };
const location = { ...address, country: 'Ukraine', city: 'Kyiv', org: 'Example' };
const response = { ...location, iso_code: 'UA' };

test('location requests distinguish this device from an encoded lookup', async () => {
  const requests = [];
  const api = createIpApi(async (url, init) => {
    requests.push({ path: new URL(url).pathname, cache: init.cache });
    return Response.json(response);
  }, assert.fail);

  await api.fetchLocation();
  assert.deepEqual(await api.fetchLocation(address.ip), { ...location, isoCode: 'UA' });
  assert.deepEqual(requests, [
    { path: '/api/ip/', cache: 'no-store' },
    { path: '/api/ip/2001%3Adb8%3A%3A10/', cache: 'no-store' },
  ]);
});

test('the protocol probe discards addresses from the wrong IP version', async () => {
  const api = createIpApi(async () => Response.json(address), assert.fail);
  assert.equal(await api.probeAddress(4), null);
  assert.equal(await api.probeAddress(6), address.ip);
});

test('DNS collects the result for the same ID after six failed lookups', async () => {
  const requests = [];
  const api = createIpApi(
    async (url) => {
      const { hostname, pathname } = new URL(url);
      if (pathname === '/') {
        requests.push(hostname.split('.')[0]);
        throw new Error('NXDOMAIN');
      }
      requests.push(pathname);
      return Response.json({ leak: null, resolvers: [{ ...response, same_network: null }] });
    },
    (size) => new Uint8Array(size).fill(10),
  );

  const id = '0a'.repeat(16);
  assert.deepEqual(await api.testDnsLeak(), {
    leak: null,
    resolvers: [{ ...location, isoCode: 'UA', sameNetwork: null }],
  });
  assert.deepEqual(requests, [
    ...Array.from({ length: 6 }, (_, index) => `${id}-${index}`),
    `/api/dns/${id}/`,
  ]);
});

test('HTTP errors preserve status and readable server details', async () => {
  for (const [status, detail, message] of [
    [400, 'Bad address', 'Bad address'],
    [422, [{ msg: 'Invalid IP' }], 'Invalid IP'],
    [500, null, 'Request failed.'],
  ]) {
    const api = createIpApi(async () => Response.json({ detail }, { status }), assert.fail);
    await assert.rejects(api.fetchLocation(), new LookupError(message, status));
  }
});

test('an unreadable success response cannot become a lookup result', async () => {
  const api = createIpApi(async () => new Response('invalid'), assert.fail);
  await assert.rejects(api.fetchLocation(), new LookupError('Request failed.'));
});

test('connection failures and request timeouts have distinct messages', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const api = createIpApi(async (url, { signal }) => {
    if (url.endsWith('/api/ip/')) throw new Error();
    return new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error()));
    });
  }, assert.fail);
  await assert.rejects(api.fetchLocation(), /Couldn't reach the server/);
  const pending = api.fetchLocation(address.ip);
  t.mock.timers.tick(10000);
  await assert.rejects(pending, /timed out/);
});
