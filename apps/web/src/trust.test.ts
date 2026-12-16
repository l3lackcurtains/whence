import { describe, expect, test } from 'vitest';
import { buildPolicy, checkPem, countCertificates } from './trust';

const PEM = '-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n';

describe('trust policy', () => {
  test('counts certificates in a bundle', () => {
    expect(countCertificates(PEM + PEM)).toBe(2);
    expect(countCertificates('nothing here')).toBe(0);
  });

  test('rejects a file with no certificates instead of trusting nothing silently', () => {
    expect(() => checkPem('hello')).toThrow(/no PEM certificates/);
    expect(checkPem(PEM)).toBe(1);
  });

  test('builds the policy from the official toggle and a custom bundle', () => {
    expect(buildPolicy(false, null)).toBeNull();
    expect(JSON.parse(buildPolicy(true, null)!)).toEqual({ official: true, signers: [] });
    expect(JSON.parse(buildPolicy(false, PEM)!)).toEqual({ official: false, signers: [PEM] });
    expect(JSON.parse(buildPolicy(true, PEM)!)).toEqual({ official: true, signers: [PEM] });
  });
});
