// A trigger of an Atom, written or found the same (fnetai/atom, the-triggers.md and
// the-triggers-by-a-change.md): an atom of the type trigger under the root triggers, named, that
// runs one flow of a version every so many seconds (every, at) or when an atom changes at or
// below a place (on). Writing one asks a token of an administrator that names flow.run.
//
// What is found there decides: nothing of that name, and it is made; the same, and nothing is
// written (writing a trigger again begins it anew, TR6, TR18, so a deploy that changes nothing
// leaves it as it was); one of this same package, and it is changed; one that runs another
// package is left, unless replace is true. A trigger is never removed here.
//
// The form is checked before a request, with Atom's rules repeated (TR2, TR3, TR15): what is
// finer (whether the flow may run, whether the place may be got) is Atom's to say.

import request from './request.js';
import { parseName, urnPath, childPath, atomPath } from './address.js';

const refuse = (message) => Object.assign(new Error(message), { name: 'input.invalid' });
const isPlainObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const KINDS = ['created', 'updated', 'moved', 'removed'];

/** The doc of a trigger, as Atom takes it, from what is said; refused with what is wrong. */
export function triggerDoc({ name, runs, every, at, on, off }) {
  if (typeof name !== 'string' || !name.trim() || name.length > 255 || name.includes('/')) throw refuse(`The trigger's name ${JSON.stringify(name)} is not a name: 1 to 255 characters, without a "/".`);
  if (!isPlainObject(runs)) throw refuse(`runs is ${JSON.stringify(runs)}; it says what the trigger runs, as an address does: { of: "@scope/name", flow, version, params }.`);
  const extra = Object.keys(runs).filter(key => !['of', 'version', 'flow', 'params'].includes(key));
  if (extra.length) throw refuse(`runs says ${extra.join(', ')}; it holds of, version, flow and params alone.`);
  parseName(runs.of);
  if (runs.flow !== undefined && (typeof runs.flow !== 'string' || !runs.flow)) throw refuse(`runs.flow is ${JSON.stringify(runs.flow)}; it is the name of a flow (main when it is not said).`);
  if (runs.version !== undefined && (typeof runs.version !== 'string' || !runs.version)) throw refuse(`runs.version is ${JSON.stringify(runs.version)}; it is a version or a range, in quotes.`);
  if (runs.params !== undefined && !isPlainObject(runs.params)) throw refuse(`runs.params is ${JSON.stringify(runs.params)}; it is an object, what the flow is run with each time.`);
  if (runs.params !== undefined && Buffer.byteLength(JSON.stringify(runs.params)) > 64 * 1024) throw refuse('runs.params is longer than 64 KiB as JSON writes it.');

  const byTime = every !== undefined && every !== null;
  const byChange = on !== undefined && on !== null;
  if (byTime === byChange) throw refuse(byTime ? 'A trigger says every (a time) or on (a change), not both.' : 'A trigger says every (seconds, 60 to 604800) or on ({ under: <id of an atom> }).');
  const doc = { name: name.trim(), type: 'trigger' };
  if (byTime) {
    if (!Number.isInteger(every) || every < 60 || every > 604800) throw refuse(`every is ${JSON.stringify(every)}; it is a whole number of seconds from 60 to 604800 (a week).`);
    doc.every = every;
    if (at !== undefined && at !== null) {
      if (!Number.isInteger(at) || at < 0 || at >= every) throw refuse(`at is ${JSON.stringify(at)}; it is a whole number of seconds from 0 to less than every (${every}).`);
      doc.at = at;
    }
  }
  else {
    if (at !== undefined && at !== null) throw refuse('at belongs to a trigger by a time (every); a trigger by a change has none.');
    if (!isPlainObject(on)) throw refuse(`on is ${JSON.stringify(on)}; it is { under: <id of an atom>, kinds?, types? }.`);
    const keys = Object.keys(on).filter(key => !['under', 'kinds', 'types'].includes(key));
    if (keys.length) throw refuse(`on says ${keys.join(', ')}; it holds under, kinds and types alone.`);
    if (typeof on.under !== 'string' || !on.under || Buffer.byteLength(on.under) > 255) throw refuse(`on.under is ${JSON.stringify(on.under)}; it is the id of the atom at or below which a change fires it.`);
    if (on.kinds !== undefined && (!Array.isArray(on.kinds) || on.kinds.length < 1 || on.kinds.length > 4 || !on.kinds.every(kind => KINDS.includes(kind)) || new Set(on.kinds).size !== on.kinds.length))
      throw refuse(`on.kinds is ${JSON.stringify(on.kinds)}; it is a list of one to four of ${KINDS.join(', ')}, each once.`);
    if (on.types !== undefined && (!Array.isArray(on.types) || on.types.length < 1 || on.types.length > 16 || !on.types.every(type => typeof type === 'string' && type && Buffer.byteLength(type) <= 255) || new Set(on.types).size !== on.types.length))
      throw refuse(`on.types is ${JSON.stringify(on.types)}; it is a list of one to sixteen type names, each once.`);
    doc.on = { under: on.under, ...(on.kinds ? { kinds: [...on.kinds] } : {}), ...(on.types ? { types: [...on.types] } : {}) };
  }
  if (off !== undefined && off !== null) {
    if (typeof off !== 'boolean') throw refuse(`off is ${JSON.stringify(off)}; it is true or false.`);
    doc.off = off;
  }
  doc.runs = { of: runs.of, ...(runs.version !== undefined ? { version: runs.version } : {}), ...(runs.flow !== undefined ? { flow: runs.flow } : {}), ...(runs.params !== undefined ? { params: runs.params } : {}) };
  return doc;
}

/** JSON with its keys in order, so that two docs that say the same compare the same. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (isPlainObject(value)) return `{${Object.keys(value).sort().map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`;
  return JSON.stringify(value);
}

/** What of a trigger's doc is the trigger's own: the keys a trigger takes. */
const own = (doc) => Object.fromEntries(['name', 'type', 'every', 'at', 'on', 'off', 'runs'].filter(key => doc?.[key] !== undefined).map(key => [key, doc[key]]));

/**
 * @returns {Promise<{ did: 'made'|'changed'|'same', trigger: { id: string, doc: Object }, was?: Object }>}
 */
export default async function writeTrigger({ url, token, name, runs, every, at, on, off, replace = false }) {
  const doc = triggerDoc({ name, runs, every, at, on, off });
  const root = (await request({ url, token, path: urnPath('triggers') })).body;
  let found = null;
  try { found = (await request({ url, token, path: childPath(root.id, doc.name) })).body; }
  catch (error) { if (error.name !== 'atom.not_found') throw error; }
  if (!found) {
    const made = (await request({ url, token, method: 'POST', path: '/api/v1/atoms', json: { parent_id: root.id, doc } })).body;
    return { did: 'made', trigger: { id: made.id, doc: own(made.doc) } };
  }
  const there = found.doc ?? {};
  if (there.type !== 'trigger')
    throw Object.assign(new Error(`The atom ${doc.name} under triggers is a ${there.type ?? 'thing'}, not a trigger; it is left as it is.`), { name: 'trigger.taken' });
  if (there.runs?.of !== doc.runs.of && replace !== true)
    throw Object.assign(new Error(`The trigger ${doc.name} runs ${there.runs?.flow ?? 'main'} of ${there.runs?.of ?? 'nothing'} now, which is not ${doc.runs.of}; write it again with replace: true to change it.`), { name: 'trigger.taken' });
  if (canonical(own(there)) === canonical(doc)) return { did: 'same', trigger: { id: found.id, doc: own(there) } };
  const changed = (await request({ url, token, method: 'PATCH', path: atomPath(found.id), json: { doc }, headers: { 'If-Match': `"${found.revision}"` } })).body;
  return { did: 'changed', trigger: { id: found.id, doc: own(changed.doc) }, was: own(there) };
}
