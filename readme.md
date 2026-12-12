# atom-registry

The registry of an [Atom](https://github.com/fnetai/atom), from a program: publish a version
of a flow or a node, read one by its number or by a range, list them, fetch the archive.

It is a Flownet flow project. Each thing a program does with the registry is one flow of
[src/index.yml](src/index.yml), so the same file gives it twice:

- to an **agent**, as a tool of the MCP server of this package;
- to a **program**, as a function of the library.

| Flow | Does |
| --- | --- |
| `whoami` | says whose token this is, and what it may do |
| `can-publish` | says whether the token could publish a new version of a name now |
| `make-scope` | makes a scope (`@acme`), owned by whoever asks |
| `publish` | publishes one version of `@scope/name`, with its archive when a file is given |
| `read` | reads a version, by its number or as the highest a range gives (`^1.2`) |
| `versions` | lists the versions of a name, highest first, in pages |
| `download` | fetches the archive of a version into a file, checked against its digest |
| `yank` | takes a version back from ranges (its number still reads), or gives it again |

## Which Atom, and as whom

```
export ATOM_URL=http://127.0.0.1:4280
export ATOM_TOKEN=atom_...        # made in Atom: POST /api/v1/me/tokens
```

A tool takes neither as an input: a token given to a tool would pass through the model that
calls it. A caller of the library may give `url` and `token`. The token of the environment
is sent to the Atom of the environment and to no other address.

## From a program

```js
import Engine from "@fnet/atom-registry";

const registry = new Engine();

const { version, again } = await registry.flow("publish").run({
  name: "@acme/login",
  version: "1.2.0",
  kind: "fnet.flow",                    // needed for the first version of a name
  doc: { runtime: "bun" },              // what the version says of itself
  file: "./login-1.2.0.tgz",            // as `bun pm pack` or `npm pack` makes it
});

const found = await registry.flow("read").run({ name: "@acme/login", range: "^1" });
await registry.flow("download").run({ name: "@acme/login", version: "^1", to: "./login.tgz" });
```

A failure is an error whose `name` is the name Atom gave it (`version.exists`,
`permission.denied`, `files.invalid` ...), with the `status` and the whole `answer` on it.
A version is published once; the same publish sent again is answered with the version that
is there (`again: true`).

Running a flow of a package by its name needs a package built with the Flownet CLI 1.37.0 or
later, which this one is.

## From an agent

```
ATOM_URL=... ATOM_TOKEN=... bunx @fnet/atom-registry --cli-mode mcp
```

or, in a checkout: `fnet build`, then `fnet cli --cli-mode mcp`.

## Check it

```
frun test
```

It checks the rules (names, versions, ranges, where a token may go), plays the tools as an
MCP client sees them, and, when `ATOM_URL` and `ATOM_TOKEN` are set, calls every flow
against that Atom. To run an Atom to try against, see `try/local.ts` in `fnetai/atom`.

What each flow asks and gives:
[.justai/expert/reference/atom-registry.md](.justai/expert/reference/atom-registry.md).
