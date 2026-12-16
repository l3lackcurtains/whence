# Whence — design spec (draft v1, Rust core)

Verify signed content provenance before trusting it. Show author, key, timestamp, edit chain, tamper status.

## Decisions
- Core in Rust. One verifier shared by CLI, browser (WASM) and extension.
- Media (JPEG/PNG/MP4...): standard C2PA via `c2pa-rs` crate. No own parser.
- Articles/text: adopt C2PA 2.4 text methods first (unstructured: Unicode variation-selector wrapper, App. A.8; structured: armoured block, A.9). Custom detached "article manifest" ONLY for the gap they don't cover: binding a signed claim to a rendered web article (DOM/HTML). See Prior art.
- Surface order: core + CLI -> web app (WASM) -> extension (stretch).
- Frontend (same toolchain as driftboard): Vite 8, TypeScript 7, Vitest 5, `vite-plugin-pwa` (installable, offline verify), Dexie (local report history), `apps/web` Dockerfile + nginx with `security-headers.conf` (strict CSP, test in `csp.test.ts`). View layer: Solid 2 (driftboard's chosen direction; its repo still ships React 18 mid-migration). Thin shell: all verification runs in `packages/wasm` inside a Web Worker, `bridge.ts`/`worker.ts`/`messages.ts` pattern. No Excalidraw/Konva/`@noble/curves` (not needed).
- Extension: WXT. Tests: cargo test + Vitest.
- Fallback: if `c2pa-rs` on `wasm32` fights us, use `@contentauth/c2pa-web` for media in-browser; Rust keeps article verifier + report schema.

## Non-goals
- Detecting AI/fake content. Only verifies *claims of provenance*.
- Being a C2PA signing product / CA.
- Treating "unsigned" as "fake".

## Prior art & differentiation (checked 2026-12; re-verify before public claims)
Already exists:
- **Adobe Content Authenticity Chrome extension**: auto-detects credentials on images per page, badge count, links to Inspect tool, reads embedded credentials + invisible watermarks. Shows only most recent credentials; media only.
- **c2pa-rs / c2pa-web / c2patool**: the engine we wrap.
- **C2PA 2.4 text embedding** + third-party Rust crates (`c2pa-unstructured-text`, `c2pa-structured-text`) and a Python reference (`c2pa-text`). Failure codes defined (no wrapper = unsigned; multiple wrappers = `manifest.text.multipleWrappers`). Spec itself calls the variation-selector method a fallback.
- **C2PA Soft Binding Resolution API** (2.2/2.3) + Adobe's implementation (TrustMark watermark -> manifest ID -> manifest store). Stripped-manifest recovery is specified, not unsolved.

So NOT novel: media verification, text embedding, soft-binding lookup. Do not claim them.

Where we can differ (ranked):
1. **Web-article binding**: signed claim bound to the *rendered article* (selector-scoped text + media ingredients + author, edit chain), verified in-page. C2PA text methods cover raw text/files, not "this article on this URL". Needs careful threat model (DOM mutation, ads, A/B variants).
2. **Strict, explainable trust model**: 5 states, never green on ambiguity, "unsigned != fake", full chain (not just latest credential), raw status codes preserved. Reports are machine-readable and shareable.
3. **Single Rust verifier**: CLI + WASM + extension, fuzzed parsers, conformance test corpus (signed/tampered/stripped/multi-wrapper). Could double as an independent validator test-suite.
4. **Page-level verdict**: aggregate image + text + article claims into one page report (extension stretch).
5. **Soft-binding client** (stretch): query a Soft Binding Resolution endpoint for stripped media, then *re-verify* returned manifest against content (anti-spoof check). Client only; no repository of our own.
Dropped: own P2P manifest store, AI-content classifier.

## Trust states (single enum, drives all UI)
| State | Meaning |
|---|---|
| `VerifiedTrusted` | Signature valid, hash matches, signer on trust list |
| `VerifiedUntrusted` | Signature valid, hash matches, signer NOT on trust list (self-signed / unknown CA) |
| `Tampered` | Content hash or signature mismatch |
| `Invalid` | Malformed manifest, expired/revoked cert, bad timestamp |
| `Unsigned` | No manifest found (neutral wording; manifests are often stripped) |

## Threat model (v0)
- In scope: content modified after signing; manifest swapped onto other content; forged signer identity; replayed old manifest; key compromise (timestamp + revocation best-effort).
- Out of scope: signer lying at capture time; stripped manifests; screenshot laundering; soft-binding/watermark recovery (stretch).

## Repository conventions (mirrors driftboard)
- **moon** workspace (`.moon/workspace.yml`, globs `apps/*` + `packages/*`, default branch `main`). moon uses toolchains already on PATH; downloads none. Per-project `moon.yml` with `lint`, `test`, `build`, `dev` tasks; `fileGroups` track Rust inputs so web tasks rebuild when Rust changes.
- **Cargo workspace** (edition 2024, resolver 3, `[workspace.dependencies]` pinned centrally, release profile `lto`, `opt-level = "s"`), **pnpm** for TS (`pnpm-workspace.yaml`: `apps/web`, later `apps/ext`).
- CI (`.github/workflows/ci.yml`): `cargo-deny` + `pnpm moon run :format :lint :test web:build`. Dependabot, CODEOWNERS, issue/PR templates, `deny.toml`.
- Root files: `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md` (Keep a Changelog), `CODE_OF_CONDUCT.md`, `LICENSE-MIT`, `LICENSE-APACHE`, `compose.yaml`, `.gitignore`.
- Single command contract: `pnpm moon run :format :lint :test web:build`.

## Layout
```
apps/
  cli/        Rust bin `whn`: verify <file|url>, sign-article, keygen        (moon: lint test build)
  web/        Vite + Solid 2 + TS verifier UI, WASM in a Web Worker     (moon: dev typecheck test build)
  ext/        (stretch) WXT MV3 extension, calls wasm                         (moon: dev build)
packages/
  core/       whence-core: verify(input) -> VerificationReport; pure, no I/O  (moon: lint test)
    media.rs      adapter over c2pa-rs -> normalized report
    text_c2pa.rs  C2PA 2.4 text wrappers (A.8/A.9) -> report
    article.rs    web-article binding: canonicalize HTML text, verify detached C2PA manifest
    trust.rs      trust-list loader + policy (C2PA list, TSA list, custom anchors)
    report.rs     VerificationReport (serde) + JSON export
  wasm/       whence-wasm: wasm-bindgen wrapper -> apps/web/src/pkg           (moon: lint build)
fixtures/     signed, tampered, unsigned, untrusted, stripped, multi-wrapper samples
docs/         design documents (below)
spike/        throwaway experiments, gitignored from the workspace
```
Moon dependencies: `wasm -> core`; `web -> wasm`; `cli -> core`.

## Docs set (kept current, like driftboard)
| File | Covers |
|---|---|
| `README.md` | Pitch, how it works, features, security & limits, try it, setup, run, why these technologies, roadmap, docs index, layout, develop table, licence |
| `docs/guide.md` | Start here: end-to-end walkthrough of verifying an image, text and article |
| `docs/architecture.md` | Components, crates, WASM boundary, deployment |
| `docs/data-model.md` | `VerificationReport`, trust states, article manifest schema |
| `docs/verification.md` | Pipeline per input kind; status-code -> trust-state mapping |
| `docs/workflows.md` | Sequence diagrams: verify media, verify text, verify article, trust-list refresh |
| `docs/security.md` | Threat model, fail-closed rules, limits, parser hardening |
| `docs/decisions.md` | Numbered table: decision, why, cost, rejected |
| `docs/roadmap.md` | Milestone table with Done-when and Status |
| `docs/prior-art.md` | What exists (Adobe extension, c2pa-rs, C2PA text, soft binding) and where Whence differs |
| `docs/distribution.md` | Extension store release, CLI release, signing |
| `docs/SPEC.md` | This working draft; folds into the files above as they are written |

README follows driftboard's order and style: centered header + badges, bold one-line tagline, tech line, status blockquote, "Why", "How it works" (with diagram), Features table, honest "Security and limits" party table, "Try it" (CLI commands), Setup, Run, "Why these technologies" trade-off table, Roadmap table, Documentation table, Layout, Contributing/Security, Licence, Develop (moon command + project/tasks table).

## Key crates (verify versions via docs before pinning)
- `c2pa` (features: pure-Rust crypto for wasm32), `serde`/`serde_json`, `scraper` (HTML, to evaluate for wasm32), `unicode-normalization`, `time`, `thiserror`, `clap`, `wasm-bindgen`, `proptest`/`cargo-fuzz` for parsers.

## VerificationReport (serde, shared by CLI/WASM/UI)
```rust
struct VerificationReport {
  state: TrustState, kind: Kind /*Media|Article*/,
  signer: Signer { name, key_id, cert_chain, trusted, trust_anchor },
  timestamp: Option<Timestamp { value, tsa_trusted }>,
  content_binding: Binding { alg, expected, actual, matches },
  edit_chain: Vec<Edit { action, actor, tool, time, parent_hash }>, // from c2pa actions/ingredients
  issues: Vec<Issue { code, severity, message }>,                    // raw c2pa status codes preserved
  raw: serde_json::Value,
}
```
TS types generated from Rust (`ts-rs` or `specta`) so UI cannot drift.

## Text paths
- `text_c2pa.rs`: detect/strip wrapper (A.8 NFC-normalize then hash; A.9 raw bytes), validate via c2pa-rs; map failure codes to trust states. Evaluate reusing `c2pa-unstructured-text` / `c2pa-structured-text` crates vs own (check maturity, license).
- `article.rs`: web-article binding (our differentiator); see [article-binding.md](article-binding.md). Rides on c2pa-rs signing and trust.

## Article manifest
Superseded: see [article-binding.md](article-binding.md). It is a detached C2PA manifest plus one signed assertion, not a custom JSON/JWS format.

## Milestones
1. **M0** moon + Cargo + pnpm workspace scaffold (driftboard conventions), root docs (README, CONTRIBUTING, SECURITY, CHANGELOG, licences), CI + `deny.toml`, `report.rs` + `TrustState`, fixtures dir.
2. **M1** `media.rs` + `apps/cli`: `whn verify signed.jpg` -> report (vertical slice). Fixtures via `c2patool`/test certs.
3. **M2** `whence-wasm` + web app: drop file -> report UI (signer, timestamp, edit chain, tamper badge). Check bundle size.
4. **M3a** `text_c2pa.rs`: verify C2PA 2.4 text (both methods), failure-code mapping, fixtures incl. multi-wrapper + normalization edge cases.
   **M3b** `article.rs` + `sign-article` + tamper tests (flip 1 byte -> `Tampered`); selector-scoped binding; proptest/fuzz canonicalizer. Write short threat-model note for DOM binding before coding.
5. **M4** `trust.rs`: load C2PA trust + TSA lists (cached, pinned), show trusted vs untrusted.
6. **M5** shareable report (JSON export, then static permalink), deploy.
7. **Stretch** MV3 extension (badge, page-level verdict, unsigned/tampered warnings), soft-binding resolution client + re-verify, more formats, CAWG identity assertions.

## Risks
- `c2pa-rs` on `wasm32`: crypto backend + bundle size + async I/O. Spike this first in M1/M2; fallback above.
- Real-world signed samples scarce -> generate own with test certs; use CAI sample assets.
- Trust list fetch/format changes -> isolate in `trust.rs`, cache, pin version.
- Article-to-DOM binding ambiguity -> start text-only, document limits.
- Extension: cross-origin image fetch + WASM in MV3 -> defer; core stays I/O-free.

## Open questions
- Hosting for web app + report permalinks (static vs small backend, e.g. axum).
- Article key model: raw Ed25519 pubkeys vs X.509 vs did:web.
- CLI binary is `whn` (the name `whence` is a zsh builtin and would be shadowed). Reconfirm; crates published as `whence-core`, `whence-cli`, `whence-wasm` (bare `whence` is taken on crates.io/npm).
