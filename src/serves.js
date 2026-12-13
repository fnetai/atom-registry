// Whether the address that is there is given what is asked, and how. An address made now was
// made with what is asked, so there is nothing to judge.
//
// - no serves asked: nothing is changed (write-address never takes a serves away);
// - what is there equals what is asked, as JSON values (the order of keys does not matter):
//   nothing is sent;
// - it says no serves: it is given the one asked;
// - it says another: it is changed when replace is true, or when both are of the same package
//   (the `of` of files or of flow, equal on both sides); otherwise it is taken
//   (address.taken), and nothing is sent.

/** The same JSON value, the order of the keys of an object aside. */
export function same(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((one, index) => same(one, b[index]));
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && same(a[key], b[key]));
}

/** The package a serves is of: the `of` of its files or its flow, else null. */
export function packageOf(serves) {
  const of = serves?.files?.of ?? serves?.flow?.of;
  return typeof of === 'string' ? of : null;
}

/** What a serves gives, in words. */
export function describe(serves) {
  const version = (said) => (said.version ? ` ${said.version}` : '');
  if (serves?.files) return `the files of ${serves.files.of}${version(serves.files)}`;
  if (serves?.flow) return `the flow ${serves.flow.flow ?? 'main'} of ${serves.flow.of}${version(serves.flow)}`;
  if (serves?.redirect) return `a redirect to ${serves.redirect.to ?? JSON.stringify(serves.redirect)}`;
  return JSON.stringify(serves);
}

/** @returns {{ change: boolean, taken: string | null }} */
export default function judge({ at, fresh, there, asked, replace }) {
  if (fresh || !asked) return { change: false, taken: null };
  if (there === undefined || there === null) return { change: true, taken: null };
  if (same(there, asked)) return { change: false, taken: null };
  const of = packageOf(there);
  if (replace === true || (of !== null && of === packageOf(asked))) return { change: true, taken: null };
  return {
    change: false,
    taken: `The address ${at} serves ${describe(there)} now, which is not ${describe(asked)}; write it again with replace: true to change it (address.taken). Nothing was sent.`,
  };
}
