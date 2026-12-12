import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseName, isVersion, scopePath, entryPath, canPath, versionPath, rangePath, uploadPath, filesPath, listPath } from '../src/address.js';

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
