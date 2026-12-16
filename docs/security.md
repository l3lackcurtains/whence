# Security

whence has **not been audited**. It reports whether a provenance claim holds; it does not
decide whether content is true.

## Threat model
In scope: content modified after signing; a manifest moved onto other content; forged signer
identity; replayed old manifests; compromised keys (timestamp and revocation, best effort).

Out of scope: a signer who lies at capture time; stripped manifests; screenshots and re-encodes
that drop provenance; watermark recovery.

## Rules
- **Fail closed.** Ambiguous, partial or unparseable results never display as trusted.
- **No silent downgrade.** A missing or stale trust list lowers the result to `verified-untrusted`
  and says why.
- **Untrusted input.** Manifests and files are attacker-controlled: bound sizes, reject rather
  than panic, and cover parsers with property and fuzz tests.
- **Raw codes preserved.** Source status codes are kept so a verdict can be audited.

## Known limits
- "Unsigned" does not mean fake.
- Web-article binding depends on a stable, selector-scoped text extraction; pages that rewrite
  their text after load can fail verification.

## Shared report links
A link holds a verdict, not the file, so opening one cannot verify anything. Anyone can write a
link that says `verified-trusted`. The app therefore shows a link's report as "Shared report", in
neutral colours, under a banner saying nothing was checked, and offers no way to re-share it. The
decoder rejects unknown states and versions, copies only known fields, and stops expanding a
link at 256 KB. Links are signed by no one; signed reports are a possible later step.

## Deployment headers
`apps/web/deploy/security-headers.conf` sets a CSP of `default-src 'none'` with same-origin script,
worker and connect sources. `connect-src 'self'` means the page cannot send a file or a trust list
anywhere else, which backs the "nothing is uploaded" claim. `'wasm-unsafe-eval'` allows compiling
the verifier's WebAssembly and does not allow `eval`. The policy was exercised in a browser with
the built app (verification, worker and report links) with no violations.
