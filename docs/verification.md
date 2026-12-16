# Verification

## Media
`verify_media(bytes, mime)` reads the manifest store with c2pa-rs and maps its result to a
[trust state](data-model.md#trust-states):

| c2pa-rs validation state | Failure codes | whence state |
|---|---|---|
| no manifest store | | `unsigned` |
| store cannot be read | | `invalid` (issue `whence.manifest.unreadable`) |
| `Trusted` | | `verified-trusted` |
| `Valid` | | `verified-untrusted` |
| `Invalid` | any code ending `.mismatch` | `tampered` |
| `Invalid` | otherwise | `invalid` |

Notes:
- Informational and failure status codes are copied into `issues` verbatim.
- `edit_chain` is built by walking ingredients from the oldest manifest to the active one and
  reading `c2pa.actions` assertions.
- No trust list is configured yet, so a valid signature is at best `verified-untrusted`. This is
  deliberate: trusted needs the trust-list milestone.
- `binding` is `null` for media: c2pa-rs reports hash success or failure as codes, not as
  expected and actual values.
- Truncated or corrupted files must never verify; this is covered by tests.

## Fixtures
`fixtures/CA.jpg` and `fixtures/no_manifest.jpg` come from the c2pa-rs test fixtures.
`fixtures/certs/es256.*` is the c2pa-rs test signing key and chain, marked for testing only. None
of them are on a trust list.

## Build targets
`whence-core`, including c2pa-rs with the pure-Rust crypto backend (`rust_native_crypto`),
compiles for `wasm32-unknown-unknown` without `clang` or OpenSSL.

## Web app
Files are read in the browser, checked for type and size (64 MB limit, refused rather than
truncated), and sent to a Web Worker that calls `verify_media` in WASM. A failure to verify (an
unsupported type, a crashed worker, a schema mismatch between the app and the WASM build) is shown
as an error and never as a verdict about the file. For `tampered` and `invalid` results the signer
and timestamp are shown with a warning that they are claims of the file's own manifest.

The WASM binary is about 9.5 MB (2.6 MB gzipped). Reducing it (`wasm-opt`, feature trimming) is
open work.

## Text (C2PA 2.4)
`verify_text(bytes, mime)` handles the MIME types in `TEXT_MIMES`. c2pa-rs reads both embeddings
behind its `unstable_plain_text` and `unstable_structured_text` features, so these depend on
experimental c2pa-rs code and its API may change.

- **Plain text** (`text/plain`, A.8): the manifest is an invisible run of Unicode variation
  selectors after the visible text.
- **Structured text** (Markdown, YAML, TOML, CSS, JavaScript, Python, SQL, TeX, VTT, RSS, Atom,
  A.9): the manifest is a `BEGIN/END C2PA MANIFEST` block in a comment.

Additions whence makes on top of c2pa-rs:
- Text that is not valid UTF-8 is `invalid` (`whence.text.not_utf8`).
- More than one plain-text wrapper is `invalid` (`manifest.text.multipleWrappers`). c2pa-rs alone
  would treat that text as having no manifest; rejecting it stops an attacker from choosing which
  of two claims applies.

Known limit: c2pa-rs hashes the raw bytes, while the specification hashes NFC-normalized text. A
signed text later re-normalized (for example to NFD by an editor) fails verification. That is
wrong but safe: it fails closed and is covered by a test (`renormalized_text_fails_closed`).

`fixtures/signed.txt`, `signed.md` and `unsigned.txt` come from
`cargo run -p whence-core --example make_text_fixtures`, signed with the c2pa-rs test certificate.

## Web articles
`verify_article(html, manifest, page_url)` reads the `org.whence.article` assertion from the
manifest, extracts the canonical text of the named element, and has c2pa-rs validate the manifest
against that text. Extra checks and issue codes, all documented in
[article binding](article-binding.md):

| Code | Meaning | Effect |
|---|---|---|
| `whence.article.url_matched` / `url_unchecked` / `url_unrestricted` | Whether the page URL was checked against the manifest's URLs | info |
| `whence.article.url_mismatch` | The manifest is not valid for this URL | state combined with `invalid` |
| `whence.article.selector_no_match` / `selector_ambiguous` / `bad_selector` | The selector must match exactly one element | `invalid` |
| `whence.article.coverage` | Share of the page's visible text the signature covers | warning below 50% (provisional) |
| `whence.article.hidden_characters` | Zero-width or bidirectional controls in the signed text | warning |
| `whence.article.*_too_large`, `too_deep`, `too_many_excludes` | Resource limits | `invalid` |

Text added outside the signed element still verifies: the coverage issue is the only signal, so
the UI must show it next to the verdict.

## Trust policy
The core ships no trust list. Callers pass `TrustConfig { signers, tsa, allowed }` (PEM text).
A valid signature whose certificate chains to `signers` (or equals an `allowed` certificate) is
`verified-trusted`; without a policy the ceiling is `verified-untrusted`. A `tsa` list decides
whether the timestamp is trusted. Entries that are not PEM certificates, or a policy c2pa-rs
rejects, give `invalid` with `whence.trust.config_invalid`. A trust list never changes a
`tampered` or `invalid` result. ### Official lists
`TrustConfig::official()` is the C2PA signer list and TSA list from the official conformance
repository, bundled in the build. `official_source()` returns the upstream commit and file hashes;
a test checks the bundled files against them. The lists are not fetched at runtime: the verifier
stays offline, and a verdict depends only on the build. `scripts/update-trust-lists.sh` and the
`trust-lists` workflow open a weekly pull request; review the certificate changes before merging,
since a merged list changes who is shown as trusted. Consequence: a build is only as current as
its snapshot, so a signer added or revoked upstream is not reflected until the build is updated.
Revocation (OCSP) is not checked.
