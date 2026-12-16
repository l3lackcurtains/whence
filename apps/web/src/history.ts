import Dexie, { type EntityTable } from 'dexie';
import type { TrustState } from './report';

export interface HistoryEntry {
  id?: number;
  timestamp: number; // Date.now()
  name: string;
  state: TrustState;
  kind: string;
  report: unknown; // full VerificationReport stored as JSON
}

class WhenceDb extends Dexie {
  history!: EntityTable<HistoryEntry, 'id'>;
  constructor() {
    super('whence');
    this.version(1).stores({ history: '++id, timestamp' });
  }
}

export const db = new WhenceDb();

export async function addHistory(entry: Omit<HistoryEntry, 'id'>): Promise<void> {
  await db.history.add(entry);
  // Keep only the last 50 entries
  const count = await db.history.count();
  if (count > 50) {
    const oldest = await db.history.orderBy('timestamp').limit(count - 50).toArray();
    await db.history.bulkDelete(oldest.map((e) => e.id!));
  }
}

export async function getHistory(): Promise<HistoryEntry[]> {
  return db.history.orderBy('timestamp').reverse().toArray();
}

export async function clearHistory(): Promise<void> {
  await db.history.clear();
}
