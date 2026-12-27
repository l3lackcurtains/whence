<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/logo-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset=".github/assets/logo-light.svg">
  <img alt="whence" src=".github/assets/logo-light.svg" width="340">
</picture>

**Check where content came from before you trust it.**

[![CI](https://github.com/l3lackcurtains/whence/actions/workflows/ci.yml/badge.svg)](https://github.com/l3lackcurtains/whence/actions/workflows/ci.yml)
[![Licence](https://img.shields.io/badge/licence-MIT%20OR%20Apache--2.0-blue)](#licence)
[![Rust](https://img.shields.io/badge/rust-stable-orange)](https://www.rust-lang.org)
[![C2PA](https://img.shields.io/badge/C2PA-compatible-2563eb)](https://c2pa.org)

[Try it](#run) · [Usage guide](docs/usage.md) · [FAQ](docs/faq.md) · [Architecture](docs/architecture.md) · [Report bug](https://github.com/l3lackcurtains/whence/issues) · [Request feature](https://github.com/l3lackcurtains/whence/issues)

</div>

---

whence verifies signed provenance on images, video, audio, PDFs, text and web articles: who
signed it, with which key, when, what edits happened since, and whether anything was changed
after signing. It reports how far to trust the result — it never claims content is true or fake.

One Rust verification core, fuzz-tested, compiled once and reused everywhere: a CLI, a
WebAssembly-powered web app that verifies entirely client-side, a browser extension that scores
the page you're already on, and an [MCP server](apps/mcp) so an agent can check provenance before
it trusts or cites something.

Rust · [C2PA](https://c2pa.org) (via [c2pa-rs](https://github.com/contentauth/c2pa-rs)) ·
WebAssembly · [Solid](https://www.solidjs.com) 2 · [Tailwind CSS](https://tailwindcss.com) 4

> **Status:** media, text, and web-article verification all work end to end — CLI, web app and
> browser extension. The official C2PA trust lists are bundled, so recognised signers show as
> `verified-trusted`. A handful of items need external resources (store listings, a
> production-signed test fixture, upstream fixes) — see the [roadmap](#roadmap).

## Why

Provenance data is only useful if people can read it correctly. Most tools show a green tick or
nothing. whence is built around the cases in between:

- **Five trust states, combined fail-closed.** Valid and trusted, valid but unknown signer,
  unsigned, invalid, tampered. A result is never better than its weakest part.
- **Unsigned is not fake.** Platforms strip manifests all the time; whence says "no provenance
  found", not "suspicious".
- **The whole edit chain,** not only the latest credential, with raw status codes kept so a
  verdict can be audited.
- **One verifier everywhere.** The same Rust core runs in the CLI, in the browser (WASM) and in
  an extension.

## Features

| | |
|---|---|
| **Media** | Standard C2PA manifests on images, video, audio and PDF, validated by c2pa-rs. |
| **Text** | C2PA 2.4 text manifests: invisible variation selectors for plain text, comment blocks for Markdown and source files. |
| **Web articles** | A detached C2PA manifest signed over the text of one page element, checked against the page and its URL, with a report of how much of the page it covers. |
| **Trust lists** | You supply PEM trust anchors (`--trust`, `--trust-tsa`, `--trust-cert`, or the web app's picker); a signature that chains to them is `verified-trusted`. The official C2PA signer and TSA lists are bundled as a pinned snapshot (`--trust-official`, on by default in the web app) and refreshed by a weekly pull request. |
| **Shareable reports** | A machine-readable JSON report, a signed static permalink (HMAC-SHA256), and local history — all client-side, nothing uploaded. |
| **Extension** | WXT MV3 browser extension: per-page verdict badge for images and article manifests. |
| **MCP server** | `verify_file` / `verify_article` / `sign_article` tools for agents, over the same `whn` binary — see [`apps/mcp`](apps/mcp). |
| **Offline-ready** | PWA with Workbox caching for the WASM module, so repeat verifications work offline. |

## Security and limits

whence has **not been audited**. It checks claims of provenance; it cannot tell whether a signer
told the truth at capture time, and it cannot see manifests that were stripped before the content
reached it. See [security](docs/security.md) for the threat model.

## Run

```sh
pnpm install
pnpm dev      # builds the WASM module, then serves http://localhost:5391
```

Drop a file on the page. It is verified in your browser, in a worker, and never uploaded.

## Try the CLI

```sh
cargo run -p whence-cli -- verify fixtures/CA.jpg          # signed, signer not on a trust list
cargo run -p whence-cli -- verify fixtures/no_manifest.jpg  # no manifest: unsigned
cargo run -p whence-cli -- verify fixtures/signed.txt       # signed text (C2PA 2.4)
cargo run -p whence-cli -- verify-article fixtures/article.html fixtures/article.c2pa \
  --url https://example.org/2026/budget                       # signed web article
cargo run -p whence-cli -- verify-article fixtures/article-edited.html fixtures/article.c2pa   # tampered
```

## Setup

Needs stable Rust with the `wasm32-unknown-unknown` target, Node, pnpm and
`cargo install wasm-bindgen-cli --version 0.2.130 --locked`.

```sh
pnpm install
```

The repository is a [moon](https://moonrepo.dev) workspace. moon uses the toolchains already
installed; it downloads none.

## Why these technologies

| Choice | Why | Trade-off |
|---|---|---|
| Rust core | One memory-safe, fuzzable verifier for CLI, WASM and extension | The WASM build of c2pa-rs needs care |
| c2pa-rs for media | The reference implementation; no parser to get subtly wrong | Tied to its release cadence |
| C2PA text methods first | Don't duplicate the standard | A second format only for web-article binding |
| Solid 2 + Vite + Tailwind 4, worker-based | Verification never blocks the UI; follows the official Solid 2 Tailwind template | Smaller ecosystem than React |

See [decisions](docs/decisions.md) for the full table.

## Roadmap

| Milestone | Status |
|---|---|
| Scaffold, trust states, report type, CI | Done |
| Verify media in the CLI | Done |
| Web app (WASM, worker) | Done |
| C2PA text | Done |
| Web-article binding | Done (core, CLI, web app) |
| Trust policy input | Done |
| Official trust lists (bundled, pinned) | Done |
| Shareable reports (JSON, link), container deploy files | Done; signed links (HMAC-SHA256), PWA with offline WASM cache, local history (Dexie); image not yet built |
| Extension | Done (WXT MV3; badge, page-level verdict, images and article manifests) |
| MCP server | Done (`verify_file`, `verify_article`, `sign_article`, over `whn`) |

Details in [roadmap](docs/roadmap.md).

## Documentation

**Guides** — for using whence:

| Document | Covers |
|---|---|
| [Usage guide](docs/usage.md) | The web app, the `whn` CLI, and the browser extension, step by step |
| [FAQ](docs/faq.md) | What each trust state means (and doesn't), privacy, limits |

**Design docs** — for reading or contributing to the source:

| Document | Covers |
|---|---|
| [Architecture](docs/architecture.md) | Components, repository layout |
| [Data model](docs/data-model.md) | Trust states, report shape, article manifest |
| [Verification](docs/verification.md) | How each input becomes a trust state |
| [Article binding](docs/article-binding.md) | Signing and verifying a web article; threat model |
| [Security](docs/security.md) | Threat model, rules, limits |
| [Prior art](docs/prior-art.md) | What exists and where whence differs |
| [Decisions](docs/decisions.md) | Why each technology was chosen |
| [Roadmap](docs/roadmap.md) | Milestones and status |
| [Spec](docs/SPEC.md) | Working design draft |

## Layout

```
apps/       cli (whn), web (Solid 2 + WASM), ext (WXT browser extension), mcp (MCP server for agents)
packages/   core, wasm (Rust libraries)
fixtures/   sample signed, tampered and unsigned content
docs/       design documents
```

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## Licence

Licensed under either of [MIT](LICENSE-MIT) or [Apache-2.0](LICENSE-APACHE), at your option.
Unless you state otherwise, contributions are dual licensed the same way.

## Develop

```sh
pnpm dev          # web app dev server
pnpm build        # web app production build
pnpm test         # all tests
pnpm lint         # all lints
pnpm typecheck    # web + extension
pnpm wasm         # rebuild the Rust → WASM package
pnpm wasm:opt     # optimise the WASM binary (wasm-opt)
pnpm ext          # build the browser extension
pnpm mcp          # build the MCP server (apps/mcp/dist/index.js)
pnpm docker       # build the local Docker image
```

| Project | Path | Tasks |
|---|---|---|
| `core` | `packages/core` | `lint`, `test`, `fuzz` |
| `wasm` | `packages/wasm` | `lint`, `compile`, `build`, `opt` |
| `cli` | `apps/cli` | `lint`, `test`, `build` |
| `web` | `apps/web` | `dev`, `lint`, `typecheck`, `test`, `build` |
| `ext` | `apps/ext` | `dev`, `lint`, `typecheck`, `build` |
| `mcp` | `apps/mcp` | `dev`, `lint`, `typecheck`, `test`, `build` |

## Author

Built by [l3lackcurtains](https://github.com/l3lackcurtains) — a verification core shared across
a CLI, a client-side WASM web app, and a browser extension, written to stand up to fuzzing and
real C2PA content rather than a demo of one happy path.
