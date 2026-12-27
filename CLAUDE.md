# whence — project commands

## Common pnpm scripts (run from repo root)

| Script | Command | What it does |
|---|---|---|
| dev | `pnpm dev` | Start web app dev server |
| build | `pnpm build` | Build web app (Vite) |
| test | `pnpm test` | Run all tests |
| lint | `pnpm lint` | Lint all packages |
| typecheck | `pnpm typecheck` | Type-check web + extension + MCP server |
| wasm | `pnpm wasm` | Build WASM package (requires wasm-pack) |
| wasm:opt | `pnpm wasm:opt` | Optimize WASM with wasm-opt (run after wasm) |
| ext | `pnpm ext` | Build browser extension (WXT) |
| mcp | `pnpm mcp` | Build the MCP server (`apps/mcp/dist/index.js`) |
| docker | `pnpm docker` | Build local Docker image (uses pre-built pkg/) |

## Moon tasks (fine-grained)

```
pnpm moon run web:dev        # web dev server
pnpm moon run web:build      # web production build
pnpm moon run wasm:build     # Rust → WASM
pnpm moon run wasm:opt       # wasm-opt optimisation pass
pnpm moon run ext:build      # WXT extension build
pnpm moon run mcp:build      # MCP server build
pnpm moon run :test          # all tests
pnpm moon run :lint          # all lints
```

## Notes

- Run `pnpm wasm` before `pnpm build` or `pnpm docker` if the WASM pkg is stale.
- Extension output lands in `apps/ext/.output/`.
- Web app bindings are generated from Rust via ts-rs; run `cargo test --features ts` in `packages/core` to regenerate `apps/web/src/bindings/`.
- MCP server (`apps/mcp`) shells out to `whn`; build it first with `cargo build -p whence-cli --release`.
