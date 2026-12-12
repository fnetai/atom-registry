// The path of one request, by what it is about. A step of a flow calls this with `of`.
import { scopePath, entryPath, canPath, versionPath, rangePath, uploadPath, filesPath, listPath } from './address.js';

export default function path({ of, name, scope, version, range, digest, archive, limit, after }) {
  switch (of) {
    case 'me': return '/api/v1/me';
    case 'scope': return scopePath(scope);
    case 'entry': return entryPath(name);
    case 'can': return canPath(name);
    case 'version': return versionPath(name, version);
    case 'range': return rangePath(name, range);
    case 'upload': return uploadPath(name, digest);
    case 'files': return filesPath(name, version, archive || 'build');
    case 'list': return listPath(name, { limit, after });
    default: throw new Error(`path: no request is about ${JSON.stringify(of)}.`);
  }
}
