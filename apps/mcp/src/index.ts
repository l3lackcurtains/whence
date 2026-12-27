#!/usr/bin/env node
// An MCP server so agents can verify C2PA provenance the same way the CLI, web app, and
// extension do — by shelling out to the compiled `whn` binary (apps/cli), not re-implementing
// verification here.
import { statSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';
import {
  findCliBinary,
  parseReport,
  ReportSchema,
  runCli,
  summarizeReport,
  trustArgs,
  type Report,
  type TrustOptions,
} from './cli.js';

const trustShape = {
  trustOfficial: z
    .boolean()
    .optional()
    .describe('Trust the official C2PA signer and TSA lists bundled with this build.'),
  trust: z
    .array(z.string())
    .optional()
    .describe('Paths to PEM bundles of certificate authorities to trust as signers.'),
  trustTsa: z
    .array(z.string())
    .optional()
    .describe('Paths to PEM bundles of trusted time-stamping authorities.'),
  trustCert: z
    .array(z.string())
    .optional()
    .describe('Paths to PEM certificates trusted directly as signers, with no CA chain.'),
};

function reportResult(stdout: string, stderr: string, name: string) {
  let report: Report;
  try {
    report = parseReport(stdout);
  } catch {
    return {
      content: [
        { type: 'text' as const, text: stderr.trim() || 'whn exited without a usable report.' },
      ],
      isError: true,
    };
  }
  return {
    content: [{ type: 'text' as const, text: summarizeReport(report, name) }],
    structuredContent: report,
  };
}

const server = new McpServer({ name: 'whence', version: '0.1.0' });

server.registerTool(
  'verify_file',
  {
    title: 'Verify file provenance',
    description:
      "Check a local file's C2PA provenance: who signed it, when, the edit chain, and whether " +
      "it still matches what was signed. Returns one of five trust states — verified-trusted, " +
      'verified-untrusted, unsigned, invalid, tampered — and never a claim that the content ' +
      'itself is true, fake, or AI-generated: only what the signature can prove. Supports ' +
      'images, video, audio, PDF, and C2PA 2.4 text/Markdown. Without any trust option, a valid ' +
      'signature still only reaches verified-untrusted, never verified-trusted.',
    inputSchema: z.object({
      path: z.string().describe('Path to the file to verify.'),
      ...trustShape,
    }),
    outputSchema: ReportSchema,
    annotations: { readOnlyHint: true, idempotentHint: true },
  },
  async ({ path, ...trust }: { path: string } & TrustOptions) => {
    const bin = findCliBinary();
    const { stdout, stderr } = await runCli(bin, ['verify', path, ...trustArgs(trust)]);
    return reportResult(stdout, stderr, path);
  },
);

server.registerTool(
  'verify_article',
  {
    title: 'Verify web-article provenance',
    description:
      "Check a web article's detached C2PA manifest against its HTML, and optionally the URL " +
      'it was served from. Verifies the signed text still matches the page and reports how much ' +
      'of the page the manifest covers, plus the same five trust states as verify_file.',
    inputSchema: z.object({
      html: z.string().describe('Path to the article HTML file.'),
      manifest: z.string().describe('Path to the detached .c2pa manifest file.'),
      url: z
        .string()
        .optional()
        .describe("URL the page was served from, checked against the manifest's allowed URLs."),
      ...trustShape,
    }),
    outputSchema: ReportSchema,
    annotations: { readOnlyHint: true, idempotentHint: true },
  },
  async ({
    html,
    manifest,
    url,
    ...trust
  }: { html: string; manifest: string; url?: string } & TrustOptions) => {
    const bin = findCliBinary();
    const args = ['verify-article', html, manifest];
    if (url) args.push('--url', url);
    args.push(...trustArgs(trust));
    const { stdout, stderr } = await runCli(bin, args);
    return reportResult(stdout, stderr, html);
  },
);

server.registerTool(
  'sign_article',
  {
    title: 'Sign a web article (test/demo use)',
    description:
      'Signs the text of one HTML element with a detached C2PA manifest, using a certificate ' +
      'and private key already on disk (paths, not inline key material). Mainly useful for ' +
      'producing fixtures for verify_article, not as a production content-signing pipeline.',
    inputSchema: z.object({
      html: z.string().describe('Path to the article HTML file.'),
      selector: z
        .string()
        .describe('CSS selector of the article element; must match exactly one element.'),
      exclude: z.array(z.string()).optional().describe('CSS selectors of subtrees to leave out.'),
      url: z
        .array(z.string())
        .optional()
        .describe('URL(s), or https://host/ prefixes, the manifest is valid for.'),
      cert: z.string().describe('Path to the PEM certificate chain.'),
      key: z.string().describe('Path to the PEM private key.'),
      alg: z.string().optional().describe('C2PA signing algorithm (default es256).'),
      title: z.string().optional().describe('Manifest title (default "article").'),
      output: z.string().describe('Where to write the .c2pa manifest.'),
    }),
    outputSchema: z.object({ manifest: z.string(), bytes: z.number() }),
    annotations: { readOnlyHint: false, idempotentHint: false },
  },
  async ({ html, selector, exclude, url, cert, key, alg, title, output }) => {
    const bin = findCliBinary();
    const args = ['sign-article', html, '--selector', selector];
    for (const e of exclude ?? []) args.push('--exclude', e);
    for (const u of url ?? []) args.push('--url', u);
    args.push('--cert', cert, '--key', key);
    if (alg) args.push('--alg', alg);
    if (title) args.push('--title', title);
    args.push('--output', output);

    const { stderr, exitCode } = await runCli(bin, args);
    if (exitCode !== 0) {
      return {
        content: [{ type: 'text' as const, text: stderr.trim() || 'sign-article failed.' }],
        isError: true,
      };
    }
    const bytes = statSync(output).size;
    return {
      content: [{ type: 'text' as const, text: `Wrote ${output} (${bytes} bytes).` }],
      structuredContent: { manifest: output, bytes },
    };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
