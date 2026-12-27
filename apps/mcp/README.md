# whence-mcp

An [MCP](https://modelcontextprotocol.io) server so agents can verify C2PA provenance the same
way the CLI, web app and browser extension do. It doesn't re-implement verification — it shells
out to the compiled `whn` binary ([`apps/cli`](../cli)) and returns its report as structured
content.

## Tools

| Tool | Wraps | Use |
|---|---|---|
| `verify_file` | `whn verify` | Check a local file's provenance: trust state, signer, edit chain, issues. |
| `verify_article` | `whn verify-article` | Check a web article's detached manifest against its HTML and URL. |
| `sign_article` | `whn sign-article` | Sign one HTML element with a manifest, from a cert/key already on disk. Mainly for producing test fixtures. |

`verify_file` and `verify_article` both report one of five trust states —
`verified-trusted`, `verified-untrusted`, `unsigned`, `invalid`, `tampered` — never a claim that
content is true, fake, or AI-generated. See the [FAQ](../../docs/faq.md) for what each one means.
Without a trust option, a valid signature stops at `verified-untrusted`.

## Build

```sh
cargo build -p whence-cli --release   # whn, once
pnpm --filter whence-mcp build        # this server, apps/mcp/dist/index.js
```

The server locates `whn` at `target/release/whn` (falling back to `target/debug/whn`) relative to
the repository root, or at `WHENCE_CLI_BIN` if that environment variable is set.

## Register it with an agent

Most MCP clients take a command to spawn over stdio. For Claude Code / Claude Desktop
(`.mcp.json` or the equivalent settings):

```json
{
  "mcpServers": {
    "whence": {
      "command": "node",
      "args": ["/absolute/path/to/whence/apps/mcp/dist/index.js"]
    }
  }
}
```

Set `WHENCE_CLI_BIN` in that same config if `whn` isn't at the default `target/{release,debug}`
path (for example, a binary installed elsewhere).

## Develop

```sh
pnpm --filter whence-mcp dev         # run from source (tsx), for local iteration
pnpm --filter whence-mcp test        # vitest: CLI-argument building, binary resolution, report parsing
pnpm --filter whence-mcp typecheck
pnpm --filter whence-mcp lint
```
