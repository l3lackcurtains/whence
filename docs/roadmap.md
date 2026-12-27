# Roadmap

| # | Milestone | Done when | Status |
|---|---|---|---|
| 0 | Scaffold | moon, Cargo and pnpm workspaces; `TrustState` and `VerificationReport`; CI; `:format :lint :test` passes | Done |
| 1 | Media | `whn verify signed.jpg` prints a report, via c2pa-rs; fixtures for signed, tampered, unsigned | Done |
| 2 | Web | WASM build in a worker; drop a file, see signer, timestamp, edit chain and tamper status | Done |
| 3a | Text (C2PA) | C2PA 2.4 text wrappers verified, failure codes mapped to trust states | Done |
| 3b | Article | Signed claim bound to a rendered web article; flipping one byte gives `tampered`. Design: [article binding](article-binding.md) | Done (core, CLI, web); extension and link discovery pending |
| 4 | Trust | C2PA trust list and TSA list loaded, cached and pinned; trusted vs untrusted shown | Done: policy input, official C2PA signer and TSA lists bundled as a pinned snapshot (`packages/core/trust/`, refreshed weekly by a reviewed PR), `--trust-official`, web toggle. |
| 5 | Reports | JSON export and a static permalink; deployed | Done: shareable links with HMAC-SHA256 integrity (signed/legacy-unsigned), PWA with offline WASM caching, local report history (Dexie). Container image written but not built. |
| 6 | Extension | Badge, page-level verdict, unsigned and tampered warnings | Done: WXT MV3 extension (`apps/ext/`); content script scans images and `<link type="application/c2pa">` tags; background service worker verifies via WASM and updates badge; popup shows per-item verdict. |
| 7 | MCP server | Agent can call a tool and get a trust-state report, not just CLI JSON | Done: `apps/mcp`, three tools (`verify_file`, `verify_article`, `sign_article`) shelling out to `whn`. |

## Done so far

### M0 Scaffold
- moon monorepo, Cargo workspace (edition 2024), pnpm workspace; CI, `deny.toml`, Dependabot,
  issue and PR templates, licences, root docs.
- `TrustState` (5 states, fail-closed `combine`) and `VerificationReport` (schema version 1).

### M1 Media
- `whence-core` media verification over c2pa-rs: signer, timestamp, edit chain, issues, raw
  manifest; `unsigned`, `invalid` and `tampered` told apart.
- CLI `whn verify` with exit codes 0, 10, 11, 12; fixtures and tests.

### M2 Web
- `whence-wasm` (compiles to `wasm32` with pure-Rust crypto, no OpenSSL or clang) and a Solid 2 +
  Vite + Tailwind 4 app on the official template toolchain.
- Verification runs in a Web Worker; drop or choose a file, see the verdict, signer, timestamp,
  edit history and checks; JSON download. Fixed dev and preview ports (5391, 4391).

### M3a Text
- C2PA 2.4 text provenance (plain-text wrapper and structured text) through c2pa-rs; multiple
  wrappers rejected; non-UTF-8 is `invalid`; re-normalised signed text fails closed.

### M3b Article
- Detached C2PA manifest with a signed `org.whence.article` assertion; canonical text
  (`whence-text-v1`); selector, exclude, URL binding; coverage and hidden-character warnings;
  size and depth limits.
- `sign_article`, `whn sign-article`, `whn verify-article`, WASM export, "Web article" tab.
- 16 integration tests, unit tests and property tests; design and threat model in
  [article binding](article-binding.md).

### M4 Trust
- `TrustConfig` policy; `--trust`, `--trust-tsa`, `--trust-cert`, `--trust-official`; malformed
  policy is `invalid`; trust never rescues a tampered result.
- Official C2PA signer and TSA lists bundled as a pinned snapshot with upstream commit and
  SHA-256 hashes (checked by a test); update script and weekly pull-request workflow; web
  trust picker with an official-lists toggle.

### M5 Reports and deploy
- Shareable report links (verdict in the URL fragment, validated decoder, labelled "Shared
  report" with a banner, not re-shareable).
- Dockerfile, nginx config and a strict CSP with a test; CSP exercised in a browser with no
  violations.
- Signed report links: HMAC-SHA256 (SubtleCrypto HKDF) appended to each encoded report;
  `signed: boolean` on `SharedReport`; legacy links without a MAC decode as `signed: false`.
- PWA: `vite-plugin-pwa` with Workbox; WASM cached offline via `CacheFirst`; app is installable.
- Local report history: Dexie v4 IndexedDB store (last 50 entries); collapsible `HistoryPanel`
  component; each verification result saved automatically.

### M6 Extension
- WXT MV3 extension in `apps/ext/`; builds with `pnpm moon run ext:build` (depends on `wasm`).
- Content script: scans `<img src>` and `<link type="application/c2pa" href="...">` on each page
  load; sends up to 50 items to the background service worker.
- Background service worker: loads WASM via `chrome.runtime.getURL('whence_wasm_bg.wasm')`
  (binary copied to bundle root by a Vite `emitFile` plugin); verifies each item; updates the
  action badge (colour + symbol) with the worst trust state found so far.
- Popup: dark-themed verdict panel; shows overall state badge and a per-item list (up to 20).
- WASM binary (11 MB) emitted as a named Rollup asset at the extension root; JS glue bundled via
  Vite alias `/wasm` → `apps/web/src/pkg`.

### M7 MCP server
- `apps/mcp`: an [MCP](https://modelcontextprotocol.io) stdio server (`@modelcontextprotocol/server`
  v2) wrapping `whn` rather than re-implementing verification for a fourth time.
- `verify_file` (`whn verify`) and `verify_article` (`whn verify-article`) return the parsed
  report (minus the bulky `raw` field) as `structuredContent`, plus a one-line text summary;
  `sign_article` (`whn sign-article`) for producing test fixtures.
- Binary resolution: `WHENCE_CLI_BIN` override, else `target/{release,debug}/whn` under the repo
  root; a real exit-10/11/12 verdict and a real exit-1 failure are told apart by whether `whn`
  printed a JSON report, not by exit code alone.

## Remaining work

Open items, grouped by milestone. Remove a line when it is done.

### M6 leftovers
- Article manifest link discovery: the `rel` name for `<link type="application/c2pa">` is not
  finalised in the C2PA spec; align when decided.
- Edit chain for articles through the extension (ingredients not yet wired).
- Zip and publish to Chrome Web Store / Firefox Add-ons.

### M5 leftovers

None.

### M4 leftovers
- Revocation (OCSP): surfaces `whence.cert.revocation_unchecked` Info issue on every signed
  report; full OCSP HTTP check requires async interop not available in WASM.
- Confirm a signer from the official list comes back `verified-trusted` using a real
  production-signed file; current fixtures use the c2pa-rs test certificate.
- First run of the weekly `trust-lists` workflow on GitHub.

### M3b leftovers
- Edit chain for articles through ingredients; a manifest records only its own creation.
- Site-bound signing certificates.

### Cross-cutting
- c2pa-rs hashes raw bytes where the spec wants NFC-normalised text, so re-normalised signed text
  fails closed; revisit when c2pa-rs changes.
