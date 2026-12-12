import { test } from 'node:test';
import assert from 'node:assert/strict';
import settings from '../src/settings.js';

const withEnv = (env, run) => {
  const before = { ATOM_URL: process.env.ATOM_URL, ATOM_TOKEN: process.env.ATOM_TOKEN };
  for (const key of ['ATOM_URL', 'ATOM_TOKEN']) { if (env[key] === undefined) delete process.env[key]; else process.env[key] = env[key]; }
  try { return run(); }
  finally { for (const key of ['ATOM_URL', 'ATOM_TOKEN']) { if (before[key] === undefined) delete process.env[key]; else process.env[key] = before[key]; } }
};

test('the address and the token come from the environment when none is given', () => {
  withEnv({ ATOM_URL: 'http://127.0.0.1:4280/', ATOM_TOKEN: ' atom_x ' }, () => {
    assert.deepEqual(settings(), { url: 'http://127.0.0.1:4280', token: 'atom_x' });
    assert.deepEqual(settings({ url: '', token: '' }), { url: 'http://127.0.0.1:4280', token: 'atom_x' });
  });
});

test('the token of the environment goes to the Atom of the environment alone', () => {
  withEnv({ ATOM_URL: 'http://127.0.0.1:4280', ATOM_TOKEN: 'atom_x' }, () => {
    assert.deepEqual(settings({ url: 'https://elsewhere.example' }), { url: 'https://elsewhere.example', token: '' });
    assert.deepEqual(settings({ url: 'http://127.0.0.1:4280/' }), { url: 'http://127.0.0.1:4280', token: 'atom_x' });
    assert.deepEqual(settings({ url: 'https://elsewhere.example', token: 'atom_y' }), { url: 'https://elsewhere.example', token: 'atom_y' });
  });
});

test('no address, or one that is no http address, is refused', () => {
  withEnv({}, () => {
    assert.throws(() => settings(), (error) => error.name === 'settings.missing');
    assert.throws(() => settings({ url: 'ftp://atom.example' }), (error) => error.name === 'settings.invalid');
    assert.throws(() => settings({ url: 'not an address' }), (error) => error.name === 'settings.invalid');
  });
});
