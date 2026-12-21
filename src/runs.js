// What a request that lets a version run sends (F2 of fnetai/atom, the-flows-atom-runs.md).
//
// runs: true sends { runs: true, file, flows }: the file of the archive Atom runs, and the
// flows of it that may run, at least one. runs: false sends { runs: false } and nothing else:
// it takes the saying back. What is not one of these is refused here, before a request is made.
// Which names a flow may have, and whether the file may run, is Atom's to judge (input.invalid,
// flow.unfit).
//
// With runs: true, three more may go in the same request:
// - roles: who answers the asks of the version's flows (AS3 of the-asks.md): a role name, as an
//   ask's `of` says it, to 1 to 32 targets, each `user:<id>` or `group:<id or urn>`.
// - direct: true lets an ask name `user:` and `group:` targets itself (AS3).
// - secrets: the version's declared secret names, each to a secret of the Vault by name, or to
//   { secret, version } to hold one version (VT5 of the-vault.md). {} takes every binding back.
// Atom takes the place of what it held for roles; for secrets, leaving them out keeps what was
// bound. null is the same as not saying it. Whether a user, a group or a secret is there is Atom's to say.

const refuse = (message) => Object.assign(new Error(message), { name: 'input.invalid' });

const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const ROLE = /^[a-z0-9._-]{1,64}$/;
const RESERVED = new Set(['__proto__', 'constructor', 'prototype']);
const SECRET_NAME = /^[a-z][a-z0-9_]{0,63}$/;

function checkRoles(roles) {
  if (!isPlainObject(roles)) throw refuse(`roles is ${JSON.stringify(roles)}; it is an object of role names, each to a list of targets ({ finance: ["group:group/administrators"] }).`);
  const names = Object.keys(roles);
  if (names.length < 1 || names.length > 32) throw refuse(`roles names ${names.length} roles; it names 1 to 32.`);
  for (const name of names) {
    if (!ROLE.test(name) || RESERVED.has(name)) throw refuse(`The role ${JSON.stringify(name)} is not a role name: 1 to 64 of a-z 0-9 . _ -.`);
    const targets = roles[name];
    if (!Array.isArray(targets) || targets.length < 1 || targets.length > 32) throw refuse(`The role ${name} is given ${JSON.stringify(targets)}; it is a list of 1 to 32 targets, each user:<id> or group:<id or urn>.`);
    if (new Set(targets).size !== targets.length) throw refuse(`The role ${name} names a target twice.`);
    for (const target of targets) {
      if (typeof target !== 'string' || !/^(user|group):.+$/.test(target)) throw refuse(`The target ${JSON.stringify(target)} of the role ${name} is not user:<id> or group:<id or urn>.`);
    }
  }
}

function checkSecrets(secrets) {
  if (!isPlainObject(secrets)) throw refuse(`secrets is ${JSON.stringify(secrets)}; it is an object of the version's secret names, each to a secret of the Vault ({ payment_key: "stripe-live" }).`);
  const names = Object.keys(secrets);
  if (names.length > 64) throw refuse(`secrets names ${names.length} secrets; it names at most 64.`);
  for (const name of names) {
    if (!SECRET_NAME.test(name)) throw refuse(`The secret name ${JSON.stringify(name)} is not one a version declares: 1 to 64 of a-z 0-9 _, beginning with a letter.`);
    const to = secrets[name];
    if (typeof to === 'string' && to) continue;
    if (isPlainObject(to) && typeof to.secret === 'string' && to.secret && Number.isInteger(to.version) && to.version > 0 && Object.keys(to).every((key) => key === 'secret' || key === 'version')) continue;
    throw refuse(`The secret ${name} is bound to ${JSON.stringify(to)}; it is bound to a secret's name, or to { secret, version }.`);
  }
}

export default function runs({ runs, file, flows, roles, direct, secrets }) {
  if (runs === false) {
    if (roles != null || direct != null || secrets != null) throw refuse('runs false takes the saying back, with its roles and secrets; it says nothing else.');
    return { runs: false };
  }
  if (runs !== true) throw refuse(`runs is ${JSON.stringify(runs)}; it is true (let it run) or false (take that back).`);
  if (typeof file !== 'string' || !file) throw refuse('The file is empty; give the path of the file in the archive that Atom runs (package/dist/host/esm/index.js).');
  if (!Array.isArray(flows) || flows.length === 0) throw refuse(`The flows ${JSON.stringify(flows ?? null)} are not a list of at least one name; say which flows of the file may run.`);
  for (const flow of flows) {
    if (typeof flow !== 'string' || !flow) throw refuse(`The flow ${JSON.stringify(flow)} is not a name of a flow.`);
  }
  const body = { runs: true, file, flows };
  if (roles != null) {
    checkRoles(roles);
    body.roles = roles;
  }
  if (direct != null) {
    if (typeof direct !== 'boolean') throw refuse(`direct is ${JSON.stringify(direct)}; it is true or false.`);
    body.direct = direct;
  }
  if (secrets != null) {
    checkSecrets(secrets);
    body.secrets = secrets;
  }
  return body;
}
