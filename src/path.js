// The path of one request, by what it is about. A step of a flow calls this with `of`.
import { letsPath, scopePath, entryPath, canPath, versionPath, rangePath, uploadPath, filesPath, listPath, runsPath, servedPath, atomPath, childPath, urnPath } from './address.js';

export default function path({ of, name, scope, version, range, digest, archive, limit, after, at, id, child, urn }) {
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
    case 'lets': return letsPath(name);
    case 'runs': return runsPath(name, version);
    case 'served': return servedPath(at);
    case 'atom': return atomPath(id);
    case 'child': return childPath(id, child);
    case 'urn': return urnPath(urn);
    default: throw new Error(`path: no request is about ${JSON.stringify(of)}.`);
  }
}
