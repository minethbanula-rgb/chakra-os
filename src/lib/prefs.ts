import type { Priority, Stage, TaskStatus, Workspace, WorkspacePrefs } from '@/data/types';

/** Product name for this build (white-label deployments set VITE_APP_NAME). Studios can rename it in Settings. */
export const BUILD_APP_NAME: string = (import.meta.env.VITE_APP_NAME as string | undefined) || 'StudioOS';

/** The default: no colour, just the theme's ink (near-black in light mode, near-white in dark). */
export const MONO = 'mono';
export const ACCENTS = [MONO, '#6366f1', '#8b5cf6', '#ec4899', '#f97316', '#10b981', '#0ea5e9'] as const;

/** Stages a studio can switch off. Planning, In progress, Delivered and Archived are always on. */
export const OPTIONAL_STAGES: Stage[] = ['Lead', 'Review'];

export const DEFAULT_PREFS: WorkspacePrefs = {
  appName: BUILD_APP_NAME,
  tagline: '',
  accent: MONO,
  radius: 'soft',
  density: 'comfortable',
  labels: { project: 'Project', projects: 'Projects', client: 'Client', clients: 'Clients', task: 'Task', tasks: 'Tasks' },
  stageLabels: {},
  hiddenStages: [],
  statusLabels: {},
  priorityLabels: { High: 'Urgent', Medium: 'Normal', Low: 'Low' },
  shelfLimits: { Lead: 14, Planning: 10, 'In progress': 30, Review: 5 },
  taskKey: 'TSK',
  modules: { money: true, subscriptions: true, portal: true, templates: true, milestones: true },
};

/** Saved preferences merged over the defaults, so older studios get every key. */
export function prefsOf(ws: Pick<Workspace, 'prefs'>): WorkspacePrefs {
  const p = ws.prefs ?? {};
  return {
    ...DEFAULT_PREFS,
    ...p,
    appName: p.appName === 'Studio OS' ? BUILD_APP_NAME : (p.appName ?? BUILD_APP_NAME),
    labels: { ...DEFAULT_PREFS.labels, ...p.labels },
    stageLabels: { ...p.stageLabels },
    hiddenStages: p.hiddenStages ?? [],
    statusLabels: { ...p.statusLabels },
    priorityLabels: { ...DEFAULT_PREFS.priorityLabels, ...p.priorityLabels },
    shelfLimits: { ...DEFAULT_PREFS.shelfLimits, ...p.shelfLimits },
    modules: { ...DEFAULT_PREFS.modules, ...p.modules },
  };
}

const clean = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);
export const stageLabel = (p: WorkspacePrefs, s: Stage) => clean(p.stageLabels[s]) ?? s;
export const statusLabel = (p: WorkspacePrefs, s: TaskStatus) => clean(p.statusLabels[s]) ?? s;
export const priorityLabel = (p: WorkspacePrefs, s: Priority) => clean(p.priorityLabels[s]) ?? s;

/** Any stored value (stage, status or priority) shown with the studio's own word for it. */
export function labelFor(p: WorkspacePrefs, value: string): string {
  return clean(p.stageLabels[value as Stage]) ?? clean(p.statusLabels[value as TaskStatus]) ?? clean(p.priorityLabels[value as Priority]) ?? value;
}

/** Black or white text, whichever reads better on the colour. */
export function inkOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return '#ffffff';
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const x = c / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? '#0b0b0c' : '#ffffff';
}

export const isHex = (v: string) => /^#[0-9a-f]{6}$/i.test(v.trim());
