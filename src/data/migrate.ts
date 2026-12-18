/* Versioned backups. Every snapshot carries `schema`. To change the data shape, add a step to MIGRATIONS
   (schema N → N+1) and bump CURRENT_SCHEMA. Steps only add or rename; they never delete user data. */
import type { Snapshot } from './types';
import { defaultWorkspace, emptyTables } from './store';

export const CURRENT_SCHEMA = 2;
type Raw = Record<string, unknown>;
/** schema N → N+1. Empty today; the first real change goes here with a test. */
const MIGRATIONS: Record<number, (s: Raw) => Raw> = {};

export type Normalized = { ok: true; snapshot: Snapshot; fromSchema: number } | { ok: false; error: string };

/** Turn a parsed backup file into a complete, current snapshot, or say why it can't be used. */
export function normalizeSnapshot(json: unknown): Normalized {
  if (!json || typeof json !== 'object') return { ok: false, error: 'That file is not a StudioOS backup.' };
  let raw = json as Raw;
  const from = Number(raw.schema);
  if (!Number.isInteger(from) || !raw.workspace || typeof raw.workspace !== 'object' || !raw.tables || typeof raw.tables !== 'object')
    return { ok: false, error: 'That file is not a StudioOS backup.' };
  if (from > CURRENT_SCHEMA) return { ok: false, error: 'This backup was made by a newer version of StudioOS. Update the app and try again.' };
  for (let v = from; v < CURRENT_SCHEMA; v++) {
    const step = MIGRATIONS[v];
    if (!step) return { ok: false, error: `No upgrade path from backup version ${v}.` };
    raw = { ...step(raw), schema: v + 1 };
  }
  const tables = emptyTables();
  for (const [k, v] of Object.entries(raw.tables as Raw)) if (k in tables && v && typeof v === 'object') (tables as unknown as Raw)[k] = v;
  return {
    ok: true,
    fromSchema: from,
    snapshot: { schema: 2, workspace: { ...defaultWorkspace(), ...(raw.workspace as Raw) } as Snapshot['workspace'], tables, meId: typeof raw.meId === 'string' ? raw.meId : null },
  };
}
