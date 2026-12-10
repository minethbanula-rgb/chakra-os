import { describe, it, expect, beforeEach } from 'vitest';
import { initStore, replaceSnapshot, useStore } from '@/data/store';
import { localBackend } from '@/data/backend';
import { sampleSnapshot } from '@/data/sample';
import { buildPortal, sha256Hex } from '@/lib/portal';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 } as Storage; };

beforeEach(async () => {
  await initStore(localBackend(mem()));
  await replaceSnapshot(sampleSnapshot());
});

describe('client portal view', () => {
  it('carries only client-safe fields: no money, notes, contacts or task titles', () => {
    const s = useStore.getState();
    const client = Object.values(s.tables.clients).find((c) => Object.values(s.tables.projects).some((p) => p.clientId === c.id && p.stage !== 'Lead'))!;
    const view = buildPortal(s.tables, s.workspace, client.id)!;
    expect(view.client).toEqual({ name: client.name });
    expect(view.projects.length).toBeGreaterThan(0);
    const json = JSON.stringify(view);
    for (const leak of ['budgetMinor', 'amountMinor', 'notes', 'phone', 'assigneeId', 'invoice']) expect(json).not.toContain(leak);
    for (const t of Object.values(s.tables.tasks)) expect(json).not.toContain(t.title);
    expect(Object.keys(view.projects[0]).sort()).toEqual(['driveUrl', 'dueOn', 'milestones', 'name', 'onHold', 'stage', 'startOn', 'tasksDone', 'tasksTotal']);
  });

  it('leaves out leads and archived projects, and deleted clients', () => {
    const s = useStore.getState();
    for (const c of Object.values(s.tables.clients)) {
      const view = buildPortal(s.tables, s.workspace, c.id);
      for (const p of view?.projects ?? []) expect(['Planning', 'In progress', 'Review', 'Delivered']).toContain(p.stage);
    }
    const c = Object.values(s.tables.clients)[0];
    expect(buildPortal({ ...s.tables, clients: { ...s.tables.clients, [c.id]: { ...c, deletedAt: new Date().toISOString() } } }, s.workspace, c.id)).toBeNull();
  });

  it('stores links by SHA-256 fingerprint', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});
