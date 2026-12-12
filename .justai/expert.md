---
tags:
  - atom-registry
  - flownet
  - atom
  - registry
  - index
  - mcp
  - library

summary: |
  The index for `fnetai/atom-registry`: the client of the registry of an Atom (fnetai/atom),
  written as a Flownet flow project. Each request to the registry is one flow: a tool of the
  MCP server of the package for an agent, and a function of the library for a program
  (engine.flow("publish").run(...)). It names the reference document and the sources.

queries:
  # Questions
  - "What is the fnetai/atom-registry repo?"
  - "How does a program publish into the registry of an Atom?"
  - "Is there a client for the Atom registry?"
  - "Is there an example of a Flownet project whose flows are both MCP tools and library functions?"

  # Noun/keyword phrases
  - "@fnet/atom-registry"
  - "Atom registry client"
  - "ATOM_URL ATOM_TOKEN"

  # Imperative/task forms
  - "Publish a version into an Atom from a program"
  - "Find a flow project that is a client of an HTTP API"
---

# `atom-registry`

The registry of an Atom (`fnetai/atom`) keeps what Flownet builds: flows, nodes, forms,
packages, each with its versions. This package is how a program talks to it: publish a
version with its archive, read one by number or by range, list them, fetch the archive, take
a version back.

It is one flow project and one file of flows. Each request is a flow, so the file is the
index of the package, and the same flows are reached two ways: as tools of the MCP server
(by an agent) and as functions of the library (by a program, such as the `atom` deploy target
of the Flownet CLI).

Built with the Flownet CLI on `main` after 1.36.0 (it needs `engine.flow(name)`, 1.37.0) and
Bun 1.4.5. Checked against `fnetai/atom` at `7ef09d6` (the registry with files).

## Documents

| Document | Holds |
| --- | --- |
| `expert/reference/atom-registry.md` | each flow: what it takes, what it asks of Atom, what it gives and how it fails; where the address and the token come from and where a token may go; the archive; how it is checked; limits |

## Sources

| Folder | Holds |
| --- | --- |
| `src/` | `index.yml`: the flows `whoami`, `can-publish`, `make-scope`, `publish`, `read`, `versions`, `download`, `yank`, and the play list of the tools (`$play`). `address.js` (the rules of names, versions and ranges), `path.js`, `request.js`, `settings.js`, `digest.js`, `send-archive.js`, `save-archive.js` |
| `tests/` | the rules as tests, and every flow called as a tool against an Atom that runs |
