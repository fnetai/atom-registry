// Where a registry request goes: the path of a scope, an entry, a version, a range or an
// archive, as the contract of Atom's registry writes them (fnetai/atom, the-registry.md).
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

export default { parseName, isVersion, scopePath, entryPath, canPath, versionPath, rangePath, uploadPath, filesPath, listPath };
