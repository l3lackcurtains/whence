import { beforeEach, describe, expect, test } from 'vitest';
import {
  addHistory,
  clearHistory,
  db,
  deleteHistoryEntry,
  getHistory,
  type HistoryEntry,
} from './history';
import type { TrustState, VerificationReport } from './report';

function report(state: TrustState): VerificationReport {
  return {
    schema_version: 1,
    state,
    kind: 'media',
    signer: null,
    timestamp: null,
    binding: null,
    edit_chain: [],
    issues: [],
    raw: null,
  };
}

function entry(name: string, state: TrustState, timestamp: number): Omit<HistoryEntry, 'id'> {
  return { timestamp, name, state, kind: 'media', report: report(state) };
}

beforeEach(async () => {
  await db.history.clear();
});

describe('history', () => {
  test('stores and lists entries newest first', async () => {
    await addHistory(entry('a.jpg', 'unsigned', 1));
    await addHistory(entry('b.jpg', 'verified-trusted', 2));

    const all = await getHistory();
    expect(all.map((e) => e.name)).toEqual(['b.jpg', 'a.jpg']);
  });

  test('filters by trust state using the state index', async () => {
    await addHistory(entry('a.jpg', 'unsigned', 1));
    await addHistory(entry('b.jpg', 'tampered', 2));
    await addHistory(entry('c.jpg', 'invalid', 3));

    const issues = await getHistory('issues');
    expect(issues.map((e) => e.name).sort()).toEqual(['b.jpg', 'c.jpg']);

    const unsigned = await getHistory('unsigned');
    expect(unsigned.map((e) => e.name)).toEqual(['a.jpg']);
  });

  test('keeps only the most recent 50 entries', async () => {
    for (let i = 0; i < 55; i++) {
      await addHistory(entry(`f${i}.jpg`, 'unsigned', i));
    }

    const all = await getHistory();
    expect(all).toHaveLength(50);
    expect(all[0].name).toBe('f54.jpg');
    expect(all.at(-1)!.name).toBe('f5.jpg');
  });

  test('deletes a single entry by id', async () => {
    await addHistory(entry('a.jpg', 'unsigned', 1));
    await addHistory(entry('b.jpg', 'unsigned', 2));
    const [b] = await getHistory();

    await deleteHistoryEntry(b.id!);

    const remaining = await getHistory();
    expect(remaining.map((e) => e.name)).toEqual(['a.jpg']);
  });

  test('clearHistory empties the table', async () => {
    await addHistory(entry('a.jpg', 'unsigned', 1));
    await clearHistory();
    expect(await getHistory()).toEqual([]);
  });
});
