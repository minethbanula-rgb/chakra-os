import * as React from 'react';
import { Link, NavLink, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CalendarRange, CheckCircle2, Columns3, FolderKanban, Hourglass, List, ListChecks, MoreHorizontal, PauseCircle, Plus, Search, X, CalendarDays,
} from 'lucide-react';
import type { Project, Stage, Task, TaskStatus } from '@/data/types';
import { TASK_STATUSES } from '@/data/types';
import { useLive, useMeId, useTables, useMembers, openNewProject, openQuickAdd, openTask, usePrefs, useWorkspace, useMoneyVisible } from '@/data/hooks';
import { moveTask } from '@/data/actions';
import { updateRecord } from '@/data/store';
import { formatDate, today } from '@/lib/dates';
import { isOpenProject, isOverdue, projectProgress, todayBuckets } from '@/lib/domain';
import { shelfDays, shelfState } from '@/lib/shelf';
import { stageLabel, statusLabel } from '@/lib/prefs';
import { formatMoney } from '@/lib/money';
import { MemberAvatar } from '@/components/MemberAvatar';
import { Badge, Button, EmptyState, Input, PageHeader, Panel, Progress, Segmented, StatusBadge, cx, toast } from '@/components/ui';
import { AvatarStack, CountPill, MonthCalendar, PriorityFlag, ShelfChip, STATUS_COLORS } from '@/components/widgets';
import { STAGE_ICONS, STATUS_ICONS } from '@/components/icons';
import { TaskList } from '@/features/tasks';
import { ProjectThumb } from '@/components/ProjectThumb';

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
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="!h-9 pl-9" />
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

type PView = 'sheet' | 'board';

export function Projects() {
  const projects = useLive('projects');
  const tables = useTables();
  const prefs = usePrefs();
  const L = prefs.labels;
  const mobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches;
  const [view, setView] = useViewParam<PView>('pview', mobile ? 'sheet' : 'board', ['sheet', 'board'], { list: 'sheet', timeline: 'board', calendar: 'board' });
  const [filter, setFilter] = useViewParam<'open' | 'all' | 'archived'>('pfilter', 'open', ['open', 'all', 'archived']);
  const [stage, clearStage] = useParamFilter('stage');
  const [q, setQ] = React.useState('');
  const client = (p: Project) => (p.clientId ? tables.clients[p.clientId]?.name ?? '' : '');
  const list = projects
    .filter((p) => (stage ? p.stage === stage : filter === 'open' ? p.stage !== 'Archived' : filter === 'archived' ? p.stage === 'Archived' : true))
    .filter((p) => !q || `${p.name} ${client(p)}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (a.dueOn ?? '9').localeCompare(b.dueOn ?? '9'));
  const stuck = projects.filter((p) => isOpenProject(p) && !p.onHold && shelfState(p, prefs) === 'over').length;

  return (
    <>
      <PageHeader title={stage ? stageLabel(prefs, stage as Stage) : L.projects}
        action={<><Link to="/shelf" className="inline-flex h-10 items-center gap-2 rounded-lg border border-line-strong bg-panel px-3 text-sm font-medium hover:bg-subtle"><Hourglass size={15} className={stuck ? "text-warn" : "text-muted"} />{stuck ? `${stuck} need attention` : "Project health"}</Link><Button variant="primary" onClick={() => openNewProject()}><Plus size={16} />New {L.project.toLowerCase()}</Button></>} />
      <WorkTabs />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented value={view} onChange={setView} options={[{ value: 'board', label: viewLabel(Columns3, 'Board') }, { value: 'sheet', label: viewLabel(List, 'List') }]} />
        {stage ? <FilterChip label={`Stage: ${stageLabel(prefs, stage as Stage)}`} onClear={clearStage} />
          : <Segmented size="sm" value={filter} onChange={setFilter} options={[{ value: 'open', label: 'Non-archived' }, { value: 'archived', label: 'Archived' }, { value: 'all', label: 'All' }]} />}
        <div className="ml-auto"><SearchBox value={q} onChange={setQ} placeholder={`Filter ${L.projects.toLowerCase()}`} /></div>
      </div>
      {!projects.length ? (
        <Panel><EmptyState icon={<FolderKanban size={28} />} title={`No ${L.projects.toLowerCase()} yet`} text="Start one from a template and the milestones and tasks are dated for you." action={<Button variant="primary" onClick={() => openNewProject()}>New {L.project.toLowerCase()}</Button>} /></Panel>
      ) : view === 'board' && filter !== 'archived' ? <ProjectBoard projects={list} onlyStage={stage as Stage | null} />
        : <ProjectTable projects={list} />}
    </>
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
  const open = isOpenProject(p);
  const late = !!p.dueOn && open && p.dueOn < today();
  return (
    <article draggable onDragStart={(e) => { e.dataTransfer.setData('text/project', p.id); e.dataTransfer.effectAllowed = 'move'; }}
      onClick={() => nav(`/work/p/${p.id}`)} onKeyDown={(e) => e.key === 'Enter' && nav(`/work/p/${p.id}`)} tabIndex={0} role="link" aria-label={p.name}
      className="glass cursor-pointer rounded-xl p-3 transition-all hover:-translate-y-px hover:shadow-[0_6px_16px_-8px_rgb(0_0_0/0.25)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/20">
      <div className="flex items-start gap-2.5">
        <ProjectThumb project={p} size={30} />
        <div className="min-w-0 flex-1">
          <h3 className="break-words text-[14px] font-semibold leading-snug">{p.name}</h3>
          <p className="truncate text-[12.5px] text-muted">{p.clientId ? tables.clients[p.clientId]?.name : 'No client'}</p>
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[12px]">
        {p.onHold ? <Badge tone="warn"><PauseCircle size={12} />On hold</Badge> : open ? <ShelfChip project={p} compact /> : <Badge tone="good"><CheckCircle2 size={12} />{stageLabel(prefs, p.stage)}</Badge>}
        {p.dueOn && <span className={cx('inline-flex h-6 items-center gap-1 rounded-md px-1.5', late ? 'bg-bad-soft font-medium text-bad' : 'bg-subtle text-muted')}><CalendarDays size={12} />{formatDate(p.dueOn)}</span>}
        {prog.total > 0 && <span className="ml-auto text-faint">{prog.done}/{prog.total}</span>}
      </div>
      {prog.total > 0 && <Progress value={prog.pct} className="mt-2" />}
    </article>
  );
}

function ProjectBoard({ projects, onlyStage }: { projects: Project[]; onlyStage: Stage | null }) {
  const prefs = usePrefs();
  const [over, setOver] = React.useState<Stage | null>(null);
  const stages = onlyStage ? [onlyStage] : (['Lead', 'Planning', 'In progress', 'Review', 'Delivered'] as Stage[]).filter((s) => !prefs.hiddenStages.includes(s) || projects.some((p) => p.stage === s));
  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-4 md:mx-0 md:px-0" style={{ display: 'grid', gridTemplateColumns: `repeat(${stages.length}, minmax(230px, 1fr))` }}>
      {stages.map((stage) => {
        const items = projects.filter((p) => p.stage === stage).sort((a, b) => shelfDays(b) - shelfDays(a));
        return (
          <section key={stage} aria-label={stageLabel(prefs, stage)}
            onDragOver={(e) => { e.preventDefault(); setOver(stage); }} onDragLeave={() => setOver(null)}
            onDrop={(e) => { e.preventDefault(); setOver(null); const id = e.dataTransfer.getData('text/project'); if (id) { updateRecord('projects', id, { stage }, `Move to ${stageLabel(prefs, stage)}`); toast(`Moved to ${stageLabel(prefs, stage)}`, { undo: true }); } }}
            className={cx('flex min-w-0 snap-start flex-col gap-2.5 rounded-2xl border border-line bg-subtle/70 p-2 transition-colors', over === stage && 'bg-accent-soft outline-2 outline-dashed outline-accent/40')}>
            <ColumnHeader icon={STAGE_ICONS[stage]} label={stageLabel(prefs, stage)} count={items.length} onAdd={stage === 'Delivered' ? undefined : () => openNewProject(null, stage)} addLabel={`New project in ${stageLabel(prefs, stage)}`} />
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
              <div className="flex items-start justify-between gap-2"><span className="flex min-w-0 items-center gap-2.5 font-medium"><ProjectThumb project={p} size={28} />{p.name}</span><div className="flex shrink-0 gap-1"><StatusBadge status={p.stage} />{p.onHold && <StatusBadge status="On hold" />}</div></div>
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
                <td className="px-4 py-2.5"><div className="flex items-center gap-3"><ProjectThumb project={p} size={30} /><div className="min-w-0"><div className="font-medium">{p.name}</div><div className="text-xs text-faint">{p.clientId ? tables.clients[p.clientId]?.name : 'No client'}</div></div></div></td>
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

/* =================================================================== */
/* Tasks                                                                */
/* =================================================================== */

type TView = 'list' | 'board' | 'calendar';

export function AllTasks() {
  const tasks = useLive('tasks');
  const meId = useMeId();
  const ws = useWorkspace();
  const prefs = usePrefs();
  const L = prefs.labels;
  const [view, setView] = useViewParam<TView>('tview', 'list', ['list', 'board', 'calendar'], { sheet: 'list' });
  const [scope, setScope] = useViewParam<'mine' | 'all' | 'done'>('tscope', meId ? 'mine' : 'all', ['mine', 'all', 'done']);
  const [status, clearStatus] = useParamFilter('status');
  const [q, setQ] = React.useState('');
  const scoped = tasks.filter((t) => (scope === 'mine' ? t.assigneeId === meId : true));
  const filtered = scoped
    .filter((t) => (status ? t.status === status : scope === 'done' ? t.status === 'Done' : view === 'board' || view === 'calendar' ? true : t.status !== 'Done'))
    .filter((t) => !q || t.title.toLowerCase().includes(q.toLowerCase()));

  return (
    <>
      <PageHeader title={status ? statusLabel(prefs, status as TaskStatus) : L.tasks}
        action={<Button variant="primary" onClick={() => openQuickAdd()}><Plus size={16} />New {L.task.toLowerCase()}</Button>} />
      <WorkTabs />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented value={view} onChange={setView} options={[
          { value: 'list', label: viewLabel(List, 'List') }, { value: 'board', label: viewLabel(Columns3, 'Board') }, { value: 'calendar', label: viewLabel(CalendarRange, 'Calendar') },
        ]} />
        <Segmented size="sm" value={scope} onChange={setScope} options={[...(meId ? [{ value: 'mine' as const, label: 'Mine' }] : []), { value: 'all', label: 'Everyone' }, { value: 'done', label: 'Done' }]} />
        {status && <FilterChip label={`Status: ${statusLabel(prefs, status as TaskStatus)}`} onClear={clearStatus} />}
        <div className="ml-auto"><SearchBox value={q} onChange={setQ} placeholder={`Filter ${L.tasks.toLowerCase()}`} /></div>
      </div>
      {view === 'board' ? <TaskBoard tasks={filtered} />
        : view === 'calendar' ? <MonthCalendar weekStartsOn={ws.weekStartsOn} items={filtered.filter((t) => t.dueOn).map((t) => ({ id: t.id, date: t.dueOn!, label: t.title, color: STATUS_COLORS[t.status], muted: t.status === 'Done', onClick: () => openTask(t.id) }))} />
        : scope === 'done' ? <Panel><TaskList tasks={filtered.sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))} empty={<EmptyState title="Nothing completed yet" />} /></Panel>
        : <GroupedTasks tasks={filtered} weekStartsOn={ws.weekStartsOn} />}
    </>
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

export function TaskCard({ t, showProject = true }: { t: Task; showProject?: boolean }) {
  const tables = useTables();
  const checklist = Object.values(tables.checklist).filter((c) => c.taskId === t.id && !c.deletedAt);
  const project = t.projectId ? tables.projects[t.projectId] : null;
  const late = isOverdue(t);
  return (
    <>
      <h3 className={cx('text-[13.5px] font-medium leading-snug', t.status === 'Done' && 'text-faint line-through')}>{t.title}</h3>
      {showProject && project && <p className="mt-1 flex items-center gap-1.5 truncate text-[12px] text-muted"><ProjectThumb project={project} size={16} />{project.name}</p>}
      <div className="mt-2.5 flex items-center gap-2 text-[12px] text-muted">
        {t.priority === 'High' && <PriorityFlag priority={t.priority} />}
        {t.dueOn && <span className={cx('inline-flex items-center gap-1', late && t.status !== 'Done' && 'font-medium text-bad')}><CalendarDays size={12} />{formatDate(t.dueOn)}</span>}
        {checklist.length > 0 && <span className="inline-flex items-center gap-1"><ListChecks size={12} />{checklist.filter((c) => c.done).length}/{checklist.length}</span>}
        <span className="ml-auto">{t.assigneeId && <MemberAvatar id={t.assigneeId} size={20} />}</span>
      </div>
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
                className="glass cursor-pointer rounded-xl p-3 transition-all hover:-translate-y-px hover:shadow-[0_6px_16px_-8px_rgb(0_0_0/0.18)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/20">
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

