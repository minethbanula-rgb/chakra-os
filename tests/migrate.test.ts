import { describe, expect, it } from 'vitest';
import { normalizeSnapshot } from '@/data/migrate';
import { toCsv } from '@/lib/csv';
import { sampleSnapshot } from '@/data/sample';
import legacy from './legacy-v1.json';

describe('normalizeSnapshot', () => {
  it('accepts a current backup and keeps its data', () => {
    const snap = sampleSnapshot();
    const r = normalizeSnapshot(JSON.parse(JSON.stringify(snap)));
    expect(r.ok && Object.keys(r.snapshot.tables.projects)).toEqual(Object.keys(snap.tables.projects));
  });
  it('fills in tables a partial file lacks, without losing the ones it has', () => {
    const snap = sampleSnapshot();
    const r = normalizeSnapshot({ schema: 2, workspace: snap.workspace, tables: { clients: snap.tables.clients } });
    expect(r.ok && Object.keys(r.snapshot.tables.clients).length).toBe(Object.keys(snap.tables.clients).length);
    expect(r.ok && r.snapshot.tables.invoices).toEqual({});
  });
  it('rejects newer, malformed and foreign files', () => {
    expect(normalizeSnapshot({ schema: 99, workspace: {}, tables: {} }).ok).toBe(false);
    expect(normalizeSnapshot({ schema: 2 }).ok).toBe(false);
    expect(normalizeSnapshot(null).ok).toBe(false);
    expect(normalizeSnapshot(legacy).ok).toBe(false);
  });
});

describe('toCsv', () => {
  it('quotes, escapes and neutralises formulas', () => {
    const csv = toCsv([{ id: 'a', name: 'Say "hi", ok', note: '=SUM(A1)', amountMinor: -5000, list: ['x'] }]);
    expect(csv).toBe('id,name,note,amountMinor\r\na,"Say ""hi"", ok",\'=SUM(A1),-5000\r\n');
  });
});
