import Dexie, { liveQuery, type EntityTable } from 'dexie';
import type { TrustState, VerificationReport } from './report';

const MAX_ENTRIES = 50;

export interface HistoryEntry {
  id?: number;
  timestamp: number; // Date.now()
  name: string;
  state: TrustState;
  kind: string;
  report: VerificationReport;
}

/** Buckets the five trust states into the filters HistoryPanel offers. */
export const HISTORY_FILTERS = {
  all: undefined,
  'verified-trusted': ['verified-trusted'],
  'verified-untrusted': ['verified-untrusted'],
  unsigned: ['unsigned'],
  issues: ['invalid', 'tampered'],
} as const satisfies Record<string, readonly TrustState[] | undefined>;

export type HistoryFilter = keyof typeof HISTORY_FILTERS;

class WhenceDb extends Dexie {
  history!: EntityTable<HistoryEntry, 'id'>;
  constructor() {
    super('whence');
    // v1 had no `state` index; v2 adds it so filtered queries can use it
    // instead of a full table scan.
    this.version(1).stores({ history: '++id, timestamp' });
    this.version(2).stores({ history: '++id, timestamp, state' });
  }
}

export const db = new WhenceDb();

export async function addHistory(entry: Omit<HistoryEntry, 'id'>): Promise<void> {
  await db.transaction('rw', db.history, async () => {
    await db.history.add(entry);
    const count = await db.history.count();
    if (count > MAX_ENTRIES) {
      const oldest = await db.history
        .orderBy('timestamp')
        .limit(count - MAX_ENTRIES)
        .toArray();
      await db.history.bulkDelete(oldest.map((e) => e.id!));
    }
  });
}

export async function getHistory(filter: HistoryFilter = 'all'): Promise<HistoryEntry[]> {
  const states = HISTORY_FILTERS[filter];
  const entries = states
    ? await db.history.where('state').anyOf(states as unknown as TrustState[]).toArray()
    : await db.history.toArray();
  return entries.sort((a, b) => b.timestamp - a.timestamp);
}

/** Subscribes to the live, filtered history list; call the returned function to stop. */
export function watchHistory(
  filter: HistoryFilter,
  onChange: (entries: HistoryEntry[]) => void,
): () => void {
  const subscription = liveQuery(() => getHistory(filter)).subscribe({
    next: onChange,
    error: (err: unknown) => console.error('whence: history query failed', err),
  });
  return () => subscription.unsubscribe();
}

export async function deleteHistoryEntry(id: number): Promise<void> {
  await db.history.delete(id);
}

export async function clearHistory(): Promise<void> {
  await db.history.clear();
}
