# FAQ

## What does a result actually mean?

| State | Means | Does **not** mean |
|---|---|---|
| **Verified** | Signature valid, content unchanged since signing, signer is on a trust list you chose. | The signer told the truth at capture time. |
| **Signed, signer not recognised** | Signature valid, content unchanged — but the signer isn't on any trust list you've configured. | The signer is untrustworthy; you may just not have added their CA yet. |
| **No provenance found** | No C2PA manifest is attached. | The content is fake, AI-generated, or edited. Manifests are routinely stripped by social platforms, messaging apps, and re-encoding. |
| **Provenance invalid** | A manifest exists but can't be validated — bad signature, broken chain, expired certificate. | Necessarily malicious; could also be a tooling bug upstream. |
| **Changed after signing** | The content (or the claim describing it) no longer matches what was signed. | Which part changed, or why — only that the hash no longer matches. |

A result is never better than its weakest part: one invalid edit in the chain makes the whole
report tampered, even if the most recent edit looks fine.

## Why does whence say "unsigned" instead of "unverified" or "suspicious"?

Because unsigned content is the overwhelming majority of what exists, including entirely
legitimate content whose manifest was stripped by a platform, a screenshot, or a file format
that doesn't carry one. Treating "no data" as "bad" would make the common case look alarming for
no reason — so whence reports exactly what it found: nothing.

## Does whence detect AI-generated or manipulated content?

No. It is not a classifier and makes no judgement about pixels, audio, or text. It only checks a
cryptographic claim — *if* content carries a C2PA manifest, whether that manifest's signature and
hash still check out. Content can be entirely synthetic and still verify as `verified-trusted`,
if its generator signed it and said so; that's working as intended. C2PA is a disclosure and
integrity standard, not a truth detector.

## Is anything uploaded anywhere?

No. The web app and extension both verify locally: the Rust core runs as WebAssembly in a Web
Worker (web app) or the extension's background worker, entirely on your device. History is kept
in your browser's IndexedDB. The only network requests whence itself makes are to fetch the page
content you're already looking at (extension) or the example files it ships (web app) — nothing
is sent to a server for analysis.

## Does it work offline?

The web app is a PWA: once loaded, the WASM verifier is cached (Workbox), so repeat verifications
keep working without a connection. The official trust list snapshot is bundled at build time, not
fetched at runtime.

## What's "trust" here, exactly, and why do I have to add it myself?

A valid signature only proves *who signed it*, via a certificate — it says nothing about whether
you should believe that signer. whence separates the two: verification (is the signature and hash
valid?) from trust (do you recognise this signer?). You choose who to trust — your own PEM
certificate authorities, and/or the bundled official C2PA trust lists (on by default in the web
app, opt-in via `--trust-official` in the CLI). Without choosing anything, a valid signature stops
at "signer not recognised" rather than silently assuming trust.

## Has this been audited?

No. whence is a portfolio/research project, not a certified C2PA validator. It should not be the
only thing a newsroom, platform, or legal process relies on. See [security](security.md) for the
full threat model and known limits.

## Why build a separate CLI, web app, and browser extension instead of just one?

They share one Rust verification core (fuzz-tested, no re-implemented parsing per surface), but
serve different jobs: the CLI for scripting and CI, the web app for one-off checks and sharing a
report, the extension for a verdict on whatever you're already reading. See
[decisions](decisions.md) for the full reasoning and trade-offs.
