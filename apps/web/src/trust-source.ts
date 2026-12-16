import raw from '@trust-source';

export interface TrustSource {
  source: string;
  commit: string;
  committed: string; // ISO-8601
}

export const TRUST_SOURCE: TrustSource = raw as TrustSource;
