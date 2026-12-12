// Sends an archive under its digest (G16).
//
// The archive is sent whole, with its length known: Atom answers a refusal that depends on who
// asks or on the length before the body is read, and closes the connection. An archive is
// small (10 MiB at most unless the Atom says otherwise), so it is read into memory.
//
// Tried once more: when eight uploads of this user are on their way (files.busy), and when the
// connection was cut while sending, which is how a refusal before the body can look.
import { readFileSync } from 'node:fs';
import request from './request.js';

export default async function sendArchive({ url, token, path, file }) {
  const bytes = readFileSync(file);
  const send = async () => (await request({ url, token, method: 'PUT', path, bytes })).body;
  try { return await send(); }
  catch (error) {
    if (error.name !== 'files.busy' && error.name !== 'atom.unreachable') throw error;
    await new Promise((resolve) => setTimeout(resolve, error.name === 'files.busy' ? 2000 : 200));
    return send();
  }
}
