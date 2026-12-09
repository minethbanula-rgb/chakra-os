import * as React from 'react';
import { Link, NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CalendarRange, CheckCircle2, Columns3, FolderKanban, GanttChart, Hourglass, Link2, List, ListChecks, MoreHorizontal, PauseCircle,
  Plus, Search, Sheet as SheetIcon, AlertTriangle, TrendingDown, X, Maximize2, CalendarDays,
} from 'lucide-react';
import type { Project, Stage, Task, TaskStatus } from '@/data/types';
import { OPEN_STAGES, TASK_STATUSES } from '@/data/types';
import { useLive, useMeId, useTables, useMembers, openNewProject, openQuickAdd, openTask, usePrefs, useTaskNumbers, useWorkspace, useMoneyVisible } from '@/data/hooks';
import { moveTask } from '@/data/actions';
import { updateRecord } from '@/data/store';
import { addDays, daysBetween, formatDate, parseISODate, today } from '@/lib/dates';
import { isOpenProject, isOverdue, milestonesOf, projectProgress, todayBuckets } from '@/lib/domain';
import { averageStageDays, shelfDays, shelfState, shelvedProjects } from '@/lib/shelf';
import { stageLabel, statusLabel } from '@/lib/prefs';
import { formatMoney } from '@/lib/money';
import { MemberAvatar } from '@/components/MemberAvatar';
import { Badge, Button, EmptyState, Input, PageHeader, Panel, Progress, Segmented, StatusBadge, cx, toast } from '@/components/ui';
import {
  AvatarStack, BarRows, BigStat, CountPill, Delta, DuePill, MiniBars, MonthCalendar, PriorityFlag, ShelfChip, STAGE_COLORS, STATUS_COLORS,
  StackBar, StepChart, WidgetCard,
} from '@/components/widgets';
import { STAGE_ICONS, STATUS_ICONS } from '@/components/icons';
import { TaskList } from '@/features/tasks';

export function WorkTabs() {
  const L = usePrefs().labels;
  const tab = (to: string, label: string, end = false) => (
    <NavLink to={to} end={end} className={({ isActive }) => cx('relative h-10 px-1 text-sm font-medium', isActive ? 'text-ink after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-accent' : 'text-muted hover:text-ink')}>{label}</NavLink>
  );
  return <div className="mb-5 flex gap-6 border-b border-line md:hidden">{tab('/work', L.projects, true)}{tab('/work/tasks', `All ${L.tasks.toLowerCase()}`)}</div>;
}

function useViewParam<T extends string>(key: string, def: T, allowed: readonly T[], alias: Record<string, T> = {}) {
  const [params, setParams] = useSearchParams();
  const raw = params.get(key) || localStorage.getItem(`chakra-${key}`) || def;
  const value = (alias[raw] ?? raw) as T;
  const set = (v: T) => { localStorage.setItem(`chakra-${key}`, v); const p = new URLSearchParams(params); p.set(key, v); setParams(p, { replace: true }); };
  return [allowed.includes(value) ? value : def, set] as const;
}

function useParamFilter(key: string) {
  const [params, setParams] = useSearchParams();
  const value = params.get(key);
  const clear = () => { const p = new URLSearchParams(params); p.delete(key); setParams(p, { replace: true }); };
  return [value, clear] as const;
}

const viewLabel = (Icon: React.ElementType, text: string) => <span className="flex items-center gap-1.5"><Icon size={14} />{text}</span>;

function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative w-full sm:w-56">
      <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="!h-8 pl-9" />
    </div>
  );
}

function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-accent-soft px-2.5 text-[12.5px] font-medium text-accent">
      {label}<button aria-label="Clear filter" onClick={onClear} className="grid h-5 w-5 place-items-center rounded hover:bg-accent/15"><X size={13} /></button>
    </span>
  );
}

/** Team avatars for page headers. */
export function TeamStack() {
  const members = useMembers();
  return (
    <Link to="/settings/team" title="Team" className="flex items-center rounded-full">
      <AvatarStack ids={members.map((m) => m.id)} max={4} size={30} />
      <span className="-ml-1.5 grid h-[30px] w-[30px] place-items-center rounded-full border border-dashed border-line-strong bg-panel text-faint ring-2 ring-panel"><Plus size={14} /></span>
    </Link>
  );
}

/* =================================================================== */
/* Projects                                                             */
/* =================================================================== */

type PView = 'sheet' | 'board' | 'calendar' | 'timeline';

export function Projects() {
  const projects = useLive('projects');
  const tables = useTables();
  const prefs = usePrefs();
  const L = prefs.labels;
  const mobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;
  const [view, setView] = useViewParam<PView>('pview', mobile ? 'sheet' : 'board', ['sheet', 'board', 'calendar', 'timeline'], { list: 'sheet' });
  const [filter, setFilter] = useViewParam<'open' | 'all' | 'archived'>('pfilter', 'open', ['open', 'all', 'archived']);
  const [stage, clearStage] = useParamFilter('stage');
  const [q, setQ] = React.useState('');
  const client = (p: Project) => (p.clientId ? tables.clients[p.clientId]?.name ?? '' : '');
  const list = projects
    .filter((p) => (stage ? p.stage === stage : filter === 'open' ? p.stage !== 'Archived' : filter === 'archived' ? p.stage === 'Archived' : true))
    .filter((p) => !q || `${p.name} ${client(p)}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (a.dueOn ?? '9').localeCompare(b.dueOn ?? '9'));

  return (
    <>
      <PageHeader title={stage ? stageLabel(prefs, stage as Stage) : L.projects}
        sub={`Every ${L.project.toLowerCase()} from first enquiry to delivery. See what's moving, what's due and what has been sitting on the shelf too long.`}
        action={<><span className="hidden md:block"><TeamStack /></span><Button variant="primary" onClick={() => openNewProject()}><Plus size={16} />New {L.project.toLowerCase()}</Button></>} />
      <WorkTabs />
      {!!projects.length && <ProjectWidgets projects={projects} />}
      <div className="mb-4 mt-6 flex flex-wrap items-center gap-2">
        <Segmented value={view} onChange={setView} options={[
          { value: 'sheet', label: viewLabel(SheetIcon, 'Spreadsheet') }, { value: 'board', label: viewLabel(Columns3, 'Board') },
          { value: 'calendar', label: viewLabel(CalendarRange, 'Calendar') }, { value: 'timeline', label: viewLabel(GanttChart, 'Timeline') },
        ]} />
        {stage ? <FilterChip label={`Stage: ${stageLabel(prefs, stage as Stage)}`} onClear={clearStage} />
          : <Segmented size="sm" value={filter} onChange={setFilter} options={[{ value: 'open', label: 'Current' }, { value: 'archived', label: 'Archived' }, { value: 'all', label: 'All' }]} />}
        <div className="ml-auto"><SearchBox value={q} onChange={setQ} placeholder={`Filter ${L.projects.toLowerCase()}`} /></div>
      </div>
      {!projects.length ? (
        <Panel><EmptyState icon={<FolderKanban size={28} />} title={`No ${L.projects.toLowerCase()} yet`} text="Start one from a template and the milestones and tasks are dated for you." action={<Button variant="primary" onClick={() => openNewProject()}>New {L.project.toLowerCase()}</Button>} /></Panel>
      ) : view === 'board' && filter !== 'archived' ? <ProjectBoard projects={list} onlyStage={stage as Stage | null} />
        : view === 'calendar' ? <ProjectCalendar projects={list} />
        : view === 'timeline' ? <ProjectTimeline projects={list} />
        : <ProjectTable projects={list} />}
    </>
  );
}

function ProjectWidgets({ projects }: { projects: Project[] }) {
  const prefs = usePrefs();
  const open = projects.filter(isOpenProject);
  const stages = OPEN_STAGES.filter((s) => !prefs.hiddenStages.includes(s) || open.some((p) => p.stage === s));
  const shelved = shelvedProjects(open, prefs);
  const over = shelved.filter((x) => x.state === 'over');
  const avg = averageStageDays(projects);
  const now = Date.now();
  const t = today();
  const deliveredOn = (p: Project) => [...(p.stageLog ?? [])].reverse().find((e) => e.stage === 'Delivered')?.at.slice(0, 10) ?? (p.stage === 'Delivered' ? p.updatedAt.slice(0, 10) : null);
  const delivered = projects.map(deliveredOn).filter(Boolean) as string[];
  const last30 = delivered.filter((d) => d > addDays(t, -30)).length;
  const prev30 = delivered.filter((d) => d <= addDays(t, -30) && d > addDays(t, -60)).length;
  const weekly = Array.from({ length: 8 }, (_, i) => delivered.filter((d) => d > addDays(t, -7 * (8 - i)) && d <= addDays(t, -7 * (7 - i))).length);
  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_0.85fr_1.35fr]">
      <WidgetCard icon={<FolderKanban />} title={`${prefs.labels.project} status`} tools={<Link to="/shelf" aria-label="Open shelf time"><Maximize2 size={13} /></Link>}>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
          {stages.map((s) => { const Icon = STAGE_ICONS[s]; return <Link key={s} to={`/work?stage=${encodeURIComponent(s)}`} className="rounded-lg hover:opacity-80"><BigStat value={open.filter((p) => p.stage === s).length} label={stageLabel(prefs, s)} icon={stages.length <= 3 ? <Icon /> : undefined} /></Link>; })}
        </div>
        <StackBar className="mt-4" height={44} segments={stages.map((s) => ({ label: stageLabel(prefs, s), value: open.filter((p) => p.stage === s).length, color: STAGE_COLORS[s] }))} />
        <div className="mt-2 flex justify-between text-[11.5px] text-faint"><span>{open.length} open</span><span>{open.filter((p) => p.onHold).length} on hold</span></div>
      </WidgetCard>
      <div className="grid gap-4 max-sm:hidden">
        <WidgetCard icon={<Hourglass />} title="On the shelf" tools={<Link to="/shelf" aria-label="Open shelf time"><Maximize2 size={13} /></Link>}>
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className={cx('tabular text-[22px] font-semibold leading-none', over.length > 0 && 'text-bad')}>{over.length}</div>
              <div className="mt-1.5 text-xs text-muted">{over.length ? 'past their stage limit' : 'nothing overdue in its stage'}{shelved.length - over.length > 0 && <span className="text-warn"> · {shelved.length - over.length} close</span>}</div>
            </div>
            <MiniBars values={open.map((p) => shelfDays(p, now)).sort((a, b) => a - b).slice(-12)} highlight="max" />
          </div>
        </WidgetCard>
        <WidgetCard icon={<CheckCircle2 />} title="Delivered" sub="30 days">
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="tabular text-[22px] font-semibold leading-none">{last30}</div>
              <div className="mt-1.5"><Delta pct={prev30 ? ((last30 - prev30) / prev30) * 100 : null} note={prev30 ? '(prev 30d)' : 'first delivery period'} /></div>
            </div>
            <MiniBars values={weekly} />
          </div>
        </WidgetCard>
      </div>
      <WidgetCard icon={<Hourglass />} title="Time in each stage" sub="(average days)" className="max-sm:hidden">
        <BarRows rows={stages.map((s) => ({ label: stageLabel(prefs, s), value: avg[s].avg, display: avg[s].count ? `${avg[s].avg.toFixed(avg[s].avg < 10 ? 1 : 0)}d` : '—', limit: prefs.shelfLimits[s] || undefined, color: STAGE_COLORS[s] }))} />
        <p className="mt-3 text-[11.5px] text-faint">Marks show each stage's limit. Change limits in Settings → Customize.</p>
      </WidgetCard>
    </div>
  );
}

/* ---------- Board ---------- */

function ColumnHeader({ icon: Icon, label, count, onAdd, addLabel }: { icon: React.ElementType; label: string; count: number; onAdd?: () => void; addLabel?: string }) {
  return (
    <div className="flex items-center justify-between px-1 py-1.5">
      <span className="flex items-center gap-2 text-[13.5px] font-medium"><Icon size={16} className="text-faint" />{label}<CountPill>{count}</CountPill></span>
      {onAdd ? <button aria-label={addLabel} onClick={onAdd} className="grid h-7 w-7 place-items-center rounded-md text-faint hover:bg-hover hover:text-ink"><Plus size={15} /></button>
        : <span className="grid h-7 w-7 place-items-center text-faint"><MoreHorizontal size={16} /></span>}
    </div>
  );
}

function ProjectCard({ p }: { p: Project }) {
  const tables = useTables();
  const prefs = usePrefs();
  const nav = useNavigate();
  const prog = projectProgress(tables, p.id);
  const late = !!p.dueOn && isOpenProject(p) && p.dueOn < today();
  const next = milestonesOf(tables, p.id).find((m) => m.status !== 'Complete');
  const people = [p.ownerId, ...Object.values(tables.tasks).filter((x) => x.projectId === p.id && !x.deletedAt).map((x) => x.assigneeId)];
  return (
    <article draggable onDragStart={(e) => { e.dataTransfer.setData('text/project', p.id); e.dataTransfer.effectAllowed = 'move'; }}
      onClick={() => nav(`/work/p/${p.id}`)} onKeyDown={(e) => e.key === 'Enter' && nav(`/work/p/${p.id}`)} tabIndex={0} role="link" aria-label={p.name}
      className="glass group cursor-pointer rounded-xl p-3.5 transition-all hover:-translate-y-px hover:shadow-[0_6px_16px_-8px_rgb(0_0_0/0.18)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/20">
      <div className="flex items-center justify-between gap-2 text-[12px]">
        <span className="flex min-w-0 items-center gap-1 text-faint"><Link2 size={12} className="shrink-0" /><span className="truncate">{p.clientId ? tables.clients[p.clientId]?.name : 'No client'}</span></span>
        {p.onHold ? <Badge tone="warn"><PauseCircle size={12} />On hold</Badge> : isOpenProject(p) ? <ShelfChip project={p} compact /> : <Badge tone="good"><CheckCircle2 size={12} />{stageLabel(prefs, p.stage)}</Badge>}
      </div>
      <h3 className="mt-2 text-[14px] font-semibold leading-snug">{p.name}</h3>
      <p className="mt-0.5 truncate text-[12.5px] text-faint"><span className="tree-corner" />{next ? next.title : p.description || 'No milestone planned'}</p>
      {(p.dueOn || prog.total > 0) && (
        <div className="mt-3 flex items-center gap-2">
          <DuePill date={p.dueOn} late={late} />
          {prog.total > 0 && <Progress value={prog.pct} className="flex-1" />}
        </div>
      )}
      <footer className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5 text-[12px] text-muted">
        <AvatarStack ids={people} max={3} size={22} />
        <span className="flex items-center gap-3">
          {prog.total > 0 && <span className="flex items-center gap-1"><ListChecks size={13} />{prog.done}/{prog.total}</span>}
          <span className="text-faint">{formatDate(p.startOn ?? p.createdAt.slice(0, 10))}</span>
        </span>
      </footer>
    </article>
  );
}

function ProjectBoard({ projects, onlyStage }: { projects: Project[]; onlyStage: Stage | null }) {
  const prefs = usePrefs();
  const [over, setOver] = React.useState<Stage | null>(null);
  const stages = onlyStage ? [onlyStage] : (['Lead', 'Planning', 'In progress', 'Review', 'Delivered'] as Stage[]).filter((s) => !prefs.hiddenStages.includes(s) || projects.some((p) => p.stage === s));
  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 md:mx-0 md:px-0" style={{ display: 'grid', gridTemplateColumns: `repeat(${stages.length}, minmax(208px, 1fr))` }}>
      {stages.map((stage) => {
        const items = projects.filter((p) => p.stage === stage).sort((a, b) => shelfDays(b) - shelfDays(a));
        return (
          <section key={stage} aria-label={stageLabel(prefs, stage)}
            onDragOver={(e) => { e.preventDefault(); setOver(stage); }} onDragLeave={() => setOver(null)}
            onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/project'); if (id) { updateRecord('projects', id, { stage }, `Move to ${stageLabel(prefs, stage)}`); toast(`Moved to ${stageLabel(prefs, stage)}`, { undo: true }); } }}
            className={cx('flex min-w-0 snap-start flex-col gap-2.5 rounded-2xl p-1 transition-colors', over === stage && 'bg-accent-soft outline-2 outline-dashed outline-accent/40')}>
            <ColumnHeader icon={STAGE_ICONS[stage]} label={stageLabel(prefs, stage)} count={items.length} onAdd={stage === 'Delivered' ? undefined : () => openNewProject()} addLabel={`New project in ${stageLabel(prefs, stage)}`} />
            {items.map((p) => <ProjectCard key={p.id} p={p} />)}
            {!items.length && <div className="rounded-xl border border-dashed border-line-strong px-3 py-8 text-center text-xs text-faint">Drop here</div>}
          </section>
        );
      })}
    </div>
  );
}

/* ---------- Spreadsheet ---------- */

function ProjectTable({ projects }: { projects: Project[] }) {
  const tables = useTables();
  const ws = useWorkspace();
  const prefs = usePrefs();
  const money = useMoneyVisible();
  const nav = useNavigate();
  if (!projects.length) return <Panel><EmptyState title={`No ${prefs.labels.projects.toLowerCase()} match`} /></Panel>;
  return (
    <Panel bodyClass="overflow-x-auto">
      <div className="divide-y divide-line md:hidden">
        {projects.map((p) => {
          const prog = projectProgress(tables, p.id);
          return (
            <button key={p.id} onClick={() => nav(`/work/p/${p.id}`)} className="grid w-full gap-1.5 px-4 py-3 text-left hover:bg-subtle">
              <div className="flex items-start justify-between gap-2"><span className="font-medium">{p.name}</span><div className="flex shrink-0 gap-1"><StatusBadge status={p.stage} />{p.onHold && <StatusBadge status="On hold" />}</div></div>
              <div className="flex items-center justify-between gap-3 text-xs text-muted"><span className="truncate">{p.clientId ? tables.clients[p.clientId]?.name : 'No client'}{p.dueOn ? ` · due ${formatDate(p.dueOn)}` : ''}</span>{isOpenProject(p) && <ShelfChip project={p} compact />}</div>
              {prog.total > 0 && <Progress value={prog.pct} />}
            </button>
          );
        })}
      </div>
      <table className="hidden w-full min-w-[820px] text-[13px] md:table">
        <thead><tr className="border-b border-line bg-subtle/60 text-left text-[12px] text-muted">
          <th className="px-4 py-2.5 font-medium">{prefs.labels.project}</th><th className="px-3 font-medium">Stage</th><th className="px-3 font-medium">Time in stage</th>
          <th className="px-3 font-medium">Progress</th><th className="px-3 font-medium">Due</th><th className="px-3 font-medium">Owner</th>{money && <th className="px-4 text-right font-medium">Budget</th>}
        </tr></thead>
        <tbody className="divide-y divide-line">
          {projects.map((p) => {
            const prog = projectProgress(tables, p.id);
            const late = !!p.dueOn && isOpenProject(p) && p.dueOn < today();
            return (
              <tr key={p.id} onClick={() => nav(`/work/p/${p.id}`)} className="cursor-pointer hover:bg-subtle">
                <td className="px-4 py-2.5"><div className="font-medium">{p.name}</div><div className="text-xs text-faint">{p.clientId ? tables.clients[p.clientId]?.name : 'No client'}</div></td>
                <td className="px-3"><div className="flex gap-1"><StatusBadge status={p.stage} />{p.onHold && <StatusBadge status="On hold" />}</div></td>
                <td className="px-3">{isOpenProject(p) ? <ShelfChip project={p} compact /> : <span className="text-faint">—</span>}</td>
                <td className="w-40 px-3">{prog.total ? <><Progress value={prog.pct} /><div className="mt-1 text-xs text-faint">{prog.done}/{prog.total} {prog.unit}</div></> : <span className="text-xs text-faint">—</span>}</td>
                <td className={cx('px-3', late ? 'font-medium text-bad' : 'text-muted')}>{p.dueOn ? formatDate(p.dueOn) : '—'}</td>
                <td className="px-3">{p.ownerId ? <MemberAvatar id={p.ownerId} size={24} /> : <span className="text-faint">—</span>}</td>
                {money && <td className="tabular px-4 text-right">{p.budgetMinor ? formatMoney(p.budgetMinor, ws.currency) : '—'}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </Panel>
  );
}

/* ---------- Calendar & timeline ---------- */

function ProjectCalendar({ projects }: { projects: Project[] }) {
  const tables = useTables();
  const ws = useWorkspace();
  const prefs = usePrefs();
  const nav = useNavigate();
  const items = projects.flatMap((p) => [
    ...(p.dueOn ? [{ id: `p-${p.id}`, date: p.dueOn, label: `${p.name} due`, color: STAGE_COLORS[p.stage], onClick: () => nav(`/work/p/${p.id}`) }] : []),
    ...(prefs.modules.milestones ? milestonesOf(tables, p.id).filter((m) => m.dueOn).map((m) => ({ id: m.id, date: m.dueOn!, label: m.title, color: 'var(--c-accent)', muted: m.status === 'Complete', onClick: () => nav(`/work/p/${p.id}`) })) : []),
  ]);
  return <MonthCalendar items={items} weekStartsOn={ws.weekStartsOn} />;
}

function ProjectTimeline({ projects }: { projects: Project[] }) {
  const tables = useTables();
  const prefs = usePrefs();
  const nav = useNavigate();
  const t = today();
  const dated = projects.filter((p) => p.startOn || p.dueOn);
  const undated = projects.filter((p) => !p.startOn && !p.dueOn);
  const starts = dated.map((p) => p.startOn ?? p.dueOn!);
  const ends = dated.map((p) => p.dueOn ?? addDays(p.startOn!, 14));
  let from = [...starts, addDays(t, -14)].sort()[0];
  let to = [...ends, addDays(t, 28)].sort().at(-1)!;
  from = addDays(from, -((parseISODate(from).getDay() + 6) % 7));
  to = addDays(to, 7);
  const span = Math.max(14, daysBetween(from, to));
  const pct = (d: string) => (daysBetween(from, d) / span) * 100;
  const weeks = Array.from({ length: Math.ceil(span / 7) }, (_, i) => addDays(from, i * 7));
  const every = weeks.length > 30 ? 4 : weeks.length > 15 ? 2 : 1;
  const tick = (d: string) => parseISODate(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (!projects.length) return <Panel><EmptyState title={`No ${prefs.labels.projects.toLowerCase()} match`} /></Panel>;
  return (
    <div className="glass overflow-hidden rounded-2xl">
      <div className="scroll-thin overflow-x-auto">
        <div className="min-w-[860px]">
          <div className="grid grid-cols-[220px_minmax(0,1fr)] border-b border-line bg-subtle/60 text-[11.5px] text-faint">
            <div className="px-4 py-2 font-medium text-muted">{prefs.labels.project}</div>
            <div className="relative h-8">{weeks.filter((_, i) => i % every === 0).map((w) => <span key={w} className="absolute top-2 -translate-x-1/2 whitespace-nowrap" style={{ left: `${pct(w)}%` }}>{tick(w)}</span>)}</div>
          </div>
          {dated.map((p) => {
            const s = p.startOn ?? addDays(p.dueOn!, -14);
            const e = p.dueOn ?? addDays(p.startOn!, 14);
            const prog = projectProgress(tables, p.id);
            const late = !!p.dueOn && isOpenProject(p) && p.dueOn < t;
            return (
              <div key={p.id} className="grid grid-cols-[220px_minmax(0,1fr)] border-b border-line last:border-b-0 hover:bg-subtle/50">
                <button onClick={() => nav(`/work/p/${p.id}`)} className="min-w-0 px-4 py-2.5 text-left">
                  <div className="truncate text-[13px] font-medium">{p.name}</div>
                  <div className="truncate text-[11.5px] text-faint">{stageLabel(prefs, p.stage)}{isOpenProject(p) ? ` · ${shelfDays(p)}d in stage` : ''}</div>
                </button>
                <div className="relative">
                  {weeks.map((w) => <span key={w} className="absolute inset-y-0 w-px bg-line" style={{ left: `${pct(w)}%` }} />)}
                  <span className="absolute inset-y-0 z-10 w-0.5 bg-accent/70" style={{ left: `${pct(t)}%` }} title="Today" />
                  <button onClick={() => nav(`/work/p/${p.id}`)} title={`${formatDate(s)} → ${formatDate(e)}`}
                    className={cx('absolute top-1/2 h-6 -translate-y-1/2 overflow-hidden rounded-md text-left text-[11px] font-medium text-ink ring-1 ring-inset', late ? 'ring-bad/40' : 'ring-black/5', shelfState(p, prefs) === 'over' && 'outline-2 outline-dashed outline-bad/50')}
                    style={{ left: `${pct(s)}%`, width: `${Math.max(1.5, pct(e) - pct(s))}%`, background: `color-mix(in srgb, ${STAGE_COLORS[p.stage]} 35%, var(--c-panel))` }}>
                    <span className="absolute inset-y-0 left-0" style={{ width: `${prog.pct}%`, background: STAGE_COLORS[p.stage] }} />
                    <span className="relative truncate px-2 leading-6">{prog.total ? `${prog.pct}%` : ''}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      {undated.length > 0 && <div className="border-t border-line px-4 py-2.5 text-[12px] text-faint">No dates: {undated.map((p) => p.name).join(', ')}</div>}
    </div>
  );
}

/* =================================================================== */
/* Tasks                                                                */
/* =================================================================== */

type TView = 'list' | 'sheet' | 'board' | 'calendar';

export function AllTasks() {
  const tasks = useLive('tasks');
  const meId = useMeId();
  const ws = useWorkspace();
  const prefs = usePrefs();
  const L = prefs.labels;
  const [view, setView] = useViewParam<TView>('tview', 'board', ['list', 'sheet', 'board', 'calendar']);
  const [scope, setScope] = useViewParam<'mine' | 'all' | 'done'>('tscope', meId ? 'mine' : 'all', ['mine', 'all', 'done']);
  const [status, clearStatus] = useParamFilter('status');
  const [q, setQ] = React.useState('');
  const scoped = tasks.filter((t) => (scope === 'mine' ? t.assigneeId === meId : true));
  const filtered = scoped
    .filter((t) => (status ? t.status === status : scope === 'done' ? t.status === 'Done' : view === 'board' || view === 'calendar' || view === 'sheet' ? true : t.status !== 'Done'))
    .filter((t) => !q || t.title.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <PageHeader title={status ? statusLabel(prefs, status as TaskStatus) : L.tasks}
        sub={`Stay on top of your ${L.tasks.toLowerCase()}, watch progress and keep work moving. Press N anywhere to add one.`}
        action={<><span className="hidden md:block"><TeamStack /></span><Button variant="primary" onClick={() => openQuickAdd()}><Plus size={16} />New {L.task.toLowerCase()}</Button></>} />
      <WorkTabs />
      {!!tasks.length && <TaskWidgets tasks={scope === 'mine' ? scoped : tasks} />}
      <div className="mb-4 mt-6 flex flex-wrap items-center gap-2">
        <Segmented value={view} onChange={setView} options={[
          { value: 'list', label: viewLabel(List, 'List') }, { value: 'sheet', label: viewLabel(SheetIcon, 'Spreadsheet') },
          { value: 'board', label: viewLabel(Columns3, 'Board') }, { value: 'calendar', label: viewLabel(CalendarRange, 'Calendar') },
        ]} />
        <Segmented size="sm" value={scope} onChange={setScope} options={[...(meId ? [{ value: 'mine' as const, label: 'Mine' }] : []), { value: 'all', label: 'Everyone' }, { value: 'done', label: 'Done' }]} />
        {status && <FilterChip label={`Status: ${statusLabel(prefs, status as TaskStatus)}`} onClear={clearStatus} />}
        <div className="ml-auto"><SearchBox value={q} onChange={setQ} placeholder={`Filter ${L.tasks.toLowerCase()}`} /></div>
      </div>
      {view === 'board' ? <TaskBoard tasks={filtered} />
        : view === 'sheet' ? <TaskTable tasks={filtered} />
        : view === 'calendar' ? <MonthCalendar weekStartsOn={ws.weekStartsOn} items={filtered.filter((t) => t.dueOn).map((t) => ({ id: t.id, date: t.dueOn!, label: t.title, color: STATUS_COLORS[t.status], muted: t.status === 'Done', onClick: () => openTask(t.id) }))} />
        : scope === 'done' ? <Panel><TaskList tasks={filtered.sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))} empty={<EmptyState title="Nothing completed yet" />} /></Panel>
        : <GroupedTasks tasks={filtered} weekStartsOn={ws.weekStartsOn} />}
    </>
  );
}

function TaskWidgets({ tasks }: { tasks: Task[] }) {
  const prefs = usePrefs();
  const t = today();
  const days = 14;
  const dayKeys = Array.from({ length: days }, (_, i) => addDays(t, i - days + 1));
  const doneOn = (d: string) => tasks.filter((x) => x.completedAt && x.completedAt.slice(0, 10) === d).length;
  const done7 = tasks.filter((x) => x.completedAt && x.completedAt.slice(0, 10) > addDays(t, -7)).length;
  const donePrev7 = tasks.filter((x) => x.completedAt && x.completedAt.slice(0, 10) <= addDays(t, -7) && x.completedAt.slice(0, 10) > addDays(t, -14)).length;
  const overdue = tasks.filter((x) => isOverdue(x)).length;
  const openOn = (d: string) => tasks.filter((x) => x.createdAt.slice(0, 10) <= d && (!x.completedAt || x.completedAt.slice(0, 10) > d)).length;
  const doneBy = (d: string) => tasks.filter((x) => x.completedAt && x.completedAt.slice(0, 10) <= d && x.completedAt.slice(0, 10) >= dayKeys[0]).length;
  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_0.85fr_1.35fr]">
      <WidgetCard icon={<ListChecks />} title={`${prefs.labels.task} status`} tools={<Link to="/work/tasks?tview=board" aria-label="Open board"><Maximize2 size={13} /></Link>}>
        <div className="grid grid-cols-3 gap-3">
          {(['To do', 'Doing', 'Review'] as TaskStatus[]).map((s) => { const Icon = STATUS_ICONS[s]; return <Link key={s} to={`/work/tasks?status=${encodeURIComponent(s)}`} className="hover:opacity-80"><BigStat value={tasks.filter((x) => x.status === s).length} label={statusLabel(prefs, s)} icon={<Icon />} /></Link>; })}
        </div>
        <StackBar className="mt-4" height={44} segments={TASK_STATUSES.map((s) => ({ label: statusLabel(prefs, s), value: tasks.filter((x) => x.status === s).length, color: STATUS_COLORS[s] }))} />
        <div className="mt-2 flex justify-between text-[11.5px] text-faint"><span>{statusLabel(prefs, 'To do')}</span><span>{statusLabel(prefs, 'Done')}</span></div>
      </WidgetCard>
      <div className="grid gap-4 max-sm:hidden">
        <WidgetCard icon={<CheckCircle2 />} title="Completed">
          <div className="flex items-end justify-between gap-3">
            <div><div className="tabular text-[22px] font-semibold leading-none">{done7}</div><div className="mt-1.5"><Delta pct={donePrev7 ? ((done7 - donePrev7) / donePrev7) * 100 : null} note={donePrev7 ? '(7d)' : 'last 7 days'} /></div></div>
            <MiniBars values={dayKeys.map(doneOn)} />
          </div>
        </WidgetCard>
        <WidgetCard icon={<AlertTriangle />} title="Overdue">
          <div className="flex items-end justify-between gap-3">
            <div><div className={cx('tabular text-[22px] font-semibold leading-none', overdue > 0 && 'text-bad')}>{overdue}</div><div className="mt-1.5 text-xs text-muted">{overdue ? 'reschedule or drop them' : 'all on time'}</div></div>
            <CalendarDays size={28} className="text-line-strong" />
          </div>
        </WidgetCard>
      </div>
      <WidgetCard icon={<TrendingDown />} title="Burndown" sub="(open tasks, 14 days)" className="max-sm:hidden">
        <StepChart height={156} labels={dayKeys.map((d) => formatDate(d))} series={[
          { name: 'Open', values: dayKeys.map(openOn), color: 'var(--c-accent)', fill: true },
          { name: 'Completed', values: dayKeys.map(doneBy), color: 'var(--c-warn)' },
        ]} />
        <div className="mt-1 flex gap-4 text-[11.5px] text-muted"><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-accent" />Open</span><span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-warn" />Completed</span></div>
      </WidgetCard>
    </div>
  );
}

function GroupedTasks({ tasks, weekStartsOn }: { tasks: Task[]; weekStartsOn: 0 | 1 }) {
  const b = todayBuckets(tasks, { weekStartsOn });
  const groups: [string, Task[], string?][] = [['Overdue', b.overdue, 'text-bad'], ['Today', b.today], ['Next 7 days', b.week], ['Later', b.later], ['No due date', b.noDate]];
  if (!tasks.length) return <Panel><EmptyState title="No open tasks" text="Press N anywhere to add one." action={<Button onClick={() => openQuickAdd()}>Add task</Button>} /></Panel>;
  return (
    <div className="grid gap-4">
      {groups.filter(([, l]) => l.length).map(([label, list, cls]) => (
        <Panel key={label} title={<span className={cls}>{label} <span className="font-normal text-faint">· {list.length}</span></span>}><TaskList tasks={list} /></Panel>
      ))}
    </div>
  );
}

function TaskTable({ tasks }: { tasks: Task[] }) {
  const tables = useTables();
  const prefs = usePrefs();
  const nums = useTaskNumbers();
  if (!tasks.length) return <Panel><EmptyState title="No tasks match" /></Panel>;
  const sorted = [...tasks].sort((a, b) => (a.dueOn ?? '9').localeCompare(b.dueOn ?? '9'));
  return (
    <Panel bodyClass="overflow-x-auto">
      <table className="w-full min-w-[760px] text-[13px]">
        <thead><tr className="border-b border-line bg-subtle/60 text-left text-[12px] text-muted">
          <th className="px-4 py-2.5 font-medium">ID</th><th className="px-3 font-medium">{prefs.labels.task}</th><th className="px-3 font-medium">{prefs.labels.project}</th>
          <th className="px-3 font-medium">Status</th><th className="px-3 font-medium">Priority</th><th className="px-3 font-medium">Assignee</th><th className="px-4 font-medium">Due</th>
        </tr></thead>
        <tbody className="divide-y divide-line">
          {sorted.map((t) => (
            <tr key={t.id} onClick={() => openTask(t.id)} className="cursor-pointer hover:bg-subtle">
              <td className="tabular whitespace-nowrap px-4 py-2.5 text-faint">{prefs.taskKey}-{nums.get(t.id)}</td>
              <td className={cx('px-3 font-medium', t.status === 'Done' && 'text-faint line-through')}>{t.title}</td>
              <td className="px-3 text-muted">{t.projectId ? tables.projects[t.projectId]?.name : '—'}</td>
              <td className="px-3"><StatusBadge status={t.status} kind="task" /></td>
              <td className="px-3"><PriorityFlag priority={t.priority} /></td>
              <td className="px-3">{t.assigneeId ? <MemberAvatar id={t.assigneeId} size={24} /> : <span className="text-faint">—</span>}</td>
              <td className={cx('whitespace-nowrap px-4', isOverdue(t) ? 'font-medium text-bad' : 'text-muted')}>{t.dueOn ? formatDate(t.dueOn) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

export function TaskCard({ t, showProject = true }: { t: Task; showProject?: boolean }) {
  const tables = useTables();
  const prefs = usePrefs();
  const nums = useTaskNumbers();
  const checklist = Object.values(tables.checklist).filter((c) => c.taskId === t.id && !c.deletedAt);
  const project = t.projectId ? tables.projects[t.projectId] : null;
  return (
    <>
      <div className="flex items-center justify-between gap-2 text-[12px]">
        <span className="tabular flex items-center gap-1 text-faint"><Link2 size={12} />{prefs.taskKey}-{nums.get(t.id)}</span>
        <PriorityFlag priority={t.priority} />
      </div>
      <h3 className={cx('mt-2 text-[14px] font-semibold leading-snug', t.status === 'Done' && 'text-faint line-through')}>{t.title}</h3>
      {showProject && <p className="mt-0.5 truncate text-[12.5px] text-faint"><span className="tree-corner" />{project?.name ?? 'No project'}</p>}
      {t.dueOn && <div className="mt-3"><DuePill date={t.dueOn} late={isOverdue(t)} done={t.status === 'Done'} /></div>}
      <footer className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5 text-[12px] text-muted">
        {t.assigneeId ? <MemberAvatar id={t.assigneeId} size={22} /> : <span className="text-faint">Unassigned</span>}
        <span className="flex items-center gap-3">
          {checklist.length > 0 && <span className="flex items-center gap-1"><ListChecks size={13} />{checklist.filter((c) => c.done).length}/{checklist.length}</span>}
          <span className="text-faint">{formatDate(t.createdAt.slice(0, 10))}</span>
        </span>
      </footer>
    </>
  );
}

export function TaskBoard({ tasks, projectId }: { tasks: Task[]; projectId?: string }) {
  const prefs = usePrefs();
  const [over, setOver] = React.useState<TaskStatus | null>(null);
  return (
    <div className="-mx-4 grid snap-x snap-mandatory grid-flow-col gap-4 overflow-x-auto px-4 pb-4 md:mx-0 md:grid-flow-row md:grid-cols-4 md:overflow-visible md:px-0" style={{ gridAutoColumns: 'minmax(260px, 80vw)' }}>
      {TASK_STATUSES.map((status) => {
        const items = tasks.filter((t) => t.status === status).sort((a, b) => a.position - b.position);
        return (
          <section key={status} aria-label={statusLabel(prefs, status)}
            onDragOver={(e) => { e.preventDefault(); setOver(status); }} onDragLeave={() => setOver(null)}
            onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/task'); if (id) moveTask(id, status, null); }}
            className={cx('flex min-w-0 snap-start flex-col gap-2.5 rounded-2xl p-1 transition-colors', over === status && 'bg-accent-soft outline-2 outline-dashed outline-accent/40')}>
            <ColumnHeader icon={STATUS_ICONS[status]} label={statusLabel(prefs, status)} count={items.length} onAdd={() => openQuickAdd({ status, projectId })} addLabel={`Add to ${status}`} />
            {items.map((t) => (
              <article key={t.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/task', t.id)}
                onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(null); const id = e.dataTransfer.getData('text/task'); if (id && id !== t.id) moveTask(id, status, t.id); }}
                onClick={() => openTask(t.id)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && openTask(t.id)}
                className="glass cursor-pointer rounded-xl p-3.5 transition-all hover:-translate-y-px hover:shadow-[0_6px_16px_-8px_rgb(0_0_0/0.18)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/20">
                <TaskCard t={t} showProject={!projectId} />
              </article>
            ))}
            {!items.length && <div className="rounded-xl border border-dashed border-line-strong px-3 py-8 text-center text-xs text-faint">Drop here</div>}
          </section>
        );
      })}
    </div>
  );
}

