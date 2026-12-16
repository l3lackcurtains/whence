export const MAX_TRUST_BYTES = 2 * 1024 * 1024;

/** Number of certificates in a PEM bundle. */
export function countCertificates(pem: string): number {
  return pem.match(/-----BEGIN CERTIFICATE-----/g)?.length ?? 0;
}

/** Validates a user-chosen PEM bundle. A file with no certificate is an error, never "no policy". */
export function checkPem(pem: string): number {
  const count = countCertificates(pem);
  if (count === 0) throw new Error('That file contains no PEM certificates.');
  return count;
}

/**
 * The policy the verifier takes, as JSON: the bundled official lists and/or a user bundle.
 * Null means no policy at all, so nothing can be recognised.
 */
export function buildPolicy(official: boolean, customPem: string | null): string | null {
  if (!official && customPem === null) return null;
  return JSON.stringify({ official, signers: customPem === null ? [] : [customPem] });
}
