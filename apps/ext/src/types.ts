export type TrustState =
  | 'verified-trusted'
  | 'verified-untrusted'
  | 'unsigned'
  | 'invalid'
  | 'tampered';

export interface PageItem {
  url: string;
  kind: 'image' | 'article';
  manifestUrl?: string; // for article kind
}

export interface ItemResult {
  url: string;
  kind: 'image' | 'article';
  state: TrustState;
  error?: string;
  signer?: string | null;
  editCount?: number;
}

export interface PageVerdict {
  state: TrustState; // worst of all items
  items: ItemResult[];
  pending: number;
}

/** combine fail-closed: worst of two states wins */
export function combine(a: TrustState, b: TrustState): TrustState {
  const rank: Record<TrustState, number> = {
    'verified-trusted': 0,
    'verified-untrusted': 1,
    unsigned: 2,
    invalid: 3,
    tampered: 4,
  };
  return rank[a] >= rank[b] ? a : b;
}
