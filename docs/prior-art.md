# Prior art

Checked 2026-12 from documentation only; re-verify before making public claims.

| Existing | What it does | Gap |
|---|---|---|
| Adobe Content Authenticity Chrome extension | Detects credentials on images per page, shows a count, links to an inspector, reads watermarks | Media only; shows the most recent credentials |
| c2pa-rs, c2pa-web, c2patool | Reference engine and SDKs | A library, not a trust UX |
| C2PA 2.4 text embedding | Variation-selector and structured-text manifests, with Rust crates | Raw text and files, not a rendered web article |
| C2PA Soft Binding Resolution API | Recover a stripped manifest from a fingerprint or watermark | Needs a resolver service |

## Where whence differs
1. A signed claim bound to the rendered web article.
2. A strict, explainable trust model that keeps the whole chain, not only the latest credential.
3. One Rust verifier across CLI, WASM and extension, with a conformance fixture corpus.
4. A page-level verdict combining image, text and article claims.
