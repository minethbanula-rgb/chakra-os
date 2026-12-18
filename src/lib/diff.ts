/* Field-level change detection, so a save sends only the fields that changed. Two people editing different
   fields of the same record no longer overwrite each other; the same field is last-writer-wins. */

type Rec = Record<string, unknown>;
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Top-level fields of `after` that differ from `before`, and fields that were removed. */
export function changedFields(before: Rec, after: Rec): { set: Rec; removed: string[] } {
  const set: Rec = {};
  const removed: string[] = [];
  for (const k of Object.keys(after)) if (after[k] !== undefined && !same(before[k], after[k])) set[k] = after[k];
  for (const k of Object.keys(before)) if (!(k in after) || after[k] === undefined) if (before[k] !== undefined) removed.push(k);
  return { set, removed };
}
