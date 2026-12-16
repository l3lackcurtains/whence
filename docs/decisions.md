# Decisions

| # | Decision | Why | Cost | Rejected |
|---|---|---|---|---|
| 1 | Rust core, shared by CLI, WASM and extension | One verifier everywhere; memory-safe parsing of untrusted files; fuzzable | WASM build of c2pa-rs needs care | TypeScript verifier |
| 2 | Wrap `c2pa-rs` for media | The reference implementation; no parser to get subtly wrong | Tied to its release cadence | Own COSE/JUMBF parser |
| 3 | C2PA 2.4 text methods first; custom manifest only for web-article binding | Don't duplicate the standard | A second manifest format to maintain | Custom text manifest for everything |
| 4 | Five trust states, combined fail-closed | A result is never better than its weakest part | More states for the UI | Pass/fail |
| 5 | "Unsigned" is neutral | Manifests are routinely stripped by CDNs and platforms | Less alarming warnings | Warn on every unsigned item |
| 6 | No own manifest repository, no P2P | Verification is local; trust comes from signers, not topology | Stripped-manifest recovery relies on third-party resolvers | iroh-based manifest store |
| 8 | Article manifest is a detached C2PA manifest plus one signed assertion | No custom cryptography; trust lists, timestamps and edit chains for free; readable by other C2PA tools | Needs a signing certificate like any C2PA signer | Custom JSON + JWS manifest |
| 7 | Solid 2 + Vite + Tailwind 4, verification in a Web Worker | Toolchain and conventions from the official Solid 2 `with-tailwindcss` template (oxlint with the Solid 2 plugin, Vitest with Solid Testing Library); UI never blocks on parsing | Smaller ecosystem than React; the template's router is not used because the app is one view | React |
