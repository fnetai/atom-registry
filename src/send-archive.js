// Sends an archive under its digest (G16).
//
// The archive is sent whole, with its length known: Atom answers a refusal that depends on who
// asks or on the length before the body is read, and closes the connection. An archive is
// small (10 MiB at most unless the Atom says otherwise), so it is read into memory.
//
// Two things are checked before any byte leaves: that there is a token (the guest sends no
// archive, G8, so without one the file would go out for nothing), and that the file is a gzip
// (an archive is the gzip of one tar). So a file that is no archive is not sent anywhere.
//
// Tried once more: when eight uploads of this user are on their way (files.busy), and when the
// connection was cut while sending, which is how a refusal before the body can look.
import { readFileSync } from 'node:fs';
import request from './request.js';
import settings from './settings.js';

const refuse = (name, message) => Object.assign(new Error(message), { name });

export default async function sendArchive({ url, token, path, file }) {
  if (!settings({ url, token }).token) throw refuse('token.missing', 'An archive is sent with a token (ATOM_TOKEN, or token beside url): the guest sends none.');
  const bytes = readFileSync(file);
  if (bytes.length < 2 || bytes[0] !== 0x1f || bytes[1] !== 0x8b) throw refuse('files.invalid', `${file} is not a gzip: the archive of a version is a .tgz, as bun pm pack or npm pack makes it.`);
  const send = async () => (await request({ url, token, method: 'PUT', path, bytes })).body;
  try { return await send(); }
  catch (error) {
    if (error.name !== 'files.busy' && error.name !== 'atom.unreachable') throw error;
    await new Promise((resolve) => setTimeout(resolve, error.name === 'files.busy' ? 2000 : 200));
    return send();
  }
}
