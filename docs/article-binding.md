# Web-article binding

Status: built (milestone 3b). Core: `packages/core/src/article.rs` and `sign.rs`. CLI: `whn
sign-article` and `whn verify-article`. Web app: the "Web article" tab.

Not built yet: link discovery (`<link>` tag), edit chains through ingredients (a manifest
records only its own `c2pa.created`), site-binding certificates, and the extension. Choices made
without a decision from the open questions below: the coverage warning threshold is a provisional
50% (`COVERAGE_WARN_BELOW`), and URLs are matched exactly (ignoring fragment and host case) or by
`https://host/` prefix.

## Goal
Show that the text of an article, as it appears on a page, is what a named signer signed, who the
signer is, when they signed it, and what edits happened since. C2PA's text methods cover raw text
and files, not "this article on this page".

## Design

### The manifest is a standard C2PA manifest
An article manifest is a **detached C2PA manifest store** (a `.c2pa` file), signed over the
article's *canonical text* treated as `text/plain` bytes. Everything C2PA already provides comes
with it: signer certificate and trust lists, trusted timestamps, `c2pa.actions` for the edit chain,
ingredients for earlier versions and images. We add one signed assertion:

```json
"org.whence.article": {
  "version": 1,
  "selector": "article.post",
  "exclude": [".ad", "aside", ".comments"],
  "urls": ["https://example.org/2026/12/budget-vote"],
  "canonicalization": "whence-text-v1"
}
```

The assertion is inside the signed claim, so an attacker cannot change which part of the page is
covered or where the manifest is valid. This replaces the earlier idea of a custom JSON/JWS
manifest: less custom cryptography, and the result is readable by other C2PA tools.

### Canonical text, `whence-text-v1`
One implementation, in Rust, used by the signer, the CLI, the web app and the extension, so
extractors cannot drift. Input is an HTML string (the serialized live DOM in the extension, a
file or paste elsewhere).

1. Parse as HTML5.
2. Select the element with `selector`. Zero or more than one match is `invalid`.
3. Remove `exclude` subtrees, and always `script`, `style`, `template`, `noscript` and comments.
4. Collect every remaining text node regardless of CSS. Nothing is evaluated: hiding text with a
   stylesheet does not remove it from the hash.
5. Block-level element boundaries become a newline; inline boundaries add nothing.
6. Collapse runs of ASCII whitespace to one space, trim each line, drop empty lines.
7. Normalize to NFC. Nothing else is stripped: zero-width and bidirectional controls stay, so
   adding them is detected.

### Delivery
A `<link rel="..." type="application/c2pa" href="...">` in the page head, or a `.c2pa` file next to
the HTML. The `rel` name is not decided. C2PA 2.4 says HTML has its own embedding method; check the
specification and align with it before fixing this.

## Threats

| # | Threat | Result | Mitigation | Residual |
|---|---|---|---|---|
| 1 | Article text changed in transit, by a CDN or an ad injector | Hash mismatch: `tampered` | Hard binding over canonical text | None for covered text |
| 2 | Unsigned content added **outside** the signed region (a fake banner or paragraph) | Hash still matches | Report coverage (signed characters vs all visible text) and highlight the verified region; warn when coverage is low | Significant: needs a UI that shows what is covered |
| 3 | Content added **inside** the signed region | `tampered` | Hash | None |
| 4 | Valid article and manifest copied to another site | `urls` mismatch: `invalid` | `urls` is signed; checked when the page URL is known | Pasted text has no URL, so this is reported as unchecked |
| 5 | Selector abuse: zero or several matches, or a restructured page | `invalid` or `tampered` | Exactly one match required; selector is signed | Presentation attacks (CSS that strikes through or hides signed text) are out of scope |
| 6 | Attacker signs the page's text with their own key and links their manifest | Valid signature, unknown signer | Never `verified-trusted` without a trust-listed signer; signer shown prominently | A valid signature proves who signed, not that they own the page. Optional later: require the certificate to name the site |
| 7 | Rollback: an old signed version with errors is served again | Verifies | Show the signing time and edit chain | No revocation or "latest version" registry (out of scope) |
| 8 | Key compromise, expired or revoked certificate | `invalid` or `verified-untrusted` | Trust lists, timestamp checks | Revocation is best effort (OCSP is skipped in the browser) |
| 9 | Variants: A/B tests, localisation, personalisation | False `tampered` | Publisher signs each variant (several manifests; any one validating counts); personalised bits go in `exclude` | Dynamic personalisation inside the region is unsupported |
| 10 | Ads, widgets, related links, comments inside the container | False `tampered` | Signed `exclude` selectors | Publisher must maintain them |
| 11 | Hostile signed text (bidi overrides, zero-width characters, homoglyphs) | Verifies | Canonicalization keeps them, so they cannot be added later; raise an issue when the covered text contains them | Authenticity is not honesty |
| 12 | Resource exhaustion: huge HTML, deep nesting, huge manifest, pathological selector | `invalid` | Hard limits on HTML size, nesting depth, selector length and manifest size; fuzzing | Limits need tuning |
| 13 | Text injected by JavaScript after load | Source HTML lacks it | Verify the serialized live DOM in the extension; document that signed regions should be server-rendered | Pages that build text client-side verify only in the extension |
| 14 | Manifest fetch abuse (SSRF, mixed content, credentials) | n/a | Extension later: no credentials, CORS rules, `https` only | Decided with the extension |

## Result mapping
Same five states as elsewhere. An article is `verified-trusted` or `verified-untrusted` only when:
the manifest validates, the canonical text hash matches, the selector matched exactly once, and
`urls` matched (or no URL was available, which is reported as an info issue). Coverage and
hidden-character findings are issues on the report; coverage below a threshold is a warning that
the UI must show next to the verdict.

## Implementation
- `canonicalize(html, selector, exclude)` and `verify_article(html, manifest, page_url)` in
  `whence-core`; `sign_article` signs. HTML is parsed with `scraper` (html5ever), which compiles to
  `wasm32`.
- CLI: `whn sign-article page.html --selector ... --cert ... --key ... -o page.c2pa` and
  `whn verify-article page.html page.c2pa [--url ...]`.
- Tests (all passing): canonicalization is idempotent, ignores markup and whitespace changes and
  sees every word change (property tests); rows 1 to 5, 9 to 12 of the threat table are tests; a
  flipped manifest byte, a truncated manifest and a garbage manifest never verify.
- Fuzzing with `cargo-fuzz` is not set up; the property tests cover arbitrary input without
  panics.
- Limit: the manifest of an article records only its own creation. Linking an earlier version as
  an ingredient (the edit chain) is not implemented.

## Open questions
- `rel` name and alignment with the C2PA HTML embedding method.
- Coverage definition and the warning threshold.
- Whether to require the signing certificate to name the site (threat 6).
- Selector dialect: whatever the chosen parser supports; document it.
