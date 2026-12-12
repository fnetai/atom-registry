// Which Atom, and as whom: the address and the token of a request.
//
// A caller may give both. When it does not, they are read from the environment (ATOM_URL,
// ATOM_TOKEN), so that a tool of the MCP server never takes a token as one of its inputs: a
// secret given to a tool passes through the model that calls it.

export default function settings({ url, token } = {}) {
  const address = (url || process.env.ATOM_URL || '').trim().replace(/\/+$/, '');
  const secret = (token || process.env.ATOM_TOKEN || '').trim();
  if (!address) {
    const error = new Error('No address of an Atom: give url, or set ATOM_URL (for example http://127.0.0.1:4280).');
    error.name = 'settings.missing';
    throw error;
  }
  let parsed;
  try { parsed = new URL(address); }
  catch { parsed = null; }
  if (!parsed || !/^https?:$/.test(parsed.protocol)) {
    const error = new Error(`The address of the Atom, ${JSON.stringify(address)}, is not an http or https address.`);
    error.name = 'settings.invalid';
    throw error;
  }
  return { url: address, token: secret };
}
