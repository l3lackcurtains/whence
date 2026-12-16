import { describe, expect, test } from 'vitest';
import type { VerificationReport } from './report';
import { decodeReport, encodeReport, isShareHash, MAX_FRAGMENT } from './share';

const report: VerificationReport = {
  schema_version: 1,
  state: 'verified-untrusted',
  kind: 'media',
  signer: { name: 'Acme', key_id: '12', cert_chain: [], trusted: false, trust_anchor: null },
  timestamp: { value: '2026-01-01T00:00:00Z', tsa_trusted: false },
  binding: null,
  edit_chain: [{ action: 'c2pa.created', actor: null, tool: null, time: null, parent_hash: null }],
  issues: [{ code: 'signingCredential.untrusted', severity: 'error', message: 'untrusted' }],
  raw: { big: 'x'.repeat(5000) },
};

// Derives the same signing key as share.ts so tests can craft signed links.
const APP_SALT = 'whence-v1-report-signing-2026';
async function getTestSigningKey(): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const km = await crypto.subtle.importKey('raw', enc.encode(APP_SALT), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('whence'), info: enc.encode('report-link') },
    km,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

/** Builds a signed '#r=' link containing arbitrary JSON (for crafting edge-case payloads). */
const pack = async (obj: unknown) => {
  const s = new CompressionStream('deflate-raw');
  const w = s.writable.getWriter();
  void w.write(new TextEncoder().encode(JSON.stringify(obj)));
  void w.close();
  const compressed = new Uint8Array(await new Response(s.readable).arrayBuffer());
  const key = await getTestSigningKey();
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, compressed));
  const payload = new Uint8Array(compressed.length + 32);
  payload.set(compressed);
  payload.set(mac, compressed.length);
  return '#r=' + btoa(String.fromCharCode(...payload)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
};

/** Builds a legacy (unsigned) '#r=' link — same as the original pack helper. */
const packLegacy = async (obj: unknown) => {
  const s = new CompressionStream('deflate-raw');
  const w = s.writable.getWriter();
  void w.write(new TextEncoder().encode(JSON.stringify(obj)));
  void w.close();
  const bytes = new Uint8Array(await new Response(s.readable).arrayBuffer());
  return '#r=' + btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
};

describe('shared reports', () => {
  test('round trip keeps the verdict and drops the raw manifest', async () => {
    const hash = await encodeReport('photo.jpg', report);
    expect(isShareHash(hash)).toBe(true);
    expect(hash.length).toBeLessThan(2000);
    const back = await decodeReport(hash);
    expect(back.name).toBe('photo.jpg');
    expect(back.report.state).toBe('verified-untrusted');
    expect(back.report.signer?.name).toBe('Acme');
    expect(back.report.raw).toBeNull();
  });

  test.each([
    ['not a share hash', '#x=abc'],
    ['bad characters', '#r=ab$c'],
    ['garbage bytes', '#r=AAAA'],
    ['too long', '#r=' + 'A'.repeat(MAX_FRAGMENT)],
  ])('rejects %s', async (_n, hash) => {
    await expect(decodeReport(hash)).rejects.toThrow();
  });

  test('rejects an unknown state rather than showing it', async () => {
    const hash = await pack({ v: 1, name: 'a', report: { ...report, state: 'totally-fine' } });
    await expect(decodeReport(hash)).rejects.toThrow(/malformed/);
  });

  test('rejects another schema version', async () => {
    const hash = await pack({ v: 1, name: 'a', report: { ...report, schema_version: 2 } });
    await expect(decodeReport(hash)).rejects.toThrow(/different version/);
  });

  test('refuses a link that expands past the limit', async () => {
    const hash = await pack({ v: 1, name: 'a', report: report, pad: 'a'.repeat(400_000) });
    await expect(decodeReport(hash)).rejects.toThrow(/too large/);
  });

  test('copies only known fields', async () => {
    const hash = await pack({ v: 1, name: 'a', report: { ...report, evil: '<img onerror=1>', signer: { ...report.signer, extra: 1 } } });
    const back = await decodeReport(hash);
    expect(JSON.stringify(back)).not.toContain('evil');
    expect(back.report.signer).not.toHaveProperty('extra');
  });

  // --- HMAC signing tests ---

  test('encodeReport + decodeReport round-trips with signed: true', async () => {
    const hash = await encodeReport('image.jpg', report);
    const back = await decodeReport(hash);
    expect(back.signed).toBe(true);
    expect(back.name).toBe('image.jpg');
    expect(back.report.state).toBe('verified-untrusted');
  });

  test('legacy-format link (no MAC) decodes with signed: false', async () => {
    const hash = await packLegacy({ v: 1, name: 'old.jpg', report });
    const back = await decodeReport(hash);
    expect(back.signed).toBe(false);
    expect(back.name).toBe('old.jpg');
    expect(back.report.state).toBe('verified-untrusted');
  });

  test('link with a corrupted MAC throws', async () => {
    const hash = await encodeReport('photo.jpg', report);
    // Decode the base64url payload, corrupt the last 32 bytes (the MAC), re-encode.
    const b64 = hash.slice('#r='.length);
    const padded = b64.replaceAll('-', '+').replaceAll('_', '/').padEnd(Math.ceil(b64.length / 4) * 4, '=');
    const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
    // Zero out the MAC (last 32 bytes).
    for (let i = bytes.length - 32; i < bytes.length; i++) bytes[i] = 0;
    const corrupted = '#r=' + btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
    await expect(decodeReport(corrupted)).rejects.toThrow();
  });

  test('link where the content was tampered (MAC mismatch) throws', async () => {
    const hash = await encodeReport('photo.jpg', report);
    // Decode, flip a byte in the compressed content region, re-encode.
    const b64 = hash.slice('#r='.length);
    const padded = b64.replaceAll('-', '+').replaceAll('_', '/').padEnd(Math.ceil(b64.length / 4) * 4, '=');
    const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
    // Flip a byte in the middle of the compressed content (before the 32-byte MAC tail).
    const mid = Math.floor((bytes.length - 32) / 2);
    bytes[mid] ^= 0xff;
    const tampered = '#r=' + btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
    await expect(decodeReport(tampered)).rejects.toThrow();
  });
});
