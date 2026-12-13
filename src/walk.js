// The atoms of an address of the gateway, found or made (fnetai/atom, the-gateway.md, GW1).
//
// The gateway has no request that writes: an address is an atom. The root is found by its urn
// (gateway), the host is its child of that name, and each part of the path the child of the one
// before. What is not there is made, with a request about atoms: the host as a gateway.host, a
// part as a gateway.address. Atoms made on the way say no serves; the last is made with
// `serves` when one is given.
//
// This is one function and not a loop of the flow: each step depends on the answer before it
// (found, or not there and made), which reads more plainly here.

import request from './request.js';
import { readAt, urnPath, childPath } from './address.js';

/**
 * @returns {Promise<{ at: string, atom: Object, fresh: boolean, made: string[] }>} The last
 * atom (with its doc and revision), whether it was made now, and the names of all that were.
 */
export default async function walk({ url, token, at, serves }) {
  const address = readAt(at);
  const root = (await request({ url, token, path: urnPath('gateway') })).body;
  const made = [];
  let atom = root;
  let fresh = false;
  for (const [index, name] of address.names.entries()) {
    const last = index === address.names.length - 1;
    let found = null;
    try { found = (await request({ url, token, path: childPath(atom.id, name) })).body; }
    catch (error) { if (error.name !== 'atom.not_found') throw error; }
    if (found) { atom = found; fresh = false; continue; }
    const doc = { name, type: index === 0 ? 'gateway.host' : 'gateway.address', ...(last && serves ? { serves } : {}) };
    atom = (await request({ url, token, method: 'POST', path: '/api/v1/atoms', json: { parent_id: atom.id, doc } })).body;
    made.push(name);
    fresh = true;
  }
  return { at: address.at, atom, fresh, made };
}
