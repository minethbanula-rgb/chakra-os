/* Dashboard building blocks: widget cards, avatar stacks, flags, pills and small SVG charts. */
import * as React from 'react';
import { ArrowDownRight, ArrowUpRight, CalendarDays, ChevronLeft, ChevronRight, Flag, Hourglass } from 'lucide-react';
import type { ID, Priority, Project, Stage, TaskStatus } from '@/data/types';
import { usePrefs } from '@/data/hooks';
import { priorityLabel, stageLabel } from '@/lib/prefs';
import { shelfDays, shelfState, shortDays } from '@/lib/shelf';
import { addDays, formatDate, parseISODate, toISODate, today } from '@/lib/dates';
import { MemberAvatar } from './MemberAvatar';
import { cx } from './ui';

/* ---------- Colours ---------- */

export const STAGE_COLORS: Record<Stage, string> = {
  Lead: '#a5b4fc', Planning: '#818cf8', 'In progress': '#a78bfa', Review: '#f472b6', Delivered: '#fdba74', Archived: '#d4d4d8',
};
export const STATUS_COLORS: Record<TaskStatus, string> = { 'To do': '#818cf8', Doing: '#c084fc', Review: '#f472b6', Done: '#fdba74' };
export const PRIORITY_TONE: Record<Priority, string> = { High: 'text-bad', Medium: 'text-warn', Low: 'text-good' };

/* ---------- Cards ---------- */

/** A dashboard widget: icon + title, optional tools on the right, borderless body. */
export function WidgetCard({ icon, title, sub, tools, children, className }: { icon?: React.ReactNode; title: React.ReactNode; sub?: React.ReactNode; tools?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cx('studio-card glass flex min-w-0 flex-col rounded-2xl p-5', className)}>
      <header className="mb-4 flex min-h-7 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5 text-[14px] font-semibold">
          {icon && <span className="text-muted [&_svg]:h-4 [&_svg]:w-4">{icon}</span>}
          <span className="truncate">{title}</span>
          {sub && <span className="truncate font-normal text-faint">{sub}</span>}
        </div>
        {tools && <div className="flex shrink-0 items-center rounded-lg border border-line p-0.5 text-faint [&_a]:grid [&_a]:h-6 [&_a]:w-6 [&_a]:place-items-center [&_a]:rounded-md [&_a:hover]:bg-hover [&_a:hover]:text-ink [&_button]:grid [&_button]:h-6 [&_button]:w-6 [&_button]:place-items-center [&_button]:rounded-md [&_button:hover]:bg-hover [&_button:hover]:text-ink">{tools}</div>}
      </header>
      <div className="min-h-0 flex-1">{children}</div>
    </section>
  );
}

/** Big number with a label underneath and an optional trailing icon. */
export function BigStat({ value, label, icon, tone }: { value: React.ReactNode; label: React.ReactNode; icon?: React.ReactNode; tone?: 'bad' | 'warn' | 'good' }) {
  return (
    <div className="min-w-0">
      <div className={cx('tabular text-[25px] font-semibold leading-none tracking-[-0.035em]', tone === 'bad' && 'text-bad', tone === 'warn' && 'text-warn', tone === 'good' && 'text-good')}>{value}</div>
      <div className="mt-1.5 flex items-center gap-1 text-[12.5px] leading-tight text-muted">{label}{icon && <span className="text-accent [&_svg]:h-3.5 [&_svg]:w-3.5">{icon}</span>}</div>
    </div>
  );
}

/** ↗ 2.9% (7d) */
export function Delta({ pct, note, invert }: { pct: number | null; note?: string; invert?: boolean }) {
  if (pct === null || !Number.isFinite(pct)) return <span className="text-xs text-faint">{note ?? '—'}</span>;
  const up = pct >= 0;
  const good = invert ? !up : up;
  return (
    <span className={cx('inline-flex items-center gap-0.5 text-xs font-medium', good ? 'text-good' : 'text-bad')}>
      {up ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}{Math.abs(pct).toFixed(1)}%{note && <span className="ml-0.5 font-normal text-faint">{note}</span>}
    </span>
  );
}

export function CountPill({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cx('tabular inline-grid h-5 min-w-5 place-items-center rounded-md bg-subtle px-1.5 text-[11.5px] font-medium text-muted ring-1 ring-inset ring-line', className)}>{children}</span>;
}

/* ---------- People ---------- */

export function AvatarStack({ ids, max = 3, size = 22 }: { ids: (ID | null | undefined)[]; max?: number; size?: number }) {
  const unique = [...new Set(ids.filter(Boolean))] as ID[];
  if (!unique.length) return null;
  const shown = unique.slice(0, max);
  return (
    <span className="flex items-center">
      {shown.map((id, i) => <span key={id} className={cx('rounded-full ring-2 ring-panel', i > 0 && '-ml-1.5')}><MemberAvatar id={id} size={size} /></span>)}
      {unique.length > max && <span className="ml-1 text-[11.5px] font-medium text-muted">+{unique.length - max}</span>}
    </span>
  );
}

/* ---------- Task & project bits ---------- */

export function PriorityFlag({ priority, className }: { priority: Priority; className?: string }) {
  const prefs = usePrefs();
  return <span className={cx('inline-flex items-center gap-1 text-[12px] font-medium', PRIORITY_TONE[priority], className)}><Flag size={13} fill="currentColor" strokeWidth={1.8} />{priorityLabel(prefs, priority)}</span>;
}

/** "Due Jul 29" in a hairline pill. */
export function DuePill({ date, late, done }: { date: string | null; late?: boolean; done?: boolean }) {
  if (!date) return null;
  return (
    <span className={cx('inline-flex h-7 items-center gap-1.5 rounded-lg border px-2 text-[12px]', late && !done ? 'border-bad/25 bg-bad-soft text-bad' : 'border-line text-muted')}>
      <CalendarDays size={13} /><span className={late && !done ? '' : 'text-faint'}>Due</span><span className={cx('font-medium', late && !done ? '' : 'text-ink')}>{formatDate(date)}</span>
    </span>
  );
}

/** "12d in Review" — warns as a project nears its stage limit, alerts once past it. */
export function ShelfChip({ project, compact }: { project: Project; compact?: boolean }) {
  const prefs = usePrefs();
  const d = shelfDays(project);
  const state = shelfState(project, prefs);
  const limit = prefs.shelfLimits[project.stage] ?? 0;
  const title = limit ? `${d} day${d === 1 ? '' : 's'} in ${stageLabel(prefs, project.stage)} (limit ${limit})` : `${d} day${d === 1 ? '' : 's'} in ${stageLabel(prefs, project.stage)}`;
  return (
    <span title={title} className={cx('inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[11.5px] font-medium',
      state === 'over' ? 'bg-bad-soft text-bad' : state === 'warn' ? 'bg-warn-soft text-warn' : 'bg-subtle text-muted')}>
      <Hourglass size={12} />{shortDays(d)}{!compact && <span className="font-normal opacity-80">in {stageLabel(prefs, project.stage)}</span>}
    </span>
  );
}

/* ---------- Charts ---------- */

/** One rounded bar split into coloured segments. */
export function StackBar({ segments, height = 40, className }: { segments: { value: number; color: string; label: string }[]; height?: number; className?: string }) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  if (!total) return <div className={cx('rounded-lg bg-subtle', className)} style={{ height }} />;
  return (
    <div className={cx('flex overflow-hidden rounded-lg', className)} style={{ height }} role="img" aria-label={segments.map((s) => `${s.label} ${s.value}`).join(', ')}>
      {segments.filter((s) => s.value > 0).map((s, i) => (
        <div key={s.label} title={`${s.label}: ${s.value}`} className="studio-bar-x relative h-full" style={{ width: `${(s.value / total) * 100}%`, background: s.color }}>
          {i > 0 && <span className="absolute inset-y-0 left-0 w-px bg-white/40" />}
        </div>
      ))}
    </div>
  );
}

/** Tiny vertical bars; the tallest/last can be highlighted. */
export function MiniBars({ values, height = 28, highlight = 'last', className }: { values: number[]; height?: number; highlight?: 'last' | 'max' | 'none'; className?: string }) {
  const max = Math.max(1, ...values);
  const hi = highlight === 'last' ? values.length - 1 : highlight === 'max' ? values.indexOf(Math.max(...values)) : -1;
  return (
    <div className={cx('flex items-end gap-[3px]', className)} style={{ height }} aria-hidden="true">
      {values.map((v, i) => <span key={i} className="w-[5px] rounded-full" style={{ height: `${Math.max(12, (v / max) * 100)}%`, background: i === hi ? 'var(--c-warn)' : 'var(--c-line-strong)', opacity: i === hi ? 1 : 0.9 }} />)}
    </div>
  );
}

/** Step line chart (burndown style) with dashed grid lines. */
export function StepChart({ series, labels, height = 150 }: { series: { values: number[]; color: string; name: string; fill?: boolean }[]; labels?: string[]; height?: number }) {
  const W = 320, H = height, padL = 26, padB = labels ? 16 : 4, padT = 6;
  const all = series.flatMap((s) => s.values);
  const max = Math.max(4, ...all);
  const top = Math.ceil(max / 4) * 4;
  const n = Math.max(2, series[0]?.values.length ?? 2);
  const x = (i: number) => padL + (i / (n - 1)) * (W - padL - 4);
  const y = (v: number) => padT + (1 - v / top) * (H - padT - padB);
  const path = (vals: number[]) => vals.map((v, i) => (i === 0 ? `M${x(0)},${y(v)}` : `H${x(i)}V${y(v)}`)).join('');
  const ticks = [0, top / 4, top / 2, (top * 3) / 4, top];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={series.map((s) => `${s.name}: ${s.values.at(-1)}`).join(', ')}>
      {ticks.map((t) => (
        <g key={t}>
          <line x1={padL} x2={W - 4} y1={y(t)} y2={y(t)} stroke="var(--c-line-strong)" strokeDasharray="3 4" strokeWidth="0.8" />
          <text x={padL - 6} y={y(t) + 3} textAnchor="end" fontSize="8.5" fill="var(--c-faint)">{Math.round(t)}</text>
        </g>
      ))}
      {series.map((s) => (
        <g key={s.name}>
          {s.fill && <path d={`${path(s.values)}V${y(0)}H${x(0)}Z`} fill={s.color} opacity="0.08" />}
          <path d={path(s.values)} fill="none" stroke={s.color} strokeWidth="1.6" strokeLinejoin="round" />
        </g>
      ))}
      {labels && labels.map((l, i) => (i === 0 || i === labels.length - 1 || i === Math.floor((labels.length - 1) / 2)) && (
        <text key={i} x={x(i)} y={H - 3} textAnchor={i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'} fontSize="8.5" fill="var(--c-faint)">{l}</text>
      ))}
    </svg>
  );
}

/** Horizontal bars with an optional limit marker per row. */
export function BarRows({ rows }: { rows: { label: string; value: number; display: string; limit?: number; color: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => Math.max(r.value, r.limit ?? 0)));
  return (
    <div className="grid gap-2.5">
      {rows.map((r) => {
        const over = r.limit ? r.value > r.limit : false;
        return (
          <div key={r.label} className="grid grid-cols-[88px_minmax(0,1fr)_44px] items-center gap-2 text-[12.5px]">
            <span className="truncate text-muted">{r.label}</span>
            <div className="relative h-2.5 rounded-full bg-subtle">
              <div className="studio-bar-x absolute inset-y-0 left-0 rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: over ? 'var(--c-bad)' : r.color }} />
              {r.limit ? <span title={`Limit ${r.limit}d`} className="absolute -top-1 h-[18px] w-0.5 rounded-full bg-ink/40" style={{ left: `${(r.limit / max) * 100}%` }} /> : null}
            </div>
            <span className={cx('tabular text-right font-medium', over && 'text-bad')}>{r.display}</span>
          </div>
        );
      })}
    </div>
  );
}

/* ---------- Calendar ---------- */

export interface CalItem { id: string; date: string; label: string; color?: string; muted?: boolean; onClick?: () => void }

/** Month grid. Items sit on their date; the current month is navigable. */
export function MonthCalendar({ items, weekStartsOn = 1 }: { items: CalItem[]; weekStartsOn?: 0 | 1 }) {
  const [cursor, setCursor] = React.useState(() => today().slice(0, 7) + '-01');
  const first = parseISODate(cursor);
  const offset = (first.getDay() - weekStartsOn + 7) % 7;
  const start = addDays(cursor, -offset);
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const byDate = new Map<string, CalItem[]>();
  for (const it of items) byDate.set(it.date, [...(byDate.get(it.date) ?? []), it]);
  const month = first.getMonth();
  const names = weekStartsOn ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const shift = (n: number) => setCursor(toISODate(new Date(first.getFullYear(), first.getMonth() + n, 1, 12)));
  const t = today();
  return (
    <div className="glass overflow-hidden rounded-2xl">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <span className="text-[14px] font-semibold">{first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</span>
        <div className="flex items-center gap-1">
          <button aria-label="Previous month" onClick={() => shift(-1)} className="grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-hover"><ChevronLeft size={16} /></button>
          <button onClick={() => setCursor(t.slice(0, 7) + '-01')} className="h-7 rounded-md px-2 text-[12.5px] font-medium text-muted hover:bg-hover">Today</button>
          <button aria-label="Next month" onClick={() => shift(1)} className="grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-hover"><ChevronRight size={16} /></button>
        </div>
      </div>
      <div className="grid grid-cols-7 border-b border-line bg-subtle/50 text-[12px] font-medium text-muted">{names.map((n) => <div key={n} className="px-2 py-1.5">{n}</div>)}</div>
      <div className="grid grid-cols-7">
        {days.map((d, i) => {
          const list = byDate.get(d) ?? [];
          const inMonth = parseISODate(d).getMonth() === month;
          return (
            <div key={d} className={cx('min-h-[92px] border-line p-2', i % 7 !== 6 && 'border-r', i < 35 && 'border-b', !inMonth && 'bg-subtle/60')}>
              <div className={cx('mb-1 grid h-5 w-5 place-items-center rounded-full text-[11.5px]', d === t ? 'bg-accent font-semibold text-accent-ink' : inMonth ? 'text-muted' : 'text-faint')}>{parseISODate(d).getDate()}</div>
              <div className="grid gap-0.5">
                {list.slice(0, 3).map((it) => (
                  <button key={it.id} onClick={it.onClick} title={it.label} className={cx('studio-segment flex min-w-0 items-center gap-1.5 truncate rounded-md px-1.5 py-1 text-left text-[12px] hover:bg-hover', it.muted && 'text-faint line-through')}>
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: it.color ?? 'var(--c-accent)' }} /><span className="truncate">{it.label}</span>
                  </button>
                ))}
                {list.length > 3 && <span className="px-1 text-[11px] text-faint">+{list.length - 3} more</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
