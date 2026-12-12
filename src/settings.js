// Which Atom, and as whom: the address and the token of a request.
//
// A caller of the library may give both. When it gives neither, they are read from the
// environment (ATOM_URL, ATOM_TOKEN): that is how a tool of the MCP server gets them, so that a
// token is never an input of a tool, where it would pass through the model that calls it.
//
// The token of the environment goes to the Atom of the environment and to no other: a caller
// that names another address without a token asks as the guest. Otherwise whoever can set the
// address of one call (a model that was talked into it) would be sent the token.

const trimmed = (value) => (typeof value === 'string' ? value.trim() : '');
const address = (value) => trimmed(value).replace(/\/+$/, '');

export default function settings({ url, token } = {}) {
  const own = address(process.env.ATOM_URL);
  const to = address(url) || own;
  if (!to) {
    const error = new Error('No address of an Atom: give url, or set ATOM_URL (for example http://127.0.0.1:4280).');
    error.name = 'settings.missing';
    throw error;
  }
  let parsed;
  try { parsed = new URL(to); }
  catch { parsed = null; }
  if (!parsed || !/^https?:$/.test(parsed.protocol)) {
    const error = new Error(`The address of the Atom, ${JSON.stringify(to)}, is not an http or https address.`);
    error.name = 'settings.invalid';
    throw error;
  }
  const secret = trimmed(token) || (to === own ? trimmed(process.env.ATOM_TOKEN) : '');
  return { url: to, token: secret };
}
