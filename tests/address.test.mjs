import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseName, isVersion, scopePath, entryPath, canPath, versionPath, rangePath, uploadPath, filesPath, listPath, runsPath, readAt, servedPath, atomPath, childPath, urnPath } from '../src/address.js';
import runs from '../src/runs.js';
import judge, { same, packageOf } from '../src/serves.js';

const refused = (run) => assert.throws(run, (error) => error.name === 'input.invalid');

test('a name is @scope/name, each part as G1 writes it', () => {
  assert.deepEqual(parseName('@acme/login'), { scope: 'acme', entry: 'login' });
  assert.deepEqual(parseName('@a.b_c-1/x'), { scope: 'a.b_c-1', entry: 'x' });
  for (const name of ['acme/login', '@acme', '@Acme/login', '@acme/Login', '@-acme/login', '@acme/.login', '@acme/a/b', `@${'a'.repeat(65)}/x`, '', null, '@acme/'])
    refused(() => parseName(name));
  assert.deepEqual(parseName('@acme', { scopeOnly: true }), { scope: 'acme' });
  refused(() => parseName('@acme/login', { scopeOnly: true }));
});

test('a version is exact, as G3 writes it', () => {
  for (const version of ['1.2.3', '0.0.0', '1.3.0-rc.1', '1.0.0-0', '1.0.0-a-b.c', '10.20.30-alpha.0.beta'])
    assert.equal(isVersion(version), true, version);
  for (const version of ['1.2', 'v1.2.3', '1.2.3+build', '01.2.3', '1.2.3-RC.1', '1.2.3-01', '1.2.3-', '1.2.3-a..b', '1.2.3-' + Array(11).fill('a').join('.'), '1'.repeat(16) + '.0.0', '^1.2.3', '', null])
    assert.equal(isVersion(version), false, String(version));
});

test('the paths of the requests', () => {
  assert.equal(scopePath('@acme'), '/api/v1/registry/@acme');
  assert.equal(entryPath('@acme/login'), '/api/v1/registry/@acme/login');
  assert.equal(canPath('@acme/login'), '/api/v1/registry/@acme/login/can');
  assert.equal(versionPath('@acme/login', '1.2.3'), '/api/v1/registry/@acme/login/1.2.3');
  refused(() => versionPath('@acme/login', '^1.2'));
  assert.equal(uploadPath('@acme/login', 'sha256-' + 'a'.repeat(64)), '/api/v1/registry/@acme/login/files/sha256-' + 'a'.repeat(64));
  refused(() => uploadPath('@acme/login', 'sha256-' + 'A'.repeat(64)));
  refused(() => uploadPath('@acme/login', 'a'.repeat(64)));
  assert.equal(filesPath('@acme/login', '1.2.3'), '/api/v1/registry/@acme/login/1.2.3/files/build');
});

test('a range is one part of the path, percent-encoded (G14)', () => {
  assert.equal(rangePath('@acme/login', '1.2.3'), '/api/v1/registry/@acme/login/1.2.3');
  assert.equal(rangePath('@acme/login', '^1.2'), '/api/v1/registry/@acme/login/%5E1.2');
  assert.equal(rangePath('@acme/login', '>=1.2.0 <2.0.0'), '/api/v1/registry/@acme/login/%3E%3D1.2.0%20%3C2.0.0');
  assert.equal(rangePath('@acme/login', '1.x || 2.x'), '/api/v1/registry/@acme/login/1.x%20%7C%7C%202.x');
  for (const range of ['files', 'can', '', '   ', 'x'.repeat(257), null]) refused(() => rangePath('@acme/login', range));
});

test('the listing takes a limit and a version to begin after (G13)', () => {
  assert.equal(listPath('@acme/login'), '/api/v1/registry/@acme/login');
  assert.equal(listPath('@acme/login', { limit: 50, after: '1.2.3' }), '/api/v1/registry/@acme/login?limit=50&after=1.2.3');
  for (const limit of [0, 101, 1.5, 'many']) refused(() => listPath('@acme/login', { limit }));
  refused(() => listPath('@acme/login', { after: '^1' }));
});

test('where a version is let run (F2), and what is sent', () => {
  assert.equal(runsPath('@acme/login', '1.2.3'), '/api/v1/registry/@acme/login/1.2.3/runs');
  refused(() => runsPath('@acme/login', '^1'));
  const file = 'package/dist/host/esm/index.js';
  assert.deepEqual(runs({ runs: true, file, flows: ['quote'] }), { runs: true, file, flows: ['quote'] });
  assert.deepEqual(runs({ runs: false, file, flows: ['quote'] }), { runs: false });
  assert.deepEqual(runs({ runs: false }), { runs: false });
  for (const flows of [[], undefined, null, 'quote', [''], [1]]) refused(() => runs({ runs: true, file, flows }));
  refused(() => runs({ runs: true, file: '', flows: ['quote'] }));
  refused(() => runs({ runs: 'yes', file, flows: ['quote'] }));
  // roles, direct and secrets go with runs: true (AS3, VT5); null is not saying them.
  const roles = { finance: ['group:group/administrators', 'user:1uWfK5VM5jRF'] };
  assert.deepEqual(runs({ runs: true, file, flows: ['quote'], roles, direct: true, secrets: { payment_key: 'stripe', mail: { secret: 'mail', version: 2 } } }),
    { runs: true, file, flows: ['quote'], roles, direct: true, secrets: { payment_key: 'stripe', mail: { secret: 'mail', version: 2 } } });
  assert.deepEqual(runs({ runs: true, file, flows: ['quote'], roles: null, direct: null, secrets: null }), { runs: true, file, flows: ['quote'] });
  assert.deepEqual(runs({ runs: true, file, flows: ['quote'], secrets: {} }), { runs: true, file, flows: ['quote'], secrets: {} });
  for (const bad of [{}, [], 'finance', { Finance: ['group:x'] }, { __proto__x: [] }, { finance: [] }, { finance: ['group/administrators'] }, { finance: ['user:a', 'user:a'] }]) {
    refused(() => runs({ runs: true, file, flows: ['quote'], roles: bad }));
  }
  refused(() => runs({ runs: true, file, flows: ['quote'], direct: 'yes' }));
  for (const bad of [[], 'x', { 'Pay-Key': 'x' }, { pay: '' }, { pay: { secret: 'x' } }, { pay: { secret: 'x', version: 0 } }, { pay: { secret: 'x', version: 1, extra: 1 } }]) {
    refused(() => runs({ runs: true, file, flows: ['quote'], secrets: bad }));
  }
  refused(() => runs({ runs: false, roles }));
});

test('an address is a host, then parts of a path', () => {
  assert.deepEqual(readAt('shop.localhost'), { at: 'shop.localhost', host: 'shop.localhost', parts: [], names: ['shop.localhost'] });
  assert.deepEqual(readAt('Shop.LocalHost/Quote/'), { at: 'shop.localhost/Quote', host: 'shop.localhost', parts: ['Quote'], names: ['shop.localhost', 'Quote'] });
  assert.deepEqual(readAt('api.localhost/v1/quote').names, ['api.localhost', 'v1', 'quote']);
  for (const at of ['', '  ', null, 'https://shop.localhost', 'shop.localhost:8080', 'shop.localhost:8080/a', 'shop.localhost/a?b=1', 'shop.localhost/a#top', 'shop.localhost/a//b', 'shop.localhost//', '/a', 'shop.localhost/./a', 'shop.localhost/a/..'])
    refused(() => readAt(at));
});

test('the paths of the gateway and of the atoms', () => {
  assert.equal(servedPath('Shop.localhost/quote/'), '/api/v1/gateway/served?at=shop.localhost%2Fquote');
  refused(() => servedPath('shop.localhost:80'));
  assert.equal(atomPath('i7wYmckpsoeA'), '/api/v1/atoms/i7wYmckpsoeA');
  refused(() => atomPath('../me'));
  assert.equal(childPath('i7wYmckpsoeA', 'shop.localhost'), '/api/v1/atoms/i7wYmckpsoeA/child/shop.localhost');
  assert.equal(childPath('i7wYmckpsoeA', 'a b?'), '/api/v1/atoms/i7wYmckpsoeA/child/a%20b%3F');
  refused(() => childPath('i7wYmckpsoeA', ''));
  assert.equal(urnPath('gateway'), '/api/v1/urn/gateway');
  assert.equal(urnPath('type/gateway.host'), '/api/v1/urn/type%2Fgateway.host');
});

test('what an address that is there is given', () => {
  const files = { files: { of: '@acme/shop', version: '^1', folder: 'package/dist/app/esm' } };
  const flow = { flow: { of: '@acme/shop', version: '1.0.0', flow: 'quote', methods: ['POST'] } };
  const other = { flow: { of: '@acme/other', flow: 'quote' } };
  assert.equal(same({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 }), true);
  assert.equal(same({ a: [1, 2] }, { a: [2, 1] }), false);
  assert.equal(packageOf(files), '@acme/shop');
  assert.equal(packageOf({ redirect: { to: 'https://x.example' } }), null);
  const at = 'shop.localhost';
  assert.deepEqual(judge({ at, fresh: true, there: files, asked: other }), { change: false, taken: null });
  assert.deepEqual(judge({ at, there: files, asked: null }), { change: false, taken: null });
  assert.deepEqual(judge({ at, there: undefined, asked: files }), { change: true, taken: null });
  assert.deepEqual(judge({ at, there: files, asked: JSON.parse(JSON.stringify({ files: { folder: 'package/dist/app/esm', version: '^1', of: '@acme/shop' } })) }), { change: false, taken: null });
  assert.deepEqual(judge({ at, there: files, asked: flow }), { change: true, taken: null });
  const taken = judge({ at, there: flow, asked: other });
  assert.equal(taken.change, false);
  assert.match(taken.taken, /serves the flow quote of @acme\/shop 1\.0\.0 now/);
  assert.match(taken.taken, /replace: true/);
  assert.deepEqual(judge({ at, there: flow, asked: other, replace: true }), { change: true, taken: null });
});

import { triggerDoc } from '../src/trigger.js';

test('triggerDoc: a trigger by a time or by a change, as Atom takes it (TR2, TR3, TR15)', () => {
  const runs = { of: '@acme/counter', flow: 'tidy', params: { older_than_days: 14 } };
  assert.deepEqual(triggerDoc({ name: 'nightly', runs, every: 86400, at: 10800 }),
    { name: 'nightly', type: 'trigger', every: 86400, at: 10800, runs });
  assert.deepEqual(triggerDoc({ name: 'on-orders', runs: { of: '@acme/shop' }, on: { under: 'Abc123', kinds: ['created'], types: ['order'] }, off: false }),
    { name: 'on-orders', type: 'trigger', on: { under: 'Abc123', kinds: ['created'], types: ['order'] }, off: false, runs: { of: '@acme/shop' } });
  // null is not saying it.
  assert.deepEqual(triggerDoc({ name: 'm', runs: { of: '@a/b' }, every: 60, at: null, on: null, off: null }), { name: 'm', type: 'trigger', every: 60, runs: { of: '@a/b' } });
  const bad = [
    { name: '', runs, every: 60 },
    { name: 'a/b', runs, every: 60 },
    { name: 'n', runs: 'x', every: 60 },
    { name: 'n', runs: { of: 'acme/counter' }, every: 60 },
    { name: 'n', runs: { of: '@a/b', what: 1 }, every: 60 },
    { name: 'n', runs: { of: '@a/b', params: [] }, every: 60 },
    { name: 'n', runs },
    { name: 'n', runs, every: 60, on: { under: 'x' } },
    { name: 'n', runs, every: 59 },
    { name: 'n', runs, every: 604801 },
    { name: 'n', runs, every: 60.5 },
    { name: 'n', runs, every: 60, at: 60 },
    { name: 'n', runs, on: { under: 'x' }, at: 0 },
    { name: 'n', runs, on: {} },
    { name: 'n', runs, on: { under: 'x', kinds: ['made'] } },
    { name: 'n', runs, on: { under: 'x', kinds: [] } },
    { name: 'n', runs, on: { under: 'x', types: ['a', 'a'] } },
    { name: 'n', runs, on: { under: 'x', where: 1 } },
    { name: 'n', runs, every: 60, off: 'no' },
  ];
  for (const said of bad) refused(() => triggerDoc(said));
});
