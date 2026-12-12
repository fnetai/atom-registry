// The flows against an Atom that runs: each call is a call of a tool of the built MCP server,
// so what is checked is the flow as it is written, not the functions under it.
//
// Needs ATOM_URL and ATOM_TOKEN (fnetai/atom: `bun try/local.ts <folder> <port>` writes the
// token to <folder>/token). Without them the tests are skipped. Build first (fnet build).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';

const ready = Boolean(process.env.ATOM_URL && process.env.ATOM_TOKEN);
const program = fileURLToPath(new URL('../.workspace/dist/cli/esm/index.js', import.meta.url));

/** An MCP client over the standard streams of the built program: enough to call tools. */
function connect(env = process.env) {
  const child = spawn('bun', [program, '--cli-mode', 'mcp'], { env, stdio: ['pipe', 'pipe', 'ignore'] });
  const waiting = new Map();
  let next = 1;
  createInterface({ input: child.stdout }).on('line', (line) => {
    let message;
    try { message = JSON.parse(line); } catch { return; }
    const done = waiting.get(message.id);
    if (done) { waiting.delete(message.id); done(message); }
  });
  const ask = (method, params) => new Promise((resolve) => {
    const id = next++;
    waiting.set(id, resolve);
    child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
  });
  const started = ask('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'atom-registry-tests', version: '1' } })
    .then(() => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`));
  return {
    /** What the tool gave; a tool that failed throws its text. */
    async call(name, args = {}) {
      await started;
      const { result, error } = await ask('tools/call', { name, arguments: args });
      if (error) throw new Error(error.message);
      const text = result.content?.[0]?.text ?? '';
      if (result.isError) throw new Error(text);
      return JSON.parse(text);
    },
    close() { child.kill(); },
  };
}

const fails = (promise, name) => assert.rejects(promise, (error) => error.message.includes(name), `expected ${name}`);

// A scope of this run alone, so that the tests can be run again on the same Atom.
const scope = `@t${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
const name = `${scope}/login`;
const doc = { flownet: { cli: '1.36.0' }, runtime: 'bun', description: 'A flow that signs a person in.' };

let atom;
let guest;
before(() => {
  if (!ready) return;
  atom = connect();
  guest = connect({ ...process.env, ATOM_TOKEN: '' });
});
after(() => { atom?.close(); guest?.close(); });

test('whoami says whose token this is', { skip: !ready }, async () => {
  const me = await atom.call('whoami');
  assert.equal(typeof me, 'object');
  assert.ok(JSON.stringify(me).includes('dev@atom.test') || me.user || me.name, JSON.stringify(me));
});

test('can-publish: the token may, the guest may not (G11)', { skip: !ready }, async () => {
  assert.deepEqual(await atom.call('can-publish', { name }), { publish: true });
  assert.deepEqual(await guest.call('can-publish', { name }), { publish: false });
});

test('make-scope makes a scope once, and answers it again (G4)', { skip: !ready }, async () => {
  const made = await atom.call('make-scope', { scope });
  assert.equal(made.scope.name, scope);
  assert.equal(typeof made.scope.id, 'string');
  const again = await atom.call('make-scope', { scope });
  assert.equal(again.scope.id, made.scope.id);
});

test('publish makes the entry and the version; the same publish may be sent again (G4 to G6)', { skip: !ready }, async () => {
  const first = await atom.call('publish', { name, version: '1.0.0', kind: 'fnet.flow', doc });
  assert.equal(first.again, false);
  assert.equal(first.scope.name, scope);
  assert.deepEqual({ name: first.entry.name, kind: first.entry.kind }, { name: 'login', kind: 'fnet.flow' });
  assert.equal(first.version.version, '1.0.0');
  assert.deepEqual(first.version.doc, doc);
  assert.deepEqual(first.version.files, {});
  assert.equal(first.version.yanked, false);

  // The same again, its keys in another order: answered with what is there.
  const again = await atom.call('publish', { name, version: '1.0.0', kind: 'fnet.flow', doc: { description: doc.description, runtime: 'bun', flownet: { cli: '1.36.0' } } });
  assert.equal(again.again, true);
  assert.equal(again.version.id, first.version.id);

  await fails(atom.call('publish', { name, version: '1.0.0', doc: { ...doc, runtime: 'node' } }), 'version.exists');
});

test('a later version may leave the kind out; another kind is refused (G5)', { skip: !ready }, async () => {
  const later = await atom.call('publish', { name, version: '1.1.0', doc });
  assert.equal(later.entry.kind, 'fnet.flow');
  await atom.call('publish', { name, version: '2.0.0-rc.1', doc });
  await fails(atom.call('publish', { name, version: '1.2.0', kind: 'fnet.node', doc }), 'registry.kind_mismatch');
  await fails(atom.call('publish', { name: `${scope}/other`, version: '1.0.0', kind: 'fnet.nothing', doc }), 'registry.kind_unknown');
  await fails(atom.call('publish', { name: `${scope}/nokind`, version: '1.0.0', doc }), 'input.invalid');
});

test('read gives a version by its number, or the highest in a range (G14)', { skip: !ready }, async () => {
  const read = async (range) => (await atom.call('read', { name, range })).version.version;
  assert.equal(await read('1.0.0'), '1.0.0');
  assert.equal(await read('^1'), '1.1.0');
  assert.equal(await read('>=1.0.0 <2.0.0'), '1.1.0');
  assert.equal(await read('*'), '1.1.0');               // a prerelease is given only when it is named
  assert.equal(await read('2.0.0-rc.1'), '2.0.0-rc.1');
  assert.equal(await read('^2.0.0-rc.0'), '2.0.0-rc.1');
  await fails(atom.call('read', { name, range: '^3' }), 'atom.not_found');
  await fails(atom.call('read', { name, range: 'not a range' }), 'input.invalid');
});

test('versions lists them highest first, in pages (G13)', { skip: !ready }, async () => {
  const page = await atom.call('versions', { name, limit: 2 });
  assert.deepEqual(page.versions.map((one) => one.version), ['2.0.0-rc.1', '1.1.0']);
  assert.equal(page.next, '1.1.0');
  const rest = await atom.call('versions', { name, limit: 2, after: page.next });
  assert.deepEqual(rest.versions.map((one) => one.version), ['1.0.0']);
  assert.equal(rest.next, null);
});

test('yank takes a version back from ranges, not from its number (G15)', { skip: !ready }, async () => {
  const taken = await atom.call('yank', { name, version: '1.1.0' });
  assert.equal(taken.version.yanked, true);
  assert.equal((await atom.call('read', { name, range: '^1' })).version.version, '1.0.0');
  assert.equal((await atom.call('read', { name, range: '1.1.0' })).version.yanked, true);
  const given = await atom.call('yank', { name, version: '1.1.0', yanked: false });
  assert.equal(given.version.yanked, false);
  assert.equal((await atom.call('read', { name, range: '^1' })).version.version, '1.1.0');
});

test('what the guest may not see is not there (G11)', { skip: !ready }, async () => {
  await fails(guest.call('read', { name, range: '1.0.0' }), 'atom.not_found');
  await fails(guest.call('publish', { name, version: '9.0.0', kind: 'fnet.flow', doc }), 'atom.not_found');
});

/** A small package, packed as the CLI packs a build: `bun pm pack`, the layout of `npm pack`. */
function pack(version, text) {
  const dir = mkdtempSync(join(tmpdir(), 'atom-registry-'));
  mkdirSync(join(dir, 'p', 'dist'), { recursive: true });
  writeFileSync(join(dir, 'p', 'package.json'), JSON.stringify({ name: '@probe/files', version, files: ['dist/*'] }));
  writeFileSync(join(dir, 'p', 'dist', 'index.js'), text);
  execFileSync('bun', ['pm', 'pack', '--destination', join(dir, 'out')], { cwd: join(dir, 'p'), stdio: 'ignore' });
  const file = join(dir, 'out', readdirSync(join(dir, 'out'))[0]);
  return { dir, file, digest: `sha256-${createHash('sha256').update(readFileSync(file)).digest('hex')}` };
}

test('publish sends the archive, and download brings the same bytes back (G16 to G20)', { skip: !ready }, async () => {
  const files = `${scope}/files`;
  const packed = pack('1.0.0', 'export default 1;\n');

  const first = await atom.call('publish', { name: files, version: '1.0.0', kind: 'fnet.node', doc, file: packed.file });
  assert.equal(first.again, false);
  assert.equal(first.version.files.build.digest, packed.digest);
  assert.equal(first.version.files.build.size, readFileSync(packed.file).length);
  assert.equal(first.version.files.build.count, 2);     // package.json and dist/index.js

  // The same publish again: the archive is sent again (it may), and the version is answered.
  const again = await atom.call('publish', { name: files, version: '1.0.0', kind: 'fnet.node', doc, file: packed.file });
  assert.equal(again.again, true);

  // Other bytes under the same number are another publish.
  const other = pack('1.0.0', 'export default 2;\n');
  await fails(atom.call('publish', { name: files, version: '1.0.0', doc, file: other.file }), 'version.exists');

  const to = join(packed.dir, 'back', 'files-1.0.0.tgz');
  const saved = await atom.call('download', { name: files, version: '1.0.0', to });
  assert.equal(saved.digest, packed.digest);
  assert.deepEqual(readFileSync(to), readFileSync(packed.file));

  // By a range: the highest version it gives is the one fetched.
  const next = pack('1.1.0', 'export default 3;\n');
  await atom.call('publish', { name: files, version: '1.1.0', doc, file: next.file });
  const latest = await atom.call('download', { name: files, version: '^1', to: join(packed.dir, 'back', 'latest.tgz') });
  assert.equal(latest.digest, next.digest);
});

test('a version without files has none to fetch; the guest fetches nothing (G20)', { skip: !ready }, async () => {
  await fails(atom.call('download', { name, version: '1.0.0', to: join(tmpdir(), 'never.tgz') }), 'was published without files');
  await fails(guest.call('download', { name: `${scope}/files`, version: '1.0.0', to: join(tmpdir(), 'never.tgz') }), 'atom.not_found');
});
