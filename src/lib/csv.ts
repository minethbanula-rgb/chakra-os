/* CSV export. Values starting with = + - @ are prefixed with ' so spreadsheets don't run them as formulas. */
type Row = Record<string, unknown>;

const cell = (v: unknown) => {
  let s = v === null || v === undefined ? '' : typeof v === 'object' ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Scalar fields of every row, ids first. Nested values (lists, objects) are left out. Amounts stay in minor units. */
export function toCsv(rows: Row[]): string {
  const cols: string[] = [];
  for (const r of rows) for (const [k, v] of Object.entries(r)) if ((v === null || typeof v !== 'object') && !cols.includes(k)) cols.push(k);
  cols.sort((a, b) => (a === 'id' ? -1 : b === 'id' ? 1 : 0));
  return [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n') + '\r\n';
}
