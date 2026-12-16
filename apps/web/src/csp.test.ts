import { describe, expect, test } from 'vitest';

import conf from '../deploy/security-headers.conf?raw';
const policy = /Content-Security-Policy "([^"]+)"/.exec(conf)?.[1] ?? '';
const directives = new Map(
  policy.split(';').map((d) => {
    const [name, ...values] = d.trim().split(/\s+/);
    return [name, values] as const;
  }),
);

describe('Content-Security-Policy', () => {
  test('denies everything by default', () => {
    expect(directives.get('default-src')).toEqual(["'none'"]);
  });

  test('allows only same-origin scripts, plus wasm compilation but never eval or inline', () => {
    const script = directives.get('script-src')!;
    expect(script).toContain("'self'");
    expect(script).toContain("'wasm-unsafe-eval'");
    expect(script).not.toContain("'unsafe-eval'");
    expect(script).not.toContain("'unsafe-inline'");
  });

  test('cannot talk to other origins, so nothing leaves the page', () => {
    expect(directives.get('connect-src')).toEqual(["'self'"]);
    expect(directives.get('form-action')).toEqual(["'none'"]);
    expect(policy).not.toMatch(/https?:|\*/);
  });

  test('cannot be framed or rebased', () => {
    expect(directives.get('frame-ancestors')).toEqual(["'none'"]);
    expect(directives.get('base-uri')).toEqual(["'none'"]);
  });

  test('sets the other hardening headers', () => {
    for (const header of ['X-Content-Type-Options', 'Referrer-Policy', 'Cross-Origin-Opener-Policy']) {
      expect(conf).toContain(header);
    }
  });
});
