# Architecture

## Goals
- Verify provenance claims on media, text and web articles and say plainly how far to trust them.
- One verifier, used natively (CLI), in the browser (WASM) and in an extension.
- Pure core: no I/O, so it is testable and fuzzable without a network.

## Components
| Component | Path | Role |
|---|---|---|
| `whence-core` | `packages/core` | Report types, trust states, verification logic. No I/O. |
| `whence-wasm` | `packages/wasm` | `wasm-bindgen` wrapper; output goes to `apps/web/src/pkg`. |
| `whn` | `apps/cli` | Command-line verifier; also produces test fixtures. |
| web | `apps/web` | Solid 2 + Vite + Tailwind 4 UI (`App`, `components/DropZone`, `components/ReportView`); runs the WASM verifier in a Web Worker (`worker.ts`, `bridge.ts`, `messages.ts`). |
| extension | `apps/ext` | WXT MV3 extension: per-page verdict badge for images and article manifests. |
| `whence-mcp` | `apps/mcp` | MCP server exposing `verify_file`, `verify_article` and `sign_article` to agents, by shelling out to `whn`. |

Modules inside `core`: `report`, `media` and `text_c2pa` (adapters over c2pa-rs), `article`
(canonical text and verification of web articles), `sign` (article signing; never used by
verification) and `verify`, which routes by MIME type. Planned: `trust` (trust-list policy).

## Repository
```
apps/       cli, web, ext, mcp
packages/   core, wasm
fixtures/   signed, tampered, unsigned, untrusted samples
docs/       design documents
```
moon dependencies: `wasm -> core`, `web -> wasm`, `mcp -> cli`. See [roadmap](roadmap.md) for build
order.
