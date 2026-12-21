# atom-registry

The registry of an [Atom](https://github.com/fnetai/atom), from a program: publish a version
of a flow or a node, read one by its number or by a range, list them, fetch the archive; let a
version run, and write the address of the gateway that serves it.

It is a Flownet flow project. Each thing a program does with the registry is one flow of
[src/index.yml](src/index.yml), so the same file gives it twice:

- to an **agent**, as a tool of the MCP server of this package;
- to a **program**, as a function of the library.

| Flow | Does |
| --- | --- |
| `whoami` | says whose token this is, and what it may do |
| `can-publish` | says whether the token could publish a new version of a name now, and let a version of it run |
| `make-scope` | makes a scope (`@acme`), owned by whoever asks |
| `publish` | publishes one version of `@scope/name`, with its archive when a file is given |
| `read` | reads a version, by its number or as the highest a range gives (`^1.2`) |
| `versions` | lists the versions of a name, highest first, in pages |
| `download` | fetches the archive of a version into a file, checked against its digest |
| `yank` | takes a version back from ranges (its number still reads), or gives it again |
| `let-run` | lets the Atom run the code of a version, of the flows named; or takes that back |
| `write-trigger` | makes or changes a trigger that runs a flow of a version by a time (`every`, `at`) or by a change (`on`) |
| `served` | says what an address of the gateway serves now, or why it serves nothing |
| `write-address` | makes or changes the address of the gateway at a host and a path, so that it serves what is said |
| `host-lets` | says whether the gateway would answer a host of a name, before it is written |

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

## Letting a version run, and its address

An address of the Atom's gateway can serve the files of a version, a redirect, or a flow: a
request to it runs one flow of a version and is answered with what the flow returns. Two
things are needed for a flow, and both are an administrator's:

```js
await registry.flow("let-run").run({
  name: "@acme/quote",
  version: "1.0.0",
  flows: ["quote"],                     // the flows of the file that may run
  // file: "package/dist/host/esm/index.js" is where a Flownet build puts it
});

const { did, made, was } = await registry.flow("write-address").run({
  at: "api.localhost/quote",            // a host, then the parts of a path
  serves: { flow: { of: "@acme/quote", version: "^1", flow: "quote", methods: ["POST"] } },
});

await registry.flow("served").run({ at: "api.localhost/quote" });  // { serves: "flow", version, flow, ... }
```

**What letting run means.** Atom runs that file in a process of its own, as the account Atom
runs as, with no wall around it: the code can do what that account can. So it asks a token of
an administrator that names `flow.run` (`permission.denied` otherwise), and Atom looks at the
file first: one that imports what is not Bun's own is refused (`flow.unfit`, with the import).
Publishing alone runs nothing. `runs: false` takes the saying back.

**A trigger.** A flow of a version can run by a time or when an atom changes (since 0.1.5):

```js
await registry.flow("write-trigger").run({
  name: "nightly",                                         // under the root triggers
  runs: { of: "@acme/counter", flow: "tidy", params: { older_than_days: 14 } },
  every: 86400, at: 10800,                                 // each day at 03:00 UTC
  // on: { under: "<id of an atom>", kinds: ["created"] }  // or: when an atom changes there
});                                                        // { did: "made" | "changed" | "same", trigger, was? }
```

One that says the same is left as it is (writing a trigger again begins it anew); one that
runs another package is changed only with `replace: true`; none is removed. It asks a token of
an administrator that names `flow.run`.

**Who answers, and which secrets.** The same request can say who answers the asks of the
version's flows, and bind the secrets it declares to secrets of the Vault (since 0.1.4):

```js
await registry.flow("let-run").run({
  name: "@acme/expenses", version: "1.2.0", flows: ["approve"],
  roles: { finance: ["group:group/administrators"] },   // an ask's of → user:<id> or group:<id or urn>
  // direct: true,                                      // lets an ask name user:/group: itself
  secrets: { payment_key: "stripe-live" },              // declared name → Vault secret (or { secret, version })
});
```

Atom keeps the `roles` it is sent in the place of the ones before, so say them each time a
version is let run; `secrets` left out keeps what was bound, and `{}` takes every binding back.
Binding a secret asks a token that also names `vault.write`.

`write-address` makes what is missing on the way (the host, then each part) and answers
`did`: `made`, `changed` or `same`. It never takes a `serves` away. An address that serves
another package is left as it is (`address.taken`, nothing sent) unless `replace: true` is
given; one of the same package is changed, and `was` says what it served before. A change
expects the revision it read, so a change made meanwhile by someone else is not overwritten
(`atom.changed`). An address that serves files asks no `flow.run`.

## From an agent

```
ATOM_URL=... ATOM_TOKEN=... bunx @fnet/atom-registry --cli-mode mcp
```

or, in a checkout: `fnet build`, then `fnet cli --cli-mode mcp`.

## Check it

```
frun test
```

It checks the rules (names, versions, ranges, addresses, where a token may go), plays the
tools as an MCP client sees them, and, when `ATOM_URL` and `ATOM_TOKEN` are set, calls every
flow against that Atom. Letting run and the address of a flow are checked when the token names
`flow.run`; `ATOM_TOKEN_PLAIN`, a token that does not, shows that letting run is refused to it.
To run an Atom to try against, see `try/local.ts` in `fnetai/atom`.

What each flow asks and gives:
[.justai/expert/reference/atom-registry.md](.justai/expert/reference/atom-registry.md).
