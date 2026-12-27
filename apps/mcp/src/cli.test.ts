import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { findCliBinary, parseReport, summarizeReport, trustArgs } from './cli.js';

describe('trustArgs', () => {
  test('omits every flag when nothing is passed', () => {
    expect(trustArgs({})).toEqual([]);
  });

  test('builds repeatable flags in order', () => {
    expect(
      trustArgs({
        trustOfficial: true,
        trust: ['a.pem', 'b.pem'],
        trustTsa: ['tsa.pem'],
        trustCert: ['leaf.pem'],
      }),
    ).toEqual([
      '--trust-official',
      '--trust',
      'a.pem',
      '--trust',
      'b.pem',
      '--trust-tsa',
      'tsa.pem',
      '--trust-cert',
      'leaf.pem',
    ]);
  });
});

describe('findCliBinary', () => {
  let dir: string;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  test('prefers an explicit WHENCE_CLI_BIN override', () => {
    dir = mkdtempSync(join(tmpdir(), 'whence-mcp-'));
    expect(findCliBinary({ env: { WHENCE_CLI_BIN: '/custom/whn' }, repoRoot: dir })).toBe(
      '/custom/whn',
    );
  });

  test('finds a release build under the repo root', () => {
    dir = mkdtempSync(join(tmpdir(), 'whence-mcp-'));
    const exe = process.platform === 'win32' ? 'whn.exe' : 'whn';
    const releaseDir = join(dir, 'target', 'release');
    mkdirSync(releaseDir, { recursive: true });
    writeFileSync(join(releaseDir, exe), '');

    expect(findCliBinary({ env: {}, repoRoot: dir })).toBe(join(releaseDir, exe));
  });

  test('throws a helpful error when nothing is built', () => {
    dir = mkdtempSync(join(tmpdir(), 'whence-mcp-'));
    expect(() => findCliBinary({ env: {}, repoRoot: dir })).toThrow(/cargo build/);
  });
});

describe('parseReport', () => {
  const rawReport = {
    schema_version: 1,
    state: 'verified-untrusted',
    kind: 'media',
    signer: {
      name: 'Example Signer',
      key_id: null,
      cert_chain: ['-----BEGIN CERTIFICATE-----'],
      trusted: false,
      trust_anchor: null,
    },
    timestamp: null,
    binding: { alg: 'sha256', expected: 'abc', actual: 'abc', matches: true },
    edit_chain: [],
    issues: [],
    raw: { huge: 'manifest blob not needed by agents' },
  };

  test('drops the raw field and validates the rest', () => {
    const report = parseReport(JSON.stringify(rawReport));
    expect(report).not.toHaveProperty('raw');
    expect(report.state).toBe('verified-untrusted');
    expect(report.signer?.name).toBe('Example Signer');
  });

  test('summarizes a report for the text content block', () => {
    const report = parseReport(JSON.stringify(rawReport));
    const text = summarizeReport(report, 'photo.jpg');
    expect(text).toContain('photo.jpg');
    expect(text).toContain('signer is not on a trust list');
    expect(text).toContain('Example Signer');
  });

  test('rejects malformed JSON', () => {
    expect(() => parseReport('not json')).toThrow();
  });
});
