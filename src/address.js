// Where a request goes: the path of a scope, an entry, a version, a range or an archive, as the
// contract of Atom's registry writes them (fnetai/atom, the-registry.md); of what a version is
// let run (the-flows-atom-runs.md, F2); and of the atoms of the gateway and what an address
// serves (the-gateway.md, GW1 and GW14).
//
// A name is @scope/name (G1), a version an exact semantic version (G3), a range one part of the
// path, percent-encoded (G14). What is not one of these is refused here, before a request is
// made: Atom would answer input.invalid, and the message here can say which part was wrong.

const PART = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const NUMBER = '(?:0|[1-9][0-9]{0,14})';
const PRERELEASE_PART = '(?:0|[1-9][0-9]*|[0-9]*[a-z-][a-z0-9-]*)';
const VERSION = new RegExp(`^${NUMBER}\\.${NUMBER}\\.${NUMBER}(?:-${PRERELEASE_PART}(?:\\.${PRERELEASE_PART}){0,9})?$`);
const DIGEST = /^sha256-[0-9a-f]{64}$/;

const ROOT = '/api/v1/registry';

function refuse(what, value, why) {
  const error = new Error(`${what} ${JSON.stringify(value)} ${why}`);
  error.name = 'input.invalid';
  return error;
}

/** Splits "@scope/name" (or "@scope") into its parts, checked as G1 writes them. */
export function parseName(name, { scopeOnly = false } = {}) {
  if (typeof name !== 'string') throw refuse('The name', name, 'is not a text; a name is @scope/name.');
  const match = /^@([^/]+)(?:\/([^/]+))?$/.exec(name);
  if (!match) throw refuse('The name', name, 'is not @scope/name.');
  const [, scope, entry] = match;
  if (!PART.test(scope)) throw refuse('The scope of', name, 'is not 1 to 64 of a-z, 0-9, "-", "." and "_", beginning with a letter or a digit.');
  if (scopeOnly) {
    if (entry !== undefined) throw refuse('The scope', name, 'has a name after it; a scope is @scope.');
    return { scope };
  }
  if (entry === undefined) throw refuse('The name', name, 'has no name after its scope; a name is @scope/name.');
  if (!PART.test(entry)) throw refuse('The name part of', name, 'is not 1 to 64 of a-z, 0-9, "-", "." and "_", beginning with a letter or a digit.');
  return { scope, entry };
}

/** True when the text is an exact version as G3 writes it. */
export function isVersion(text) {
  return typeof text === 'string' && text.length <= 64 && VERSION.test(text);
}

export function scopePath(scope) {
  return `${ROOT}/@${parseName(scope, { scopeOnly: true }).scope}`;
}

export function entryPath(name) {
  const { scope, entry } = parseName(name);
  return `${ROOT}/@${scope}/${entry}`;
}

export function canPath(name) {
  return `${entryPath(name)}/can`;
}

export function versionPath(name, version) {
  if (!isVersion(version)) throw refuse('The version', version, 'is not an exact version (x.y.z, with an optional lower-case prerelease, no "v" and no build part).');
  return `${entryPath(name)}/${version}`;
}

/** A version or a range, as one part of the path. Atom reads and judges the range itself. */
export function rangePath(name, what) {
  if (isVersion(what)) return versionPath(name, what);
  if (typeof what !== 'string' || !what.trim()) throw refuse('The range', what, 'is empty; give a version or a range such as ^1.2.');
  if (what === 'files' || what === 'can') throw refuse('The range', what, 'is a request of its own, not a range.');
  if (new TextEncoder().encode(what).length > 256) throw refuse('The range', what, 'is longer than 256 bytes.');
  return `${entryPath(name)}/${encodeURIComponent(what)}`;
}

export function uploadPath(name, digest) {
  if (typeof digest !== 'string' || !DIGEST.test(digest)) throw refuse('The digest', digest, 'is not sha256-<64 lower-case hex>.');
  return `${entryPath(name)}/files/${digest}`;
}

export function filesPath(name, version, which = 'build') {
  if (!/^[a-z][a-z0-9-]{0,31}$/.test(which)) throw refuse('The archive', which, 'is not a name of an archive (build).');
  return `${versionPath(name, version)}/files/${which}`;
}

export function listPath(name, { limit, after } = {}) {
  const query = new URLSearchParams();
  if (limit !== undefined && limit !== null && limit !== '') {
    const count = Number(limit);
    if (!Number.isInteger(count) || count < 1 || count > 100) throw refuse('The limit', limit, 'is not a whole number from 1 to 100.');
    query.set('limit', String(count));
  }
  if (after !== undefined && after !== null && after !== '') {
    if (!isVersion(after)) throw refuse('The version to begin after,', after, 'is not an exact version.');
    query.set('after', after);
  }
  const text = query.toString();
  return `${entryPath(name)}${text ? `?${text}` : ''}`;
}

/** Where a version is let run, or that is taken back (F2). */
export function runsPath(name, version) {
  return `${versionPath(name, version)}/runs`;
}

/**
 * Reads an address of the gateway: a host name, then optionally parts of a path
 * (shop.localhost, api.localhost/quote). A `/` at its end is taken off and the host is
 * lower-cased. What cannot be an address at all is refused here; which names a host may have,
 * and what a part may hold, is Atom's to judge (address.refused, with its field).
 */
export function readAt(at) {
  if (typeof at !== 'string' || !at.trim()) throw refuse('The address', at, 'is empty; give a host, then parts of a path if any: shop.localhost, or api.localhost/quote.');
  if (at.includes('://')) throw refuse('The address', at, 'has a scheme; give the host and the path alone: shop.localhost/quote.');
  if (/[?#]/.test(at)) throw refuse('The address', at, 'has a "?" or a "#"; an address is a host and a path, without a query.');
  const text = at.endsWith('/') ? at.slice(0, -1) : at;
  const [host, ...parts] = text.split('/');
  if (!host) throw refuse('The address', at, 'has no host before its path.');
  if (host.includes(':')) throw refuse('The host of', at, 'has a port; an address is named without one.');
  for (const part of parts) {
    if (part === '') throw refuse('The address', at, 'has an empty part (two "/" together).');
    if (part === '.' || part === '..') throw refuse('The address', at, `has a part ${JSON.stringify(part)}; a part names a child, and "." and ".." name none.`);
  }
  const lower = host.toLowerCase();
  return { at: [lower, ...parts].join('/'), host: lower, parts, names: [lower, ...parts] };
}

/** What an address serves now (GW14). */
export function servedPath(at) {
  return `/api/v1/gateway/served?at=${encodeURIComponent(readAt(at).at)}`;
}

const ATOM_ID = /^[A-Za-z0-9_-]{1,64}$/;

function atomId(id) {
  if (typeof id !== 'string' || !ATOM_ID.test(id)) throw refuse('The id of the atom', id, 'is not one.');
  return id;
}

/** An atom by its id, and the place of a change of it. */
export function atomPath(id) {
  return `/api/v1/atoms/${atomId(id)}`;
}

/** The child of an atom by its name, the name one part of the path. */
export function childPath(id, name) {
  if (typeof name !== 'string' || !name) throw refuse('The name of the child', name, 'is empty.');
  return `${atomPath(id)}/child/${encodeURIComponent(name)}`;
}

/** An atom by its urn, a "/" of it written %2F. */
export function urnPath(urn) {
  if (typeof urn !== 'string' || !urn) throw refuse('The urn', urn, 'is empty.');
  return `/api/v1/urn/${encodeURIComponent(urn)}`;
}

/** Whether a host may be named so (GW17): the name as one query value; Atom judges its form. */
export function letsPath(name) {
  if (typeof name !== 'string' || !name.trim()) throw refuse('The host name', name, 'is empty; give a host name: shop.localhost.');
  return `/api/v1/gateway/lets?name=${encodeURIComponent(name.trim())}`;
}

export default { letsPath, parseName, isVersion, scopePath, entryPath, canPath, versionPath, rangePath, uploadPath, filesPath, listPath, runsPath, readAt, servedPath, atomPath, childPath, urnPath };
