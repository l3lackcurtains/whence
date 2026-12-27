// Wraps the `whn` CLI binary (apps/cli): one verification core, reused here instead of
// re-implementing C2PA parsing for the MCP transport.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { z } from 'zod';

const execFileAsync = promisify(execFile);

// apps/mcp/src/cli.ts (or apps/mcp/dist/cli.js) -> repo root is three levels up either way,
// since dist/ sits alongside src/ under apps/mcp/.
const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

/** Locates the compiled `whn` binary: an explicit override, then a release or debug build. */
export function findCliBinary(opts: { env?: NodeJS.ProcessEnv; repoRoot?: string } = {}): string {
  const env = opts.env ?? process.env;
  if (env.WHENCE_CLI_BIN) return env.WHENCE_CLI_BIN;

  const repoRoot = opts.repoRoot ?? REPO_ROOT;
  const exe = process.platform === 'win32' ? 'whn.exe' : 'whn';
  for (const profile of ['release', 'debug']) {
    const candidate = join(repoRoot, 'target', profile, exe);
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(
    `whn binary not found under ${join(repoRoot, 'target')}/{release,debug}. ` +
      'Build it with `cargo build -p whence-cli --release`, or set WHENCE_CLI_BIN to its path.',
  );
}

export interface TrustOptions {
  trustOfficial?: boolean;
  trust?: string[];
  trustTsa?: string[];
  trustCert?: string[];
}

/** Builds the `--trust*` flags `whn` expects; omitted entirely, nothing is trusted. */
export function trustArgs(opts: TrustOptions): string[] {
  const args: string[] = [];
  if (opts.trustOfficial) args.push('--trust-official');
  for (const p of opts.trust ?? []) args.push('--trust', p);
  for (const p of opts.trustTsa ?? []) args.push('--trust-tsa', p);
  for (const p of opts.trustCert ?? []) args.push('--trust-cert', p);
  return args;
}

export interface CliRun {
  /** 0 verified, 10 unsigned, 11 invalid, 12 tampered — anything else is a real failure. */
  exitCode: number;
  stdout: string;
  stderr: string;
}

/** Runs `whn` with argv (never through a shell), capturing output across every exit code. */
export async function runCli(bin: string, args: string[]): Promise<CliRun> {
  try {
    const { stdout, stderr } = await execFileAsync(bin, args, { maxBuffer: 64 * 1024 * 1024 });
    return { exitCode: 0, stdout, stderr };
  } catch (err) {
    const e = err as { code?: number; stdout?: string; stderr?: string; message: string };
    // verify/verify-article print a report and exit non-zero (10/11/12) for a real verdict;
    // execFile treats that as a thrown error, but stdout still carries the report.
    if (typeof e.stdout === 'string') {
      return { exitCode: e.code ?? 1, stdout: e.stdout, stderr: e.stderr ?? '' };
    }
    throw new Error(e.stderr?.trim() || e.message);
  }
}

export const TrustStateSchema = z.enum([
  'verified-trusted',
  'verified-untrusted',
  'unsigned',
  'invalid',
  'tampered',
]);

export const ReportSchema = z.object({
  schema_version: z.number(),
  state: TrustStateSchema,
  kind: z.enum(['media', 'text', 'article']),
  signer: z
    .object({
      name: z.string().nullable(),
      key_id: z.string().nullable(),
      cert_chain: z.array(z.string()),
      trusted: z.boolean(),
      trust_anchor: z.string().nullable(),
    })
    .nullable(),
  timestamp: z.object({ value: z.string(), tsa_trusted: z.boolean() }).nullable(),
  binding: z
    .object({ alg: z.string(), expected: z.string(), actual: z.string(), matches: z.boolean() })
    .nullable(),
  edit_chain: z.array(
    z.object({
      action: z.string(),
      actor: z.string().nullable(),
      tool: z.string().nullable(),
      time: z.string().nullable(),
      parent_hash: z.string().nullable(),
    }),
  ),
  issues: z.array(
    z.object({
      code: z.string(),
      severity: z.enum(['info', 'warning', 'error']),
      message: z.string(),
    }),
  ),
});

export type Report = z.infer<typeof ReportSchema>;

const STATE_SUMMARY: Record<z.infer<typeof TrustStateSchema>, string> = {
  'verified-trusted': 'Verified: signature valid, content unchanged, signer is on a trust list.',
  'verified-untrusted':
    'Signed, signer not recognised: signature valid and content unchanged, but the signer is not on a trust list.',
  unsigned: 'No provenance found: nothing is attached. This does not mean the content is fake.',
  invalid: 'Provenance invalid: a manifest is present but could not be validated.',
  tampered: 'Changed after signing: the content or its signed claim no longer matches.',
};

/** Parses `whn`'s JSON report, dropping the bulky `raw` field the web UI uses for its detail pane. */
export function parseReport(stdout: string): Report {
  const parsed: unknown = JSON.parse(stdout);
  const { raw: _raw, ...rest } = parsed as Record<string, unknown>;
  return ReportSchema.parse(rest);
}

/** A short, human-readable line for the tool's plain-text content block. */
export function summarizeReport(report: Report, name: string): string {
  const lines = [`${name}: ${STATE_SUMMARY[report.state]}`];
  if (report.signer?.name) lines.push(`Signer: ${report.signer.name}`);
  if (report.edit_chain.length > 0) lines.push(`${report.edit_chain.length} edit(s) in the chain.`);
  if (report.issues.length > 0) {
    lines.push(`${report.issues.length} issue(s): ${report.issues.map((i) => i.message).join('; ')}`);
  }
  return lines.join(' ');
}
