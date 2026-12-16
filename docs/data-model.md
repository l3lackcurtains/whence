# Data model

## Trust states
`TrustState` is ordered from most to least trusted. `combine` returns the less trusted of two,
so a page with one tampered image is `tampered`, and nothing is `verified-trusted` unless every
part is.

| State | Meaning |
|---|---|
| `verified-trusted` | Signature valid, content hash matches, signer on a trust list |
| `verified-untrusted` | Signature valid, hash matches, signer not on a trust list |
| `unsigned` | No manifest found. Not evidence of anything: manifests are often stripped |
| `invalid` | Malformed manifest, expired or revoked certificate, bad timestamp |
| `tampered` | Content hash or signature mismatch |

## VerificationReport
Serialized as JSON, `schema_version` 1 (see `packages/core/src/report.rs`). Fields: `state`,
`kind` (`media`, `text`, `article`), `signer`, `timestamp`, `binding`, `edit_chain`, `issues`
(raw status codes kept verbatim) and `raw`. Any change to the shape bumps `SCHEMA_VERSION`.

## Article manifest
A detached C2PA manifest store signed over the article's canonical text, with one extra signed
assertion, `org.whence.article` (selector, exclude, urls, canonicalization version). See
[article binding](article-binding.md) for the format, the canonicalization rules and the threat
model. Article reports have `kind: "article"` and a `raw` of `{ manifest, article }`, where
`article` holds the selector, URLs and coverage numbers.
