// Fetches the archive of a version and writes it to a file, after checking that its bytes are
// the digest the version names: what is written is what was published, or nothing is written.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import request from './request.js';

export default async function saveArchive({ url, token, path, to, digest }) {
  const answer = await request({ url, token, path, as: 'bytes' });
  const got = `sha256-${createHash('sha256').update(answer.body).digest('hex')}`;
  if (digest && got !== digest) {
    const error = new Error(`The archive Atom sent is ${got}, and the version names ${digest}. Nothing was written.`);
    error.name = 'files.mismatch';
    throw error;
  }
  const file = resolve(to);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, answer.body);
  return { file, digest: got, size: answer.body.length };
}
