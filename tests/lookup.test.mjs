import assert from 'node:assert/strict';
import test from 'node:test';

import { LookupError } from '../src/lib/ip.ts';
import { createDeviceCheck } from '../src/lookup/device.ts';
import { createHistory, readHistory } from '../src/lookup/history.ts';
import { createRefreshTriggers } from '../src/lookup/refresh.ts';
import { createSearch } from '../src/lookup/search.ts';

const v4 = { ip: '192.0.2.10', version: 4 };
const v6 = { ip: '2001:db8::10', version: 6 };
const dns = { leak: null, resolvers: [] };

test('only the newest search can change the result or add to history', async () => {
  const first = Promise.withResolvers();
  const saved = [];
  const states = [];
  const search = createSearch(
    (ip) => (ip === v4.ip ? first.promise : Promise.resolve(v6)),
    (state) => states.push(state),
    (ip) => saved.push(ip),
  );
  const pending = search.lookup(v4.ip);
  await search.lookup('2001:db8:0:0:0:0:0:10');
  first.resolve(v4);
  await pending;

  assert.deepEqual(saved, [v6.ip]);
  assert.deepEqual(states.at(-1), {
    status: 'ready',
    query: '2001:db8:0:0:0:0:0:10',
    location: v6,
  });
  assert.equal(states.length, 3);
});

test('returning home invalidates a pending error', async () => {
  const request = Promise.withResolvers();
  const states = [];
  const search = createSearch(
    () => request.promise,
    (state) => states.push(state),
    assert.fail,
  );
  const pending = search.lookup(v4.ip);
  search.reset();
  request.reject(new Error());
  await pending;

  assert.deepEqual(states, [{ status: 'loading', query: v4.ip }, { status: 'idle' }]);
});

test('retry keeps the query and does not add a history entry', async () => {
  const error = new LookupError('Invalid address', 400);
  const states = [];
  const search = createSearch(
    async () => {
      if (!states.some((state) => state.status === 'error')) throw error;
      return v4;
    },
    (state) => states.push(state),
    assert.fail,
  );
  await search.lookup(v4.ip);
  assert.deepEqual(states.at(-1), { status: 'error', query: v4.ip, error });
  await search.retry(v4.ip);
  assert.equal(states.at(-1).status, 'ready');
});

test('clearing history during a search does not restore old entries', async () => {
  const writes = [];
  const history = createHistory([v4.ip], (items) => writes.push(items));
  const request = Promise.withResolvers();
  const search = createSearch(
    () => request.promise,
    () => {},
    history.add,
  );
  const pending = search.lookup(v6.ip);
  history.clear();
  request.resolve(v6);
  await pending;
  assert.deepEqual(writes, [[], [v6.ip]]);
});

test('history is newest first, unique and capped at 20 entries', () => {
  const writes = [];
  const history = createHistory([], (items) => writes.push(items));
  for (let i = 1; i <= 21; i++) history.add(`192.0.2.${i}`);
  history.add(v4.ip);
  const items = writes.at(-1);
  assert.equal(items.length, 20);
  assert.equal(items[0], v4.ip);
  assert.equal(items[1], '192.0.2.21');
  assert.equal(items.at(-1), '192.0.2.2');
  history.remove(v4.ip);
  assert.deepEqual(writes.at(-1), items.slice(1));
});

test('history accepts the existing JSON format and tolerates unreadable data', () => {
  const saved = JSON.stringify([null, v4.ip, 3, v6.ip]);
  const history = readHistory(() => saved);
  assert.deepEqual(history, [v4.ip, v6.ip]);
  for (const data of [null, '{', '{}']) {
    const items = readHistory(() => data);
    assert.deepEqual(items, []);
  }
  const unreadable = readHistory(() => {
    throw new Error('Storage unavailable');
  });
  assert.deepEqual(unreadable, []);
});

test('the primary result ends the spinner before the other address or DNS arrives', async () => {
  const probe = Promise.withResolvers();
  const resolvers = Promise.withResolvers();
  const updates = [];
  const versions = [];
  const check = createDeviceCheck(
    {
      fetchLocation: async () => v4,
      probeAddress: (version) => {
        versions.push(version);
        return probe.promise;
      },
      testDnsLeak: () => resolvers.promise,
    },
    (patch) => updates.push(patch),
  );
  const pending = check.refresh();
  await Promise.resolve();
  assert.deepEqual(versions, [6]);
  assert.deepEqual(updates, [
    { refreshing: true, resolvers: { status: 'loading' } },
    { refreshing: false, result: { status: 'ready', location: v4 } },
  ]);

  resolvers.reject(new Error());
  probe.reject(new Error());
  await pending;
  const state = Object.assign({}, ...updates);
  assert.deepEqual(state.resolvers, { status: 'error' });
  assert.deepEqual(state.result, { status: 'ready', location: v4, otherAddress: null });
});

test('a refresh ignores earlier DNS and probe completions, even on failure', async () => {
  const probe = Promise.withResolvers();
  const resolvers = Promise.withResolvers();
  const updates = [];
  const check = createDeviceCheck(
    {
      fetchLocation: async () => (updates.length ? v6 : v4),
      probeAddress: (version) => (version === 6 ? probe.promise : Promise.resolve(v4.ip)),
      testDnsLeak: () => (updates.length ? Promise.resolve(dns) : resolvers.promise),
    },
    (patch) => updates.push(patch),
  );
  const first = check.load();
  await Promise.resolve();
  await check.refresh();
  const count = updates.length;
  probe.resolve(v6.ip);
  resolvers.reject(new Error());
  await first;
  assert.equal(updates.length, count);
  assert.deepEqual(Object.assign({}, ...updates), {
    refreshing: false,
    result: { status: 'ready', location: v6, otherAddress: v4.ip },
    resolvers: { status: 'ready', result: dns },
  });
});

test('a failed location does not block DNS or start an address probe', async () => {
  const updates = [];
  const check = createDeviceCheck(
    {
      fetchLocation: async () => {
        throw new Error('internal');
      },
      probeAddress: assert.fail,
      testDnsLeak: async () => dns,
    },
    (patch) => updates.push(patch),
  );
  await check.load();
  const state = Object.assign({}, ...updates);
  assert.equal(state.result.error.message, 'Something went wrong.');
  assert.equal(state.refreshing, false);
  assert.deepEqual(state.resolvers, { status: 'ready', result: dns });
});

test('cleanup invalidates all pending device work', async () => {
  const check = createDeviceCheck(
    { fetchLocation: async () => v6, probeAddress: assert.fail, testDnsLeak: async () => dns },
    assert.fail,
  );
  const pending = check.load();
  check.cancel();
  await pending;
});

test('only a transition to a changed, connected network refreshes', () => {
  let count = 0;
  const triggers = createRefreshTriggers(() => count++);
  triggers.network({ type: 'wifi', isConnected: true });
  triggers.network({ type: 'wifi', isConnected: true });
  triggers.network({ type: 'wifi', isConnected: false });
  assert.equal(count, 0);
  triggers.network({ type: 'wifi', isConnected: true });
  triggers.network({ type: 'cellular', isConnected: true });
  assert.equal(count, 2);
});

test('resume counts from the first inactive event and refreshes at 30 seconds', () => {
  let count = 0;
  const triggers = createRefreshTriggers(() => count++);
  triggers.appState('inactive', 0);
  triggers.appState('active', 29999);
  assert.equal(count, 0);
  triggers.appState('inactive', 40000);
  triggers.appState('background', 41000);
  triggers.appState('active', 70000);
  triggers.appState('active', 110000);
  assert.equal(count, 1);
});
