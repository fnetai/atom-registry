---
tags:
  - atom-registry
  - atom
  - registry
  - flownet
  - flow
  - mcp
  - library
  - publish
  - gateway
  - reference

summary: |
  The reference for `@fnet/atom-registry`, the client of the registry of an Atom. It is a
  Flownet flow project: each request to the registry is a flow, a tool of the MCP server and a
  function of the library. This document covers where the address and the token come from and
  where a token may go, each flow (whoami, can-publish, make-scope, publish, read, versions,
  download, yank, let-run, served, write-address, host-lets) with what it takes, asks, gives and how it
  fails, the archive of a version, letting a version run and writing the address of the
  gateway that serves it, using it from a program and from an agent, how it is checked, and
  its limits.

queries:
  # Questions
  - "How do I publish a version of a flow or a node into an Atom?"
  - "How do I read a version from the registry of an Atom by a range?"
  - "How do I download the archive of a version from an Atom?"
  - "Where does @fnet/atom-registry take the token from?"
  - "Why does a tool of atom-registry not take a token?"
  - "What does publish return when the version is already there?"
  - "Which errors does the Atom registry client give?"
  - "How do I check whether my token may publish into a scope?"
  - "What archive does the Atom registry take?"
  - "How do I take back a version I published into an Atom?"
  - "How do I let a version run in an Atom from a program?"
  - "How do I write an address of an Atom's gateway from a program?"
  - "How do I make an address of an Atom run a flow?"
  - "Why does write-address say address.taken?"
  - "How do I ask whether an Atom would answer a host name?"
  - "Could this token let a version run, asked before publishing?"
  - "host-lets"
  - "GET /api/v1/gateway/lets"
  - "can-publish runs"
  - "How do I change what an address of the gateway serves?"
  - "What does an address of an Atom serve now?"
  - "Why is let-run refused with permission.denied?"
  - "Why does let-run say flow.unfit?"
  - "Which file of the archive does an Atom run?"

  # Noun/keyword phrases
  - "@fnet/atom-registry"
  - "engine.flow publish"
  - "ATOM_URL"
  - "ATOM_TOKEN"
  - "version.exists"
  - "files.unknown"
  - "token.missing"
  - "can-publish"
  - "yank a version"
  - "sha256 digest of an archive"
  - "let-run"
  - "write-address"
  - "served"
  - "flow.run"
  - "address.taken"
  - "address.refused"
  - "flow.unfit"
  - "atom.changed"
  - "package/dist/host/esm/index.js"

  # Imperative/task forms
  - "Publish into an Atom from a program"
  - "Fetch the archive of a version and check its digest"
  - "List the versions of a name in an Atom"
  - "Give an agent the registry of an Atom as MCP tools"
  - "Let a published version run in an Atom"
  - "Write the address of the gateway that serves a flow"
  - "Replace what an address of the gateway serves"

  # Symptoms
  - "No address of an Atom: give url, or set ATOM_URL"
  - "is not @scope/name"
  - "An archive is sent with a token"
  - "is not a gzip"
  - "was published without files; there is no archive to fetch"
  - "Atom at ... did not answer"
  - "are not a list of at least one name"
  - "has a port; an address is named without one"
  - "write it again with replace: true to change it (address.taken)"
  - "What is wrong: serves.flow.methods"
  - "What is wrong: imports"
---

# `@fnet/atom-registry`

The registry of an Atom keeps what Flownet builds, each thing under a name (`@scope/name`)
with its versions, and each version with what it says of itself (`doc`) and the archive of
its build. Its rules are in `fnetai/atom`, `.justai/expert/contract/the-registry.md` (G1 to
G23). This package is the client: one flow for each request. It also says that a version may
run and writes the address of the gateway that serves it (`the-flows-atom-runs.md`, F1 to
F14, and `the-gateway.md`, GW1 to GW16, in the same folder).

## Which Atom, and as whom

| | From |
| --- | --- |
| the address | `url` given by the caller, else `ATOM_URL` |
| the token | `token` given by the caller, else `ATOM_TOKEN` |

- **A tool takes neither.** The tools of the MCP server have no `url` and no `token` among
  their inputs: a token given to a tool would pass through the model that calls it. They read
  the environment the server was started with.
- **The token of the environment goes to the Atom of the environment alone.** A call that
  names another address without a token asks there as the guest. Otherwise whoever can set
  the address of one call would be sent the token.
- **Without a token** a request is the guest's: it reads what is public, and publishes
  nothing.
- No address at all: `No address of an Atom: give url, or set ATOM_URL ...` (the error is
  named `settings.missing`).

A token is made in Atom by a signed-in user (`POST /api/v1/me/tokens`), with the permissions
and the atoms it names. For a machine: a token bound to one scope, with `atom.create` and
`atom.get`, publishes there and nowhere else.

## The flows

Every flow takes `url` and `token` besides what is listed (library callers only).

| Flow | Takes | Asks | Gives |
| --- | --- | --- | --- |
| `whoami` | | `GET /api/v1/me` | `{ user, guest, token }` |
| `can-publish` | `name` | `GET .../@scope/name/can` | `{ publish: true \| false }` |
| `make-scope` | `scope` (`@acme`) | `PUT .../@scope` | `{ scope }` |
| `publish` | `name`, `version`, `kind`, `doc`, `file` | `PUT .../files/sha256-<hex>` when `file` is given, then `PUT .../@scope/name/<version>` | `{ scope, entry, version, again }` |
| `read` | `name`, `range` | `GET .../@scope/name/<version or range>` | `{ scope, entry, version }` |
| `versions` | `name`, `limit` (20), `after` | `GET .../@scope/name?limit=&after=` | `{ scope, entry, versions, next }` |
| `download` | `name`, `version` (or a range), `to` | `read`, then `GET .../<version>/files/build` | `{ file, digest, size }` |
| `yank` | `name`, `version`, `yanked` (true) | `PUT .../<version>/yanked` | `{ scope, entry, version }` |
| `let-run` | `name`, `version`, `flows`, `file` (`package/dist/host/esm/index.js`), `runs` (true) | `PUT .../<version>/runs` | `{ scope, entry, version }` |
| `served` | `at` | `GET /api/v1/gateway/served?at=` | `{ address: { id }, serves, open: { guest }, ... }` |
| `write-address` | `at`, `serves`, `replace` (false) | `GET /api/v1/urn/gateway`, then `GET /api/v1/atoms/<id>/child/<name>` for the host and each part, `POST /api/v1/atoms` for each that is missing, `PATCH /api/v1/atoms/<id>` for a change | `{ at, did, address: { id, serves }, made, was }` |
| `host-lets` | `name` | `GET /api/v1/gateway/lets?name=` | `{ name, lets }` |

A version is `{ id, version, doc, files, yanked, withdrawn, published_at, published_by }`, with
`files` as `{ build: { digest, size, count } }` or `{}`, and `runs` as `{ file, flows }` or
`false` (what an administrator said, F2).

### `publish`

- **`kind`** says what the name is: `fnet.flow`, `fnet.node`, `fnet.form`, `fnet.package` or
  `fnet.resource`. The first version of a name must say it; later ones may leave it out.
- **`doc`** is what the version says of itself, an object. It may not hold `name`, `type`,
  `files`, `yanked`, `withdrawn` or `system`: those are Atom's.
- **`file`** is the path of the archive of the build. The flow takes its SHA-256, sends the
  bytes under that digest, and publishes the version naming it. Without `file` the version
  has no files.
- **It makes what is missing**: the scope and the entry, when the token may.
- **`again`** is `true` when the version was there already with the same kind, `doc` and
  files: the same publish may be sent again, for instance after a lost answer. Anything else
  under a number that is taken fails with `version.exists`: a version never changes; raise
  the version.

### `read` and `download`

`range` is an exact version or a range as npm writes it (`^1.2`, `~1.2.3`,
`>=1.0.0 <2.0.0`, `1.x`, `*`, sets joined by `||`). The highest version that satisfies it is
given. A prerelease is given only by a range that names one of the same `x.y.z`, and a
version that was taken back by no range, though its exact number still reads.

`download` reads the version first, fetches the archive, and compares the SHA-256 of the
bytes with the digest the version names before it writes: what is written is what was
published, or nothing is written (`files.mismatch`). A version published without files:
`... was published without files; there is no archive to fetch.`

## Letting a version run, and its address

An address of the gateway serves one thing (GW6): the files of a version (`files`), a
`redirect`, or a `flow`, where a request runs one flow of a version and is answered with what
it returns. For a flow two things are needed, and both are an administrator's: the version
is let run (`let-run`), and the address names it (`write-address`). Publishing alone runs
nothing.

### `let-run`

- **What it means.** Atom runs `file` in a process of its own, as the account Atom runs as,
  with no wall around it: the code can do what that account can. So it asks a token of a
  member of the administrators that names `flow.run`; anyone else who may get the entry is
  `permission.denied`.
- **`flows`** are the flows of the file that may run: a list of at least one name, refused
  here before any request otherwise (`input.invalid`, `The flows [] are not a list of at
  least one name ...`).
- **`file`** is the path of the file in the archive, with `package/` before it as the archive
  has it. `package/dist/host/esm/index.js` is where a Flownet build puts the one file an Atom
  runs (`features: host: true` of the Flownet CLI). Its default export is a class whose
  `flow(name)` gives `{ run(params) }`.
- **Atom looks at the file first**: it must be a file of the archive, at most 16 MiB, a
  module, and import nothing but Bun's own modules. Else `flow.unfit` with `field` (`file`,
  or `imports` and the `import` named), which the message says: `... flow.unfit (400). ...
  What is wrong: imports, "lodash".`
- **Said again as it is**, it changes nothing and answers the same. **`runs: false`** sends
  `{ runs: false }` alone and takes it back; no `flows` are needed.
- It answers the version, whose `runs` is `{ file, flows }` or `false`. A withdrawn version
  is not let run (`files.withdrawn`).

### `served`

Asks what the deepest address on the way to `at` serves now: `serves` is `"files"`,
`"redirect"` or `"flow"`, `open.guest` whether the guest may open it, and what it gives: of a
flow the `version` that runs and the `flow`; of files the `version`; of a redirect `to` and
`status`. Where it gives nothing, `nothing` says why (`writer`, `version`, `flow`,
`archive`, `folder`, `unloadable`, or `entry` to who may not get the entry). Where no
address serves that the token may get: `address.unknown`. It changes nothing and starts
nothing.

### `host-lets`

Asks whether the gateway would answer a host of that name (GW17 of `the-gateway.md`): a name
the Atom's start settings let and none of its own. It is asked of anyone and changes nothing.
Ask it before `write-address` makes a host, which an Atom refuses otherwise
(`address.refused`, `field: "name"`). A name that is not in the form of one (upper case, a
port, an address of a machine) is `input.invalid`. An Atom from before `92742d0` (2026-12-13)
has no such request: `path.unknown`.

`can-publish` answers `{ publish, runs }` from the same Atom on (G11): `runs` is whether the
one who asks could let a version of that name run (an administrator; a token that names
`flow.run` and `atom.get` and reaches the entry, else the scope, else the registry). An
older Atom answers `publish` alone.

### `write-address`

The gateway has no request that writes: an address is an atom (GW1). The root `gateway` is
found by its urn, the host is its child of that name (type `gateway.host`), and each part of
the path the child of the one before (type `gateway.address`).

- **`at`** is a host name, then optionally `/part/part`: `shop.localhost`,
  `api.localhost/quote`. A `/` at its end is taken off and the host is lower-cased. Refused
  here before any request (`input.invalid`, saying which part is wrong): an empty `at`, a
  scheme (`://`), a port, a `?` or `#`, an empty part (`a//b`), a part `.` or `..`. Which
  names a host may have and what a part may hold is Atom's to judge (`address.refused`,
  `field: "name"`). A part is the name as written, not percent-decoded.
- **What is missing is made**, in order: the host, then each part. Atoms made on the way say
  no `serves`; the last is made with `serves` when one is given. `made` lists their names.
- **`serves`** is passed as written, with one key: `{ files: { of, version?, folder?, index?,
  fallback? } }`, `{ flow: { of, version?, flow?, methods? } }` or `{ redirect: ... }`. Atom
  judges it (`address.refused`, with the `field` that is wrong, which the message says:
  `What is wrong: serves.flow.methods.`).
- **When the last is there already:**

  | It says | And `serves` is | Then | `did` |
  | --- | --- | --- | --- |
  | anything | not given | nothing is changed (this flow never takes a `serves` away) | `same` |
  | the same, as JSON values (the order of keys aside) | given | nothing is sent | `same` |
  | no `serves` | given | it is given that one | `changed` |
  | another, of the same package (the `of` of `files` or `flow`, equal) | given | it is changed | `changed` |
  | another, of another package, or a redirect | given, `replace: true` | it is changed | `changed` |
  | another, of another package, or a redirect | given | it fails with `address.taken`; nothing is sent | |

  `address.taken` is named by this client; its message says what the address serves now and
  that `replace: true` changes it.
- **A change** is `PATCH /api/v1/atoms/<id>` with the whole doc it had and the new `serves`,
  and `If-Match` of the revision it read (W8): a change made meanwhile by someone else is not
  overwritten (`atom.changed`).
- **It gives** `{ at, did, address: { id, serves }, made, was }`: `did` is `made`, `changed`
  or `same`; `was` is the `serves` before a change (`null` when it had none), there only when
  `did` is `changed`.
- **Who may.** Making the atoms asks `atom.create` under `gateway`, a change `atom.edit` on
  the address, and the entry named must be one the token may get (`address.refused`,
  `field: "serves.files.of"` or `"serves.flow.of"`). An address that serves a flow is an
  administrator's to write, with a token that names `flow.run` (F1); one that serves files
  asks no `flow.run`.

## The archive

The gzip of one tar, as `bun pm pack` and `npm pack` make it: one folder `package/` holding
the build (`package.json`, `dist/`, ...). Atom reads it when it is sent and refuses what an
archive may not hold (links, paths that leave it, two paths that differ only by case).
10 MiB as sent and 128 MiB unpacked, unless the Atom says otherwise.

The client sends it whole, with its length. Before any byte leaves it checks that there is a
token (`token.missing`: the guest sends no archive) and that the file is a gzip
(`files.invalid`), so a file that is no archive is sent nowhere. It tries once more when the
connection is cut while sending, and when eight uploads of the same user are on their way
(`files.busy`).

## Failures

A flow that fails throws an error whose `name` is the name Atom gave the failure, with
`status` (the HTTP status) and `answer` (what Atom said) on it. A program decides by the name:

| Name | Means |
| --- | --- |
| `version.exists` | that number is published with other content |
| `flow.unfit` | the file to let run is no file of the archive, too long, no module, or imports what is not Bun's own; `field`, `import` |
| `address.refused` | a host or a part that is no name, a `serves` that is not one, or of an entry the token may not get; `field` |
| `address.unknown` | `served`: no address there serves anything the token may get |
| `address.taken` | from this client: `write-address` of another package where an address serves something, without `replace: true` |
| `atom.changed` | the address was changed meanwhile by someone else; nothing was written |
| `sign_in.again` | letting run in a session without the proof (a token of an administrator that names `flow.run` needs none) |
| `registry.kind_unknown`, `registry.kind_mismatch` | no such kind; the name is of another kind |
| `files.unknown` | the version names an archive this user did not send for this name within the hour |
| `files.invalid`, `files.too_large`, `files.too_many` | the archive is not one, or is more than Atom takes |
| `files.withdrawn` | the version was withdrawn; its files are gone |
| `files.busy`, `files.no_space` | too many uploads at once; the Atom's disk is short |
| `permission.denied` | the token may not do that there |
| `atom.not_found` | not there, or not for this token to see |
| `atom.name_taken` | a scope of that name, or one that reads the same, is there |
| `token.unknown`, `token.ended` | Atom does not know the token; it has ended |
| `input.invalid` | a name, a version, a range, an address (`at`), a list of flows or a body that is not one (from this client before any request, or from Atom) |
| `settings.missing`, `settings.invalid`, `token.missing`, `files.mismatch`, `atom.unreachable` | from this client: no address, an address that is none, an archive without a token, bytes that are not their digest, an Atom that did not answer |

Through the MCP server a failed call is `Error: ` and the message; for a failure Atom named,
the message holds the request, the name and the status (`PUT /api/v1/registry/...:
version.exists (409). ...`), and, where Atom said which field is wrong, `What is wrong:
<field>` (and the import of `flow.unfit`).

## From a program

```js
import Engine from "@fnet/atom-registry";

const registry = new Engine();
const out = await registry.flow("publish").run({ name: "@acme/login", version: "1.2.0", kind: "fnet.flow", doc: { runtime: "bun" }, file: "./login-1.2.0.tgz" });
```

`Engine.flows` lists the flows. `new Engine({ signal })` stops a flow between its steps.
Running a flow by its name is a feature of the Flownet CLI 1.37.0
(`run-a-flow-of-a-package-from-a-program.md` in `fnetai/cli`).

## From an agent

`fnet cli --cli-mode mcp` in a checkout, or the published program with `--cli-mode mcp`,
started with `ATOM_URL` and `ATOM_TOKEN` in its environment. The tools are the eleven flows,
each with a title, a description and the description of its inputs; those that only read say
so (`readOnlyHint`). The description of `let-run` says what letting run means, and that of
`write-address` what `replace` is for.

## How it is checked

`frun test` runs three things:

1. `tests/address.test.mjs` and `tests/settings.test.mjs`: the rules of names, versions and
   ranges, the paths, the reading of `at`, what `let-run` sends, how `write-address` judges
   an address that is there, and where a token may go.
2. `fnet play`: the tools as an MCP client sees them, in both revisions of the protocol,
   without an Atom, with what is refused before a request (a list of no flows, an `at` with a
   port).
3. `tests/atom.test.mjs`: every flow called as a tool of the built program against an Atom
   that runs (`ATOM_URL`, `ATOM_TOKEN`; skipped without them): a scope, publishing with and
   without an archive, again, another content, the kinds, reading by number and by range,
   the pages of the listing, taking back, fetching, and what the guest may not see. With a
   token that names `flow.run` (skipped otherwise, as `whoami` says): a version let run, said
   again and taken back; a file that imports `lodash` (`flow.unfit`); an address of a host
   and two parts made, found the same, changed with `was`, `address.taken` and
   `replace: true`; a `serves` Atom refuses with its field; `served`; and one request to the
   address, which runs the flow. With `ATOM_TOKEN_PLAIN`, a token that does not name
   `flow.run`: letting run is `permission.denied`.

An Atom to try against: in a checkout of `fnetai/atom`, `bun try/local.ts <a folder> <port>`
writes a token to `<folder>/token`.

## Limits

- One archive, `build`. The source of a version is not sent.
- No `withdrawn` (it is the administrators' alone, in Atom).
- The archive is held in memory while it is sent.
- A scope, an entry and their permissions are managed in Atom, not here.
- `write-address` never takes a `serves` away, and removes, moves or renames no address; who
  may open an address (its grant list) is set in Atom.
- `write-address` makes the atoms of the way one by one. When the last is refused (a `serves`
  Atom does not take), the host and the parts made before it stay, serving nothing; writing
  the address again finds them and goes on from there.
- Letting run in a session (with the proof of signing in) is not here: a token of an
  administrator that names `flow.run` is.
