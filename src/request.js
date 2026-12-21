// One request to Atom, and its answer.
//
// Atom answers a failure as { "error": "<name>" } with a status. Here that becomes an error
// whose name is that name (version.exists, files.unknown, permission.denied ...), with the
// status and the whole answer on it, so that a caller decides by the name and never by a text.
// Where the answer says which field is wrong (address.refused, flow.unfit), the message says it
// too, since that is what tells a person what to fix.

import settings from './settings.js';

const MESSAGES = {
  'token.unknown': 'Atom does not know this token.',
  'token.ended': 'This token has ended; make a new one.',
  'permission.denied': 'This token may not do that there.',
  'atom.not_found': 'Not there, or not for this token to see.',
  'input.invalid': 'Atom could not read the request.',
  'version.exists': 'That version is published already, with other content. A version is published once: raise the version.',
  'registry.kind_unknown': 'Atom has no such kind.',
  'registry.kind_mismatch': 'That name is an entry of another kind.',
  'files.unknown': 'Atom has no archive of that digest from this user for this name; send the archive first.',
  'files.invalid': 'Atom refused the archive: it is not what its digest says, not a gzip of one tar, or holds what an archive may not hold.',
  'files.too_many': 'The archive holds more entries than Atom takes.',
  'files.too_large': 'The archive is larger than Atom takes.',
  'files.withdrawn': 'That version was withdrawn; its files are gone.',
  'files.busy': 'Too many archives of this user are on their way at once.',
  'files.no_space': 'Atom has no room left for archives.',
  'atom.name_taken': 'A scope of that name, or one that reads the same, is there already.',
  'atom.too_many': 'That entry holds as many versions as it may.',
  'atom.changed': 'The atom was changed by someone else meanwhile; nothing was written. Read it again.',
  'atom.kept': 'Atom keeps that atom as it is.',
  'address.refused': 'Atom refused the address: a name or a serves that is not one, or the files or the flow of an entry this token may not get.',
  'address.unknown': 'No address there serves anything this token may get.',
  'flow.unfit': 'Atom will not let that file run: it is no file of the archive, is too long, is no module, or imports what is not Bun\'s own.',
  'trigger.refused': 'Atom refused the trigger: a part of it is not one a trigger takes.',
  'sign_in.again': 'Atom asks for the proof of signing in again; a token of an administrator that names flow.run needs none.',
  'sign_in.too_many': 'Too many tries; wait before the next.',
};

/** What a refusal names as wrong, in words: Atom's `field`, and the `import` of flow.unfit. */
function wrong(answer) {
  if (typeof answer?.field !== 'string') return '';
  const imported = typeof answer.import === 'string' ? `, ${JSON.stringify(answer.import)}` : '';
  return `What is wrong: ${answer.field}${imported}.`;
}

/**
 * @param {Object} input
 * @param {string} [input.url] - The address of the Atom (else ATOM_URL).
 * @param {string} [input.token] - The token (else ATOM_TOKEN). Without one the request is the guest's.
 * @param {string} input.method
 * @param {string} input.path - From address.js.
 * @param {Object} [input.json] - A body sent as JSON.
 * @param {*} [input.bytes] - A body sent as it is (an archive): a Blob, a file of Bun, a buffer.
 * @param {Object} [input.headers]
 * @param {string} [input.as] - How the answer is read: "json" (default) or "bytes".
 * @returns {Promise<{ status: number, body: *, headers: Object }>}
 */
export default async function request({ url, token, method = 'GET', path, json, bytes, headers = {}, as = 'json' }) {
  const to = settings({ url, token });
  const sent = { ...headers };
  if (to.token) sent.Authorization = `Bearer ${to.token}`;
  let body;
  if (json !== undefined) { sent['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  else if (bytes !== undefined) { sent['Content-Type'] = sent['Content-Type'] || 'application/gzip'; body = bytes; }

  let response;
  try { response = await fetch(`${to.url}${path}`, { method, headers: sent, body }); }
  catch (cause) {
    const error = new Error(`Atom at ${to.url} did not answer: ${cause?.message ?? cause}`, { cause });
    error.name = 'atom.unreachable';
    throw error;
  }

  if (response.ok || response.status === 304) {
    const answered = Object.fromEntries(response.headers.entries());
    if (as === 'bytes') return { status: response.status, body: response.status === 304 ? null : new Uint8Array(await response.arrayBuffer()), headers: answered };
    const text = await response.text();
    let value = null;
    if (text) {
      try { value = JSON.parse(text); }
      catch { value = text; }
    }
    return { status: response.status, body: value, headers: answered };
  }

  let answer = null;
  try { answer = await response.json(); }
  catch { /* an answer with nothing in it, as a body too long for the server gets */ }
  const name = typeof answer?.error === 'string' ? answer.error : `http.${response.status}`;
  const error = new Error([`${method} ${path}: ${name} (${response.status}).`, MESSAGES[name], wrong(answer)].filter(Boolean).join(' '));
  error.name = name;
  error.status = response.status;
  error.answer = answer;
  throw error;
}
