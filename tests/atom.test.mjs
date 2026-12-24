// The flows against an Atom that runs: each call is a call of a tool of the built MCP server,
// so what is checked is the flow as it is written, not the functions under it.
//
// Needs ATOM_URL and ATOM_TOKEN (fnetai/atom: `bun try/local.ts <folder> <port>` writes the
// token to <folder>/token). Without them the tests are skipped. Build first (fnet build).
//
// let-run, write-address of an address that runs a flow, and the request to it, need a token of
// an administrator that names flow.run (F1, F2); they are skipped when whoami says the token does
// not name it. ATOM_TOKEN_PLAIN, when set, is a token of the same Atom that does not name
// flow.run: one test shows that letting run is refused to it (permission.denied).

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';

const ready = Boolean(process.env.ATOM_URL && process.env.ATOM_TOKEN);
const program = fileURLToPath(new URL('../.workspace/bun/dist/cli/esm/index.js', import.meta.url));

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
let canRun = false;
before(async () => {
  if (!ready) return;
  atom = connect();
  guest = connect({ ...process.env, ATOM_TOKEN: '' });
  const me = await atom.call('whoami');
  canRun = Array.isArray(me.token?.permissions) && me.token.permissions.includes('flow.run');
});
after(() => { atom?.close(); guest?.close(); });

test('whoami says whose token this is', { skip: !ready }, async () => {
  const me = await atom.call('whoami');
  assert.equal(typeof me, 'object');
  assert.ok(JSON.stringify(me).includes('dev@atom.test') || me.user || me.name, JSON.stringify(me));
});

test('can-publish: the token may, the guest may not (G11)', { skip: !ready }, async () => {
  assert.equal((await atom.call('can-publish', { name })).publish, true);
  assert.equal((await guest.call('can-publish', { name })).publish, false);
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

  // Another content under the same number. (Not runtime: 'node': an Atom refuses that runtime
  // first, registry.runtime_unsupported, since Flownet supports Bun and Rust only.)
  await fails(atom.call('publish', { name, version: '1.0.0', doc: { ...doc, description: 'Another flow.' } }), 'version.exists');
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

/** A package whose archive holds package/dist/host/esm/index.js, where a Flownet build puts the file an Atom runs. */
function packHost(version, text) {
  const dir = mkdtempSync(join(tmpdir(), 'atom-registry-'));
  mkdirSync(join(dir, 'p', 'dist', 'host', 'esm'), { recursive: true });
  writeFileSync(join(dir, 'p', 'package.json'), JSON.stringify({ name: '@probe/host', version, files: ['dist'] }));
  writeFileSync(join(dir, 'p', 'dist', 'host', 'esm', 'index.js'), text);
  execFileSync('bun', ['pm', 'pack', '--destination', join(dir, 'out')], { cwd: join(dir, 'p'), stdio: 'ignore' });
  return join(dir, 'out', readdirSync(join(dir, 'out'))[0]);
}

// A file Atom may run (F5, F7): it imports nothing but Bun's own modules, and its default export
// is a class with flow(name) that gives { run(params) }.
const HOST = `import { createHash } from "node:crypto";
export default class Engine {
  constructor(context) { this.context = context || {}; }
  flow(name) {
    if (name !== "quote") throw new Error("No flow " + name);
    const request = this.context.request;
    return { run: async (params) => ({ quote: "q-" + createHash("sha256").update(String(params?.item ?? "")).digest("hex").slice(0, 8), item: params?.item ?? null, method: request?.method ?? null }) };
  }
}
`;

const hosted = `${scope}/quote`;
const host = `${scope.slice(1)}.localhost`;
const at = `${host}/api/quote`;
const servesQuote = (methods) => ({ flow: { of: hosted, version: '1.0.0', flow: 'quote', methods } });

test('let-run lets a version run, says it again, and takes it back (F2, F3)', { skip: !ready }, async (t) => {
  if (!canRun) return t.skip('the token does not name flow.run');
  await atom.call('publish', { name: hosted, version: '1.0.0', kind: 'fnet.flow', doc, file: packHost('1.0.0', HOST) });

  const said = await atom.call('let-run', { name: hosted, version: '1.0.0', flows: ['quote'] });
  assert.equal(said.version.version, '1.0.0');
  assert.deepEqual(said.version.runs, { file: 'package/dist/host/esm/index.js', flows: ['quote'] });

  const again = await atom.call('let-run', { name: hosted, version: '1.0.0', flows: ['quote'] });
  assert.deepEqual(again.version.runs, said.version.runs);
  assert.equal(again.version.id, said.version.id);
  assert.deepEqual((await atom.call('read', { name: hosted, range: '1.0.0' })).version.runs, said.version.runs);

  // roles go with it (AS3): a role to the administrators' group, which Atom writes by its id.
  const withRoles = await atom.call('let-run', { name: hosted, version: '1.0.0', flows: ['quote'], roles: { approver: ['group:group/administrators'] } });
  assert.deepEqual(Object.keys(withRoles.version.runs.roles), ['approver']);
  assert.match(withRoles.version.runs.roles.approver[0], /^group:/);
  // A version that declares no secrets cannot bind one (VT5): Atom says so, naming it.
  await assert.rejects(atom.call('let-run', { name: hosted, version: '1.0.0', flows: ['quote'], secrets: { pay_key: 'nothing' } }), /pay_key|input\.invalid|permission/);

  const back = await atom.call('let-run', { name: hosted, version: '1.0.0', runs: false });
  assert.equal(back.version.runs, false);

  // Let run again, for the address below.
  await atom.call('let-run', { name: hosted, version: '1.0.0', flows: ['quote'] });
});

test('let-run: a file that imports a package is unfit; no flow named is refused before a request (F3)', { skip: !ready }, async (t) => {
  if (!canRun) return t.skip('the token does not name flow.run');
  await atom.call('publish', { name: hosted, version: '1.0.1', doc, file: packHost('1.0.1', 'import x from "lodash";\nexport default class Engine { flow() { return { run: async () => x } } }\n') });
  await assert.rejects(atom.call('let-run', { name: hosted, version: '1.0.1', flows: ['quote'] }),
    (error) => /flow\.unfit \(400\)/.test(error.message) && error.message.includes('imports') && error.message.includes('"lodash"'), 'expected flow.unfit with imports, "lodash"');
  await fails(atom.call('let-run', { name: hosted, version: '1.0.0', flows: [] }), 'are not a list of at least one name');
});

test('let-run is refused to a token that does not name flow.run (F2)', { skip: !ready || !process.env.ATOM_TOKEN_PLAIN }, async () => {
  const plain = connect({ ...process.env, ATOM_TOKEN: process.env.ATOM_TOKEN_PLAIN });
  try {
    if (!(await plain.call('whoami')).token?.permissions?.includes('flow.run')) {
      await atom.call('publish', { name: `${scope}/plain`, version: '1.0.0', kind: 'fnet.flow', doc, file: packHost('1.0.0', HOST) });
      await fails(plain.call('let-run', { name: `${scope}/plain`, version: '1.0.0', flows: ['quote'] }), 'permission.denied');
    }
  } finally { plain.close(); }
});

test('write-address makes the host and the parts, then finds them the same (GW1, F1)', { skip: !ready }, async (t) => {
  if (!canRun) return t.skip('the token does not name flow.run');
  const made = await atom.call('write-address', { at: `${host.toUpperCase()}/api/quote/`, serves: servesQuote(['POST']) });
  assert.equal(made.at, at);
  assert.equal(made.did, 'made');
  assert.deepEqual(made.made, [host, 'api', 'quote']);
  assert.deepEqual(made.address.serves, servesQuote(['POST']));
  assert.equal(typeof made.address.id, 'string');
  assert.equal('was' in made, false);

  const same = await atom.call('write-address', { at, serves: { flow: { methods: ['POST'], flow: 'quote', version: '1.0.0', of: hosted } } });
  assert.equal(same.did, 'same');
  assert.deepEqual(same.made, []);
  assert.equal(same.address.id, made.address.id);

  const kept = await atom.call('write-address', { at });
  assert.equal(kept.did, 'same');
  assert.deepEqual(kept.address.serves, servesQuote(['POST']));
});

test('write-address changes what the same package serves, and says what was (W8)', { skip: !ready }, async (t) => {
  if (!canRun) return t.skip('the token does not name flow.run');
  const changed = await atom.call('write-address', { at, serves: servesQuote(['POST', 'GET']) });
  assert.equal(changed.did, 'changed');
  assert.deepEqual(changed.made, []);
  assert.deepEqual(changed.was, servesQuote(['POST']));
  assert.deepEqual(changed.address.serves, servesQuote(['POST', 'GET']));
});

/** One request to an address of the gateway, as a visitor sends it: its Host, no Origin. */
function visit(address, { method = 'GET', json } = {}) {
  const base = new URL(process.env.ATOM_URL);
  const [name, ...parts] = address.split('/');
  const body = json === undefined ? undefined : JSON.stringify(json);
  return new Promise((resolve, reject) => {
    const asked = httpRequest({
      host: base.hostname, port: base.port, method, path: `/${parts.join('/')}`,
      headers: { Host: `${name}:${base.port}`, ...(body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {}) },
    }, (response) => {
      let text = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => { text += chunk; });
      response.on('end', () => resolve({ status: response.statusCode, text }));
    });
    asked.on('error', reject);
    asked.end(body);
  });
}

test('served says the address runs the flow, and a request to it runs it (GW14, F13, F7)', { skip: !ready }, async (t) => {
  if (!canRun) return t.skip('the token does not name flow.run');
  const served = await atom.call('served', { at });
  assert.equal(served.serves, 'flow');
  assert.equal(served.version, '1.0.0');
  assert.equal(served.flow, 'quote');
  assert.equal(typeof served.address.id, 'string');
  assert.equal(served.nothing, undefined);

  const ran = await visit(at, { method: 'POST', json: { item: 'tea' } });
  assert.equal(ran.status, 200, ran.text);
  const value = JSON.parse(ran.text);
  assert.equal(value.item, 'tea');
  assert.equal(value.method, 'POST');
  assert.match(value.quote, /^q-[0-9a-f]{8}$/);

  await fails(atom.call('served', { at: `${host}/nothing/here` }), 'address.unknown');
});

test('write-address: another package is address.taken, unless replace is true', { skip: !ready }, async (t) => {
  if (!canRun) return t.skip('the token does not name flow.run');
  const other = `${scope}/other`;
  await atom.call('publish', { name: other, version: '1.0.0', kind: 'fnet.flow', doc });
  const asked = { flow: { of: other, flow: 'quote' } };
  await assert.rejects(atom.call('write-address', { at, serves: asked }),
    (error) => error.message.includes('address.taken') && error.message.includes(`the flow quote of ${hosted} 1.0.0`) && error.message.includes('replace: true'), 'expected address.taken');
  assert.deepEqual((await atom.call('write-address', { at })).address.serves, servesQuote(['POST', 'GET']));

  const replaced = await atom.call('write-address', { at, serves: asked, replace: true });
  assert.equal(replaced.did, 'changed');
  assert.deepEqual(replaced.was, servesQuote(['POST', 'GET']));
  assert.deepEqual(replaced.address.serves, asked);
});

test('write-address: what Atom refuses comes back with its field; a port is refused before a request', { skip: !ready }, async (t) => {
  await fails(atom.call('write-address', { at: `${host}:8791/api/quote`, serves: servesQuote(['POST']) }), 'has a port');
  if (!canRun) return t.skip('the token does not name flow.run');
  await assert.rejects(atom.call('write-address', { at: `${host}/api/other`, serves: { flow: { of: hosted, methods: ['FETCH'] } } }),
    (error) => error.message.includes('address.refused (400)') && error.message.includes('serves.flow.methods'), 'expected address.refused of serves.flow.methods');
});

test('host-lets says which host names the gateway answers; can-publish says runs (GW17, G11)', { skip: !ready }, async () => {
  const yes = await atom.call('host-lets', { name: 'shop.localhost' });
  assert.deepEqual(yes, { name: 'shop.localhost', lets: true });
  const no = await atom.call('host-lets', { name: 'shop.example.com' });
  assert.equal(no.lets, false);
  await fails(atom.call('host-lets', { name: 'Shop.localhost:8080' }), 'input.invalid');
  const can = await atom.call('can-publish', { name });
  assert.equal(typeof can.runs, 'boolean');
  assert.equal((await guest.call('can-publish', { name })).runs, false);
});

test('write-trigger makes a trigger, finds it the same, changes it, and leaves another package\'s (TR1 to TR3, TR15)', { skip: !ready }, async (t) => {
  if (!canRun) return t.skip('the token does not name flow.run');
  const trigger = `${scope.slice(1)}-every-hour`;
  const runs = { of: hosted, flow: 'quote', params: { item: 'tea' } };

  const made = await atom.call('write-trigger', { name: trigger, runs, every: 3600 });
  assert.equal(made.did, 'made');
  assert.deepEqual(made.trigger.doc, { name: trigger, type: 'trigger', every: 3600, runs });

  const same = await atom.call('write-trigger', { name: trigger, runs: { params: { item: 'tea' }, flow: 'quote', of: hosted }, every: 3600 });
  assert.equal(same.did, 'same');
  assert.equal(same.trigger.id, made.trigger.id);

  const changed = await atom.call('write-trigger', { name: trigger, runs, every: 86400, at: 10800 });
  assert.equal(changed.did, 'changed');
  assert.equal(changed.was.every, 3600);
  assert.deepEqual({ every: changed.trigger.doc.every, at: changed.trigger.doc.at }, { every: 86400, at: 10800 });

  const other = `${scope}/other`;
  await assert.rejects(atom.call('write-trigger', { name: trigger, runs: { of: other }, every: 3600 }),
    (error) => error.message.includes('trigger.taken') || (error.message.includes(`runs quote of ${hosted} now`) && error.message.includes('replace: true')), 'expected trigger.taken');
  const replaced = await atom.call('write-trigger', { name: trigger, runs: { of: other, flow: 'quote' }, every: 3600, replace: true });
  assert.equal(replaced.did, 'changed');
  assert.equal(replaced.was.runs.of, hosted);

  // By a change: under an atom this token may get.
  const root = await atom.call('whoami', {});
  assert.ok(root);
  await fails(atom.call('write-trigger', { name: `${trigger}-both`, runs, every: 3600, on: { under: 'x' } }), 'not both');
});
