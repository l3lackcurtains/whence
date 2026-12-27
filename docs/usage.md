# Usage guide

How to verify something with whence, in each of its three surfaces. For what a result actually
means, see the [FAQ](faq.md); for how verification works internally, see
[verification](verification.md).

## Web app

1. Open the running app (`pnpm dev` → http://localhost:5391, or a deployed instance).
2. Drop a file on the **File** tab, or paste a page's HTML and its `.c2pa` manifest on the
   **Web article** tab. Nothing leaves your browser — verification runs in a Web Worker, backed
   by the same Rust core as the CLI, compiled to WebAssembly.
3. Read the verdict banner, the signer and timestamp (if any), the edit chain, and any issues
   found. Use the **Trust list** panel to add your own PEM certificate authorities, or turn the
   bundled official C2PA trust list off, before re-checking.
4. No files on hand? Open **What is whence, and how do I use it?** at the top of the page — it has
   one example file per trust state (unsigned, signed-but-unrecognised, tampered, …) you can try
   or download.
5. Every check is saved to a local history (IndexedDB, via Dexie) so you can revisit, filter, or
   delete past results — still entirely on your device.
6. Use **Copy link** on a result to get a self-contained, signed permalink (HMAC-SHA256) that
   reproduces the same report for someone else, without them re-uploading the file.

### Self-hosting

```sh
pnpm wasm && pnpm wasm:opt   # build the WASM core once
pnpm docker                 # build a local image (apps/web/Dockerfile, nginx)
```

The container serves the static build; no server-side component is needed, so any static host
(the nginx config in `apps/web/deploy/` or your own) works too.

## CLI (`whn`)

```sh
cargo run -p whence-cli -- verify <path> [trust flags]
cargo run -p whence-cli -- verify-article <html> <manifest> [--url <url>] [trust flags]
cargo run -p whence-cli -- sign-article <html> --selector <css> --cert <pem> --key <pem> -o <out.c2pa>
```

| Trust flag | Effect |
|---|---|
| `--trust-official` | Trust the bundled, pinned snapshot of official C2PA signer and TSA lists. |
| `--trust <pem>` | Trust these certificate authorities as signers (repeatable). |
| `--trust-tsa <pem>` | Trust these time-stamping authorities (repeatable). |
| `--trust-cert <pem>` | Trust this exact certificate directly, with no CA chain (repeatable). |

Without any trust flag, nothing is trusted — a valid signature still only reaches
`verified-untrusted`, never `verified-trusted`.

The report is JSON on stdout. Exit codes let scripts branch on the outcome without parsing it:
`0` verified (trusted or not — check the report for which), `10` unsigned, `11` invalid, `12`
tampered; anything else is `1` (a real failure, not a verdict).

`sign-article` is a test/demo tool for producing the detached manifests `verify-article` checks —
see [article binding](article-binding.md) for the format and what it does and doesn't prove.

## Browser extension

Build with `pnpm ext` (outputs to `apps/ext/.output/`), then load it unpacked
(`chrome://extensions` → Developer mode → Load unpacked).

- A content script scans the current page for images and a C2PA article manifest
  (`<link type="application/c2pa">`), and asks the background worker to verify each one with the
  same WASM core as the web app.
- The toolbar badge shows the page's worst verdict as it checks: `…` while items are still
  pending, then a colour and short code once done.
- Click the icon for a breakdown of every item on the page — its trust state, signer (if any),
  and edit count.

The extension needs `activeTab` and `storage` (to cache nothing sensitive, just verdicts), and
`<all_urls>` host access so it can fetch the images and manifests it finds — it makes no requests
anywhere else.

## MCP server (for agents)

`apps/mcp` exposes the same verification as an [MCP](https://modelcontextprotocol.io) server, so
an agent can check a file or article's provenance as a tool call instead of parsing CLI output
itself.

```sh
cargo build -p whence-cli --release
pnpm --filter whence-mcp build
```

Point an MCP client at `apps/mcp/dist/index.js` (see [`apps/mcp/README.md`](../apps/mcp/README.md)
for the config snippet). It registers three tools — `verify_file`, `verify_article`,
`sign_article` — that shell out to `whn` and return its report as structured content, the same
five trust states as everywhere else in whence.
