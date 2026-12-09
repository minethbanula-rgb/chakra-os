/* Shelf time: how long a project has been sitting in its stage, and where its time went. */
import type { ID, Project, Stage, StageEntry, Tables, WorkspacePrefs } from '@/data/types';
import { OPEN_STAGES, STAGES } from '@/data/types';
import { live } from './domain';

const DAY = 864e5;

/** When the project entered its current stage. */
export function stageSince(p: Project): string {
  if (p.stageEnteredAt) return p.stageEnteredAt;
  const last = p.stageLog?.at(-1);
  if (last && last.stage === p.stage) return last.at;
  return p.updatedAt || p.createdAt;
}

/** Whole days in the current stage. */
export function shelfDays(p: Project, now = Date.now()): number {
  return Math.max(0, Math.floor((now - new Date(stageSince(p)).getTime()) / DAY));
}

/** Whole days on hold, or 0. */
export function holdDays(p: Project, now = Date.now()): number {
  if (!p.onHold || !p.holdSince) return 0;
  return Math.max(0, Math.floor((now - new Date(p.holdSince).getTime()) / DAY));
}

export type ShelfState = 'ok' | 'warn' | 'over' | 'none';

/** 'over' past the stage's limit, 'warn' from 75% of it. Closed stages and stages without a limit are 'none'. */
export function shelfState(p: Project, prefs: WorkspacePrefs, now = Date.now()): ShelfState {
  if (!OPEN_STAGES.includes(p.stage)) return 'none';
  const limit = prefs.shelfLimits[p.stage] ?? 0;
  if (!limit) return 'none';
  const d = shelfDays(p, now);
  if (d > limit) return 'over';
  if (d >= Math.ceil(limit * 0.75)) return 'warn';
  return 'ok';
}

/** The stage history including the current stage, with a fallback entry for projects created before tracking. */
export function stageHistory(p: Project): StageEntry[] {
  const log = [...(p.stageLog ?? [])].sort((a, b) => a.at.localeCompare(b.at));
  if (!log.length || log.at(-1)!.stage !== p.stage) log.push({ stage: p.stage, at: stageSince(p), by: null });
  return log;
}

/** Milliseconds spent in each stage. The current stage counts up to now. */
export function stageDurations(p: Project, now = Date.now()): Partial<Record<Stage, number>> {
  const log = stageHistory(p);
  const out: Partial<Record<Stage, number>> = {};
  log.forEach((e, i) => {
    const end = i + 1 < log.length ? new Date(log[i + 1].at).getTime() : now;
    out[e.stage] = (out[e.stage] ?? 0) + Math.max(0, end - new Date(e.at).getTime());
  });
  return out;
}

export const msToDays = (ms: number) => ms / DAY;

/** Average days per stage across projects (every visit counts, including the current one). */
export function averageStageDays(projects: Project[], now = Date.now()): Record<Stage, { avg: number; count: number }> {
  const acc = Object.fromEntries(STAGES.map((s) => [s, { total: 0, count: 0 }])) as Record<Stage, { total: number; count: number }>;
  for (const p of projects) {
    const d = stageDurations(p, now);
    for (const s of STAGES) if (d[s] !== undefined) { acc[s].total += d[s]!; acc[s].count += 1; }
  }
  return Object.fromEntries(STAGES.map((s) => [s, { avg: acc[s].count ? msToDays(acc[s].total / acc[s].count) : 0, count: acc[s].count }])) as Record<Stage, { avg: number; count: number }>;
}

/** Days from the first recorded stage to Delivered, for delivered projects. */
export function leadTimeDays(p: Project): number | null {
  const log = stageHistory(p);
  const delivered = log.find((e) => e.stage === 'Delivered');
  if (!delivered) return null;
  const first = log[0]?.at ?? p.createdAt;
  return Math.max(0, msToDays(new Date(delivered.at).getTime() - new Date(first).getTime()));
}

/** Days since anything on the project last changed: the project, its tasks or milestones. */
export function idleDays(t: Tables, projectId: ID, now = Date.now()): number {
  const p = t.projects[projectId];
  if (!p) return 0;
  let last = new Date(p.updatedAt).getTime();
  for (const x of live(t.tasks)) if (x.projectId === projectId) last = Math.max(last, new Date(x.updatedAt).getTime());
  for (const m of live(t.milestones)) if (m.projectId === projectId) last = Math.max(last, new Date(m.updatedAt).getTime());
  return Math.max(0, Math.floor((now - last) / DAY));
}

/** Open projects past (or close to) their stage limit, longest first. */
export function shelvedProjects(projects: Project[], prefs: WorkspacePrefs, now = Date.now()) {
  return projects
    .map((p) => ({ p, days: shelfDays(p, now), state: shelfState(p, prefs, now), limit: prefs.shelfLimits[p.stage] ?? 0 }))
    .filter((x) => x.state === 'over' || x.state === 'warn')
    .sort((a, b) => (b.state === 'over' ? 1 : 0) - (a.state === 'over' ? 1 : 0) || b.days - a.days);
}

/** "3d", "5w", "2mo" */
export function shortDays(d: number): string {
  if (d < 1) return '<1d';
  if (d < 21) return `${Math.round(d)}d`;
  if (d < 90) return `${Math.round(d / 7)}w`;
  return `${Math.round(d / 30)}mo`;
}
