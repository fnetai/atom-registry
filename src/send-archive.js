// Sends an archive under its digest (G16). The bytes are read from the file as they are sent.
// A files.busy answer (eight uploads of this user on their way) is tried once more.
import { openAsBlob } from 'node:fs';
import request from './request.js';

export default async function sendArchive({ url, token, path, file }) {
  const send = async () => {
    const bytes = typeof Bun !== 'undefined' ? Bun.file(file) : await openAsBlob(file);
    return request({ url, token, method: 'PUT', path, bytes });
  };
  try { return (await send()).body; }
  catch (error) {
    if (error.name !== 'files.busy') throw error;
    await new Promise((resolve) => setTimeout(resolve, 2000));
    return (await send()).body;
  }
}
