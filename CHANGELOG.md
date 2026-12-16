# Changelog

Format follows [Keep a Changelog](https://keepachangelog.com), versions follow
[SemVer](https://semver.org). Below 1.0, minor versions may break compatibility.

## [Unreleased]

### Added
- Workspace scaffold: `whence-core` (trust states and the `VerificationReport` type),
  `whence-wasm`, and the `whn` CLI.
- `whn verify <file>` verifies C2PA media via c2pa-rs and prints a JSON report. Exit codes: 0
  verified, 10 unsigned, 11 invalid, 12 tampered, 1 for errors such as an unreadable file.
- Web app (Solid 2 + Vite + Tailwind 4, from the official Solid 2 Tailwind template's toolchain): drop a file and see the trust state, signer, timestamp, edit history
  and checks, with a downloadable JSON report. Verification runs in a Web Worker over WASM.
- Text verification: C2PA 2.4 manifests in plain text and structured text (Markdown, YAML, source
  code). More than one embedded manifest is rejected as `invalid`.
- Web-article binding: `whn sign-article` and `whn verify-article`, `verify_article` in the core
  and WASM, and a "Web article" tab in the web app. A manifest is a detached C2PA manifest signed
  over the canonical text of one page element; the report includes how much of the page the
  signature covers.
- Trust policy: `TrustConfig` (signer CAs, TSAs, directly allowed certificates) passed to
  `verify_with` / `verify_article_with`; `whn --trust/--trust-tsa/--trust-cert`; WASM exports take
  a policy; the web app has a trust-list picker. A malformed policy is `invalid`, never "no
  policy". Trust never rescues a tampered result.
- Official C2PA signer and TSA trust lists bundled in `packages/core/trust/` with the upstream
  commit and SHA-256 hashes in `SOURCE.json` (a test fails if they disagree);
  `scripts/update-trust-lists.sh` and a weekly workflow open a pull request to refresh them;
  `whn --trust-official`; the web app trusts them by default and has a toggle.
- Shareable reports: "Copy link to report" puts the verdict (without the raw manifest) in the URL
  fragment, which is never sent to a server. A link opens as a clearly labelled "Shared report",
  in neutral colours with a banner saying nothing was checked; the decoder rebuilds the report
  from known fields only and caps link and expanded size.
- Deploy: `apps/web/Dockerfile` (multi-stage, unprivileged nginx on 8080), `deploy/nginx.conf`,
  and a strict `deploy/security-headers.conf` (CSP with no network access beyond the origin,
  `wasm-unsafe-eval` only), covered by `csp.test.ts`.
- Fixtures: a signed sample, an unsigned sample and the c2pa-rs test signing certificate.
