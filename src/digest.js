// The name of an archive: the SHA-256 of its bytes, as sha256-<hex>, and how long it is.
// Read as a stream, so that an archive is never held whole.

import { createHash } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';

export default async function digest({ file }) {
  if (typeof file !== 'string' || !file) throw new Error('digest needs the path of a file.');
  const size = statSync(file).size;
  const hash = createHash('sha256');
  await new Promise((resolve, reject) => {
    createReadStream(file).on('data', (chunk) => hash.update(chunk)).on('end', resolve).on('error', reject);
  });
  return { digest: `sha256-${hash.digest('hex')}`, size };
}
