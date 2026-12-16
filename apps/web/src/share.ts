import { SCHEMA_VERSION, type Kind, type Severity, type TrustState, type VerificationReport } from './report';

/** A report opened from a link: what someone else's browser concluded, not something verified here. */
export interface SharedReport {
  name: string;
  report: VerificationReport;
  /** true = HMAC-SHA256 MAC verified; false = unsigned legacy link */
  signed: boolean;
}

const PREFIX = '#r=';
/** Longest link fragment accepted, and longest report it may expand to. */
export const MAX_FRAGMENT = 32 * 1024;
export const MAX_DECODED = 256 * 1024;
const MAX_ITEMS = 200;
const MAX_STRING = 2000;
const MAC_LENGTH = 32;
const APP_SALT = 'whence-v1-report-signing-2026';

const STATES: TrustState[] = ['verified-trusted', 'verified-untrusted', 'unsigned', 'invalid', 'tampered'];
const KINDS: Kind[] = ['media', 'text', 'article'];
const SEVERITIES: Severity[] = ['info', 'warning', 'error'];

/** True when the location hash holds a shared report. */
export const isShareHash = (hash: string) => hash.startsWith(PREFIX);

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

function fromBase64Url(text: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new Error('not a report link');
  const padded = text.replaceAll('-', '+').replaceAll('_', '/').padEnd(Math.ceil(text.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

async function pipe(input: Uint8Array, stream: CompressionStream | DecompressionStream, limit: number) {
  const writer = stream.writable.getWriter();
  void writer.write(input as BufferSource).catch(() => {});
  void writer.close().catch(() => {});
  const reader = stream.readable.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    // Stop expanding a hostile link long before it can exhaust memory.
    if (size > limit) {
      await reader.cancel();
      throw new Error('report is too large');
    }
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

async function signingKey(): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw', enc.encode(APP_SALT), 'HKDF', false, ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('whence'), info: enc.encode('report-link') },
    keyMaterial,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

/** The fragment that reproduces `report`. The raw manifest is left out to keep links short. */
export async function encodeReport(name: string, report: VerificationReport): Promise<string> {
  const body = JSON.stringify({ v: 1, name, report: { ...report, raw: null } });
  const compressed = await pipe(new TextEncoder().encode(body), new CompressionStream('deflate-raw'), MAX_DECODED);
  const key = await signingKey();
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, compressed));
  const payload = new Uint8Array(compressed.length + MAC_LENGTH);
  payload.set(compressed);
  payload.set(mac, compressed.length);
  return PREFIX + toBase64Url(payload);
}

/** Reads a fragment made by `encodeReport`. Throws on anything malformed or oversized.
 *
 * Returns `signed: true` when the HMAC-SHA256 MAC is present and valid.
 * Returns `signed: false` for legacy links produced before MAC signing was added.
 */
export async function decodeReport(hash: string): Promise<SharedReport> {
  if (!isShareHash(hash) || hash.length > MAX_FRAGMENT) throw new Error('not a report link');
  const payload = fromBase64Url(hash.slice(PREFIX.length));

  // Try the signed path first: treat the last MAC_LENGTH bytes as HMAC.
  if (payload.length > MAC_LENGTH) {
    const compressed = payload.slice(0, payload.length - MAC_LENGTH);
    const mac = payload.slice(payload.length - MAC_LENGTH);
    const key = await signingKey();
    const valid = await crypto.subtle.verify('HMAC', key, mac, compressed);
    if (valid) {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(
        await pipe(compressed, new DecompressionStream('deflate-raw'), MAX_DECODED),
      );
      const data: unknown = JSON.parse(text);
      if (!isObject(data) || data.v !== 1 || typeof data.name !== 'string') throw new Error('unrecognised report');
      return { name: str(data.name), report: checkReport(data.report), signed: true };
    }
    // MAC mismatch: could be a tampered signed link or a legacy (unsigned) link.
    // Fall through to the legacy path; if that also fails the error will propagate.
  }

  // Legacy / unsigned path: the whole payload is the compressed bytes, no MAC.
  const text = new TextDecoder('utf-8', { fatal: true }).decode(
    await pipe(payload, new DecompressionStream('deflate-raw'), MAX_DECODED),
  );
  const data: unknown = JSON.parse(text);
  if (!isObject(data) || data.v !== 1 || typeof data.name !== 'string') throw new Error('unrecognised report');
  return { name: str(data.name), report: checkReport(data.report), signed: false };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => {
  if (typeof v !== 'string') throw new Error('malformed report');
  return v.slice(0, MAX_STRING);
};
const strOrNull = (v: unknown) => (v === null || v === undefined ? null : str(v));
const list = (v: unknown): unknown[] => {
  if (!Array.isArray(v) || v.length > MAX_ITEMS) throw new Error('malformed report');
  return v;
};
const oneOf = <T extends string>(v: unknown, allowed: T[]): T => {
  if (typeof v !== 'string' || !allowed.includes(v as T)) throw new Error('malformed report');
  return v as T;
};

/** Rebuilds a report from untrusted data, copying only the fields the UI shows. */
function checkReport(value: unknown): VerificationReport {
  if (!isObject(value)) throw new Error('malformed report');
  if (value.schema_version !== SCHEMA_VERSION) throw new Error('report is from a different version');
  const signer = isObject(value.signer) ? value.signer : null;
  const timestamp = isObject(value.timestamp) ? value.timestamp : null;
  return {
    schema_version: SCHEMA_VERSION,
    state: oneOf(value.state, STATES),
    kind: oneOf(value.kind, KINDS),
    signer: signer && {
      name: strOrNull(signer.name),
      key_id: strOrNull(signer.key_id),
      cert_chain: [],
      trusted: signer.trusted === true,
      trust_anchor: strOrNull(signer.trust_anchor),
    },
    timestamp: timestamp && { value: str(timestamp.value), tsa_trusted: timestamp.tsa_trusted === true },
    binding: null,
    edit_chain: list(value.edit_chain).map((e) => {
      if (!isObject(e)) throw new Error('malformed report');
      return {
        action: str(e.action),
        actor: strOrNull(e.actor),
        tool: strOrNull(e.tool),
        time: strOrNull(e.time),
        parent_hash: null,
      };
    }),
    issues: list(value.issues).map((i) => {
      if (!isObject(i)) throw new Error('malformed report');
      return { code: str(i.code), severity: oneOf(i.severity, SEVERITIES), message: str(i.message) };
    }),
    raw: null,
  };
}
