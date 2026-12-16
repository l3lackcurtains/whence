import type { VerificationReport } from './report';

export type VerifyRequest =
  | { id: number; kind: 'media'; bytes: ArrayBuffer; mime: string; trust: string | null }
  | { id: number; kind: 'article'; html: string; manifest: ArrayBuffer; url: string | null; trust: string | null };

export type VerifyResponse =
  | { id: number; ok: true; report: VerificationReport }
  | { id: number; ok: false; error: string };
