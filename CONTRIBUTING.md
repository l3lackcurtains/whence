# Contributing

Thanks for helping. Small, focused pull requests are easiest to review.

## Setup

Stable Rust with the `wasm32-unknown-unknown` target, Node, pnpm and `wasm-bindgen-cli` at the
version pinned in `packages/wasm/Cargo.toml`.

```sh
pnpm install
pnpm moon run :format :lint :test web:build   # what CI runs
pnpm moon run web:dev                         # run the app
```

## Before you open a pull request

- The command above passes.
- Behaviour changes have a test (`packages/*/tests`, `apps/*/tests`).
- Anything that can change a trust state needs a test for the failing case, not only the passing
  one. A result must never look more trusted than it is.
- Schema or report changes update the matching file in `docs/` and bump `SCHEMA_VERSION`.
- Keep the style of the surrounding code. Comments explain why, not what.

## Ideas and bugs

Open an issue first for anything large. Security problems go through [SECURITY.md](SECURITY.md),
not the issue tracker.

## Licence

By contributing you agree your work is licensed under MIT OR Apache-2.0, as the rest of the
project is.
