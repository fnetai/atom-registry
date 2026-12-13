// What a request that lets a version run sends (F2 of fnetai/atom, the-flows-atom-runs.md).
//
// runs: true sends { runs: true, file, flows }: the file of the archive Atom runs, and the
// flows of it that may run, at least one. runs: false sends { runs: false } and nothing else:
// it takes the saying back. What is not one of these is refused here, before a request is made.
// Which names a flow may have, and whether the file may run, is Atom's to judge (input.invalid,
// flow.unfit).

const refuse = (message) => Object.assign(new Error(message), { name: 'input.invalid' });

export default function runs({ runs, file, flows }) {
  if (runs === false) return { runs: false };
  if (runs !== true) throw refuse(`runs is ${JSON.stringify(runs)}; it is true (let it run) or false (take that back).`);
  if (typeof file !== 'string' || !file) throw refuse('The file is empty; give the path of the file in the archive that Atom runs (package/dist/host/esm/index.js).');
  if (!Array.isArray(flows) || flows.length === 0) throw refuse(`The flows ${JSON.stringify(flows ?? null)} are not a list of at least one name; say which flows of the file may run.`);
  for (const flow of flows) {
    if (typeof flow !== 'string' || !flow) throw refuse(`The flow ${JSON.stringify(flow)} is not a name of a flow.`);
  }
  return { runs: true, file, flows };
}
