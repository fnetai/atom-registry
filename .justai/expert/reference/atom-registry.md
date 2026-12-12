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
  - reference

summary: |
  The reference for `@fnet/atom-registry`, the client of the registry of an Atom. It is a
  Flownet flow project: each request to the registry is a flow, a tool of the MCP server and a
  function of the library. This document covers where the address and the token come from and
  where a token may go, each flow (whoami, can-publish, make-scope, publish, read, versions,
  download, yank) with what it takes, asks, gives and how it fails, the archive of a version,
  using it from a program and from an agent, how it is checked, and its limits.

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

  # Imperative/task forms
  - "Publish into an Atom from a program"
  - "Fetch the archive of a version and check its digest"
  - "List the versions of a name in an Atom"
  - "Give an agent the registry of an Atom as MCP tools"

  # Symptoms
  - "No address of an Atom: give url, or set ATOM_URL"
  - "is not @scope/name"
  - "An archive is sent with a token"
  - "is not a gzip"
  - "was published without files; there is no archive to fetch"
  - "Atom at ... did not answer"
---

# `@fnet/atom-registry`

The registry of an Atom keeps what Flownet builds, each thing under a name (`@scope/name`)
with its versions, and each version with what it says of itself (`doc`) and the archive of
its build. Its rules are in `fnetai/atom`, `.justai/expert/contract/the-registry.md` (G1 to
G23). This package is the client: one flow for each request.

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

A version is `{ id, version, doc, files, yanked, withdrawn, published_at, published_by }`, with
`files` as `{ build: { digest, size, count } }` or `{}`.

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
| `registry.kind_unknown`, `registry.kind_mismatch` | no such kind; the name is of another kind |
| `files.unknown` | the version names an archive this user did not send for this name within the hour |
| `files.invalid`, `files.too_large`, `files.too_many` | the archive is not one, or is more than Atom takes |
| `files.withdrawn` | the version was withdrawn; its files are gone |
| `files.busy`, `files.no_space` | too many uploads at once; the Atom's disk is short |
| `permission.denied` | the token may not do that there |
| `atom.not_found` | not there, or not for this token to see |
| `atom.name_taken` | a scope of that name, or one that reads the same, is there |
| `token.unknown`, `token.ended` | Atom does not know the token; it has ended |
| `input.invalid` | a name, a version, a range or a body that is not one (from this client before any request, or from Atom) |
| `settings.missing`, `settings.invalid`, `token.missing`, `files.mismatch`, `atom.unreachable` | from this client: no address, an address that is none, an archive without a token, bytes that are not their digest, an Atom that did not answer |

Through the MCP server a failed call is `Error: ` and the message; for a failure Atom named,
the message holds the request, the name and the status (`PUT /api/v1/registry/...:
version.exists (409). ...`).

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
started with `ATOM_URL` and `ATOM_TOKEN` in its environment. The tools are the eight flows,
each with a title, a description and the description of its inputs; those that only read say
so (`readOnlyHint`).

## How it is checked

`frun test` runs three things:

1. `tests/address.test.mjs` and `tests/settings.test.mjs`: the rules of names, versions and
   ranges, the paths, and where a token may go.
2. `fnet play`: the tools as an MCP client sees them, in both revisions of the protocol,
   without an Atom.
3. `tests/atom.test.mjs`: every flow called as a tool of the built program against an Atom
   that runs (`ATOM_URL`, `ATOM_TOKEN`; skipped without them): a scope, publishing with and
   without an archive, again, another content, the kinds, reading by number and by range,
   the pages of the listing, taking back, fetching, and what the guest may not see.

An Atom to try against: in a checkout of `fnetai/atom`, `bun try/local.ts <a folder> <port>`
writes a token to `<folder>/token`.

## Limits

- One archive, `build`. The source of a version is not sent.
- No `withdrawn` (it is the administrators' alone, in Atom).
- The archive is held in memory while it is sent.
- A scope, an entry and their permissions are managed in Atom, not here.
