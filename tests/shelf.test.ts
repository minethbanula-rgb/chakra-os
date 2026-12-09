import { describe, it, expect, beforeEach } from 'vitest';
import { initStore, useStore, undo, replaceSnapshot, updateRecord, updateWorkspace } from '@/data/store';
import { localBackend } from '@/data/backend';
import { createProject } from '@/data/actions';
import { sampleSnapshot } from '@/data/sample';
import { averageStageDays, holdDays, leadTimeDays, shelfDays, shelfState, shelvedProjects, stageDurations, stageSince } from '@/lib/shelf';
import { DEFAULT_PREFS, inkOn, labelFor, prefsOf } from '@/lib/prefs';
import type { Project } from '@/data/types';

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear(), key: () => null, length: 0 } as Storage; };
const S = () => useStore.getState();
const DAY = 864e5;
const ago = (d: number) => new Date(Date.now() - d * DAY).toISOString();

beforeEach(async () => {
  await initStore(localBackend(mem()));
  await replaceSnapshot(sampleSnapshot());
});

const base = (over: Partial<Project> = {}): Project => ({
  id: 'p', createdAt: ago(40), updatedAt: ago(1), deletedAt: null, clientId: null, name: 'P', stage: 'In progress', onHold: false,
  startOn: null, dueOn: null, budgetMinor: 0, description: '', driveUrl: '', ownerId: null, ...over,
});

describe('shelf time', () => {
  it('new projects start their stage clock and log', () => {
    const p = createProject({ name: 'Fresh' });
    expect(p.stageLog?.map((e) => e.stage)).toEqual(['Planning']);
    expect(p.stageEnteredAt).toBe(p.stageLog![0].at);
    expect(shelfDays(p)).toBe(0);
  });

  it('moving a stage appends to the log and resets the clock; undo restores both', () => {
    const p = createProject({ name: 'Mover' });
    updateRecord('projects', p.id, { stage: 'In progress' }, 'Move');
    const moved = S().tables.projects[p.id];
    expect(moved.stageLog?.map((e) => e.stage)).toEqual(['Planning', 'In progress']);
    expect(moved.stageEnteredAt).toBe(moved.stageLog![1].at);
    undo();
    expect(S().tables.projects[p.id].stage).toBe('Planning');
    expect(S().tables.projects[p.id].stageLog).toHaveLength(1);
  });

  it('editing other fields does not touch the stage clock', () => {
    const p = createProject({ name: 'Edit' });
    const since = S().tables.projects[p.id].stageEnteredAt;
    updateRecord('projects', p.id, { name: 'Edited', dueOn: '2030-01-01' });
    expect(S().tables.projects[p.id].stageEnteredAt).toBe(since);
  });

  it('records when a project goes on hold and clears it when resumed', () => {
    const p = createProject({ name: 'Hold' });
    updateRecord('projects', p.id, { onHold: true });
    expect(S().tables.projects[p.id].holdSince).toBeTruthy();
    updateRecord('projects', p.id, { onHold: false });
    expect(S().tables.projects[p.id].holdSince).toBeNull();
    expect(holdDays(base({ onHold: true, holdSince: ago(6) }))).toBe(6);
  });

  it('older projects without a log fall back to their last edit', () => {
    const p = base({ updatedAt: ago(9) });
    expect(stageSince(p)).toBe(p.updatedAt);
    expect(shelfDays(p)).toBe(9);
  });

  it('flags projects at 75% of the limit and past it', () => {
    const prefs = prefsOf({ prefs: { shelfLimits: { Review: 4 } } });
    expect(shelfState(base({ stage: 'Review', stageEnteredAt: ago(1) }), prefs)).toBe('ok');
    expect(shelfState(base({ stage: 'Review', stageEnteredAt: ago(3) }), prefs)).toBe('warn');
    expect(shelfState(base({ stage: 'Review', stageEnteredAt: ago(5) }), prefs)).toBe('over');
    expect(shelfState(base({ stage: 'Delivered', stageEnteredAt: ago(50) }), prefs)).toBe('none');
    expect(shelfState(base({ stage: 'Review', stageEnteredAt: ago(50) }), prefsOf({ prefs: { shelfLimits: { Review: 0 } } }))).toBe('none');
  });

  it('adds up time per stage, including revisits and the current stage', () => {
    const p = base({ stage: 'Review', stageLog: [
      { stage: 'Planning', at: ago(20), by: null }, { stage: 'In progress', at: ago(15), by: null },
      { stage: 'Review', at: ago(10), by: null }, { stage: 'In progress', at: ago(8), by: null }, { stage: 'Review', at: ago(3), by: null },
    ] });
    const d = stageDurations(p);
    expect(Math.round(d.Planning! / DAY)).toBe(5);
    expect(Math.round(d['In progress']! / DAY)).toBe(10);
    expect(Math.round(d.Review! / DAY)).toBe(5);
    expect(Math.round(averageStageDays([p]).Review.avg)).toBe(5);
  });

  it('measures lead time to delivery', () => {
    const p = base({ stage: 'Delivered', stageLog: [{ stage: 'Lead', at: ago(30), by: null }, { stage: 'Delivered', at: ago(2), by: null }] });
    expect(Math.round(leadTimeDays(p)!)).toBe(28);
    expect(leadTimeDays(base())).toBeNull();
  });

  it('the sample studio has shelved projects to show', () => {
    const open = Object.values(S().tables.projects).filter((p) => !['Delivered', 'Archived'].includes(p.stage));
    const shelved = shelvedProjects(open, prefsOf(S().workspace));
    expect(shelved.some((x) => x.state === 'over')).toBe(true);
  });
});

describe('customization', () => {
  it('fills in defaults for older studios and keeps saved choices', () => {
    expect(prefsOf({}).labels.projects).toBe('Projects');
    updateWorkspace({ prefs: { labels: { ...DEFAULT_PREFS.labels, projects: 'Jobs' }, stageLabels: { Review: 'Validation' } } });
    const p = prefsOf(S().workspace);
    expect(p.labels.projects).toBe('Jobs');
    expect(p.labels.clients).toBe('Clients');
    expect(p.modules.money).toBe(true);
    expect(labelFor(p, 'Review')).toBe('Validation');
    expect(labelFor(p, 'High')).toBe('Urgent');
    expect(labelFor(p, 'Paid')).toBe('Paid');
  });

  it('picks readable text for the brand colour', () => {
    expect(inkOn('#6366f1')).toBe('#ffffff');
    expect(inkOn('#fde047')).toBe('#0b0b0c');
  });
});
