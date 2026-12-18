import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Clock, Hourglass, PauseCircle, Timer } from 'lucide-react';
import type { Project, Stage } from '@/data/types';
import { OPEN_STAGES } from '@/data/types';
import { openTask, useLive, usePrefs, useTables, useWorkspace } from '@/data/hooks';
import { isOpenProject } from '@/lib/domain';
import { averageStageDays, holdDays, idleDays, leadTimeDays, shelfDays, shelfState, shelvedProjects } from '@/lib/shelf';
import { stageLabel } from '@/lib/prefs';
import { EmptyState, PageHeader, Panel, Segmented, StatusBadge, cx } from '@/components/ui';
import { BarRows, BigStat, MonthCalendar, ShelfChip, STAGE_COLORS, WidgetCard } from '@/components/widgets';
import { MemberAvatar } from '@/components/MemberAvatar';
import { formatDate, today } from '@/lib/dates';

/** Where projects are sitting, for how long, and which have been on the shelf too long. */
export function Shelf() {
  const projects = useLive('projects');
  const tables = useTables();
  const prefs = usePrefs();
  const nav = useNavigate();
  const [sort, setSort] = React.useState<'shelf' | 'idle'>('shelf');
  const open = projects.filter(isOpenProject);
  const shelved = shelvedProjects(open, prefs);
  const over = shelved.filter((x) => x.state === 'over');
  const avg = averageStageDays(projects);
  const leads = projects.map(leadTimeDays).filter((x): x is number => x !== null);
  const avgLead = leads.length ? leads.reduce((a, b) => a + b, 0) / leads.length : null;
  const onHold = open.filter((p) => p.onHold);
  const stages = OPEN_STAGES.filter((s) => !prefs.hiddenStages.includes(s) || open.some((p) => p.stage === s));
  const rows = open.map((p) => ({ p, shelf: shelfDays(p), idle: idleDays(tables, p.id), state: shelfState(p, prefs) }))
    .sort((a, b) => (sort === 'shelf' ? b.shelf - a.shelf : b.idle - a.idle));
  void shelfState;
  const L = prefs.labels;

  return (
    <>
      <PageHeader title="Project health" sub={`How long each ${L.project.toLowerCase()} has been sitting in its stage, where time goes on average, and what has stalled. Limits are set per stage in Settings → Customize.`} />
      {!projects.length ? <Panel><EmptyState icon={<Hourglass size={28} />} title={`No ${L.projects.toLowerCase()} yet`} text="Shelf time starts counting as soon as a project moves through its stages." /></Panel> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <WidgetCard icon={<AlertTriangle />} title="Past limit"><BigStat value={over.length} label={over.length ? `${L.projects.toLowerCase()} need a push` : 'all within limits'} tone={over.length ? 'bad' : undefined} /></WidgetCard>
            <WidgetCard icon={<Hourglass />} title="Close to limit"><BigStat value={shelved.length - over.length} label="at 75% or more" tone={shelved.length - over.length ? 'warn' : undefined} /></WidgetCard>
            <WidgetCard icon={<PauseCircle />} title="On hold"><BigStat value={onHold.length} label={onHold.length ? `longest ${Math.max(...onHold.map((p) => holdDays(p)))} days` : 'none paused'} /></WidgetCard>
            <WidgetCard icon={<Timer />} title="Lead time"><BigStat value={avgLead === null ? '—' : `${Math.round(avgLead)}d`} label={avgLead === null ? 'no deliveries yet' : `first stage → delivered (${leads.length})`} /></WidgetCard>
          </div>

          <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
            <Panel icon={<Clock />} title={`Open ${L.projects.toLowerCase()}`} sub="Time in current stage and days since anything changed"
              action={<Segmented size="sm" value={sort} onChange={setSort} options={[{ value: 'shelf', label: 'In stage' }, { value: 'idle', label: 'Idle' }]} />}>
              {rows.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[620px] text-[13px]">
                    <thead><tr className="border-b border-line bg-subtle/60 text-left text-[12px] text-muted"><th className="px-4 py-2 font-medium">{L.project}</th><th className="px-3 font-medium">Stage</th><th className="px-3 font-medium">In stage</th><th className="px-3 font-medium">Limit</th><th className="px-3 font-medium">Idle</th><th className="px-4 font-medium">Owner</th></tr></thead>
                    <tbody className="divide-y divide-line">
                      {rows.map(({ p, idle }) => (
                        <tr key={p.id} onClick={() => nav(`/work/p/${p.id}`)} className="cursor-pointer hover:bg-subtle">
                          <td className="px-4 py-2.5"><div className="font-medium">{p.name}</div><div className="text-xs text-faint">{p.clientId ? tables.clients[p.clientId]?.name : 'No client'}{p.onHold ? ' · on hold' : ''}</div></td>
                          <td className="px-3"><StatusBadge status={p.stage} /></td>
                          <td className="px-3"><ShelfChip project={p} compact /></td>
                          <td className="px-3 text-muted">{prefs.shelfLimits[p.stage] ? `${prefs.shelfLimits[p.stage]}d` : '—'}</td>
                          <td className={cx('px-3', idle >= 14 ? 'font-medium text-warn' : 'text-muted')}>{idle}d</td>
                          <td className="px-4">{p.ownerId ? <MemberAvatar id={p.ownerId} size={24} /> : <span className="text-faint">—</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <EmptyState title={`No open ${L.projects.toLowerCase()}`} />}
            </Panel>
            <div className="grid gap-4">
              <WidgetCard icon={<Hourglass />} title="Average days per stage">
                <BarRows rows={stages.map((s) => ({ label: stageLabel(prefs, s), value: avg[s].avg, display: avg[s].count ? `${avg[s].avg.toFixed(avg[s].avg < 10 ? 1 : 0)}d` : '—', limit: prefs.shelfLimits[s] || undefined, color: STAGE_COLORS[s] }))} />
              </WidgetCard>
              <WidgetCard icon={<AlertTriangle />} title="Needs a push">
                {shelved.length ? (
                  <div className="-mx-1 grid gap-1">
                    {shelved.slice(0, 6).map(({ p, days, limit, state }) => (
                      <Link key={p.id} to={`/work/p/${p.id}`} className="flex items-center gap-2 rounded-lg px-1 py-1.5 text-[13px] hover:bg-hover">
                        <span className={cx('h-2 w-2 shrink-0 rounded-full', state === 'over' ? 'bg-bad' : 'bg-warn')} />
                        <span className="min-w-0 flex-1 truncate">{p.name}</span>
                        <span className={cx('tabular shrink-0 text-xs', state === 'over' ? 'text-bad' : 'text-warn')}>{days}/{limit}d</span>
                      </Link>
                    ))}
                  </div>
                ) : <p className="text-[13px] text-muted">Nothing is close to its limit.</p>}
              </WidgetCard>
            </div>
          </div>
        </>
      )}
    </>
  );
}

/** Calendar of everything with a date: tasks, milestones and project due dates. */
export function CalendarPage() {
  const tasks = useLive('tasks');
  const projects = useLive('projects');
  const milestones = useLive('milestones');
  const ws = useWorkspace();
  const prefs = usePrefs();
  const nav = useNavigate();
  const [show, setShow] = React.useState<'all' | 'tasks' | 'projects'>('all');
  const live = new Set(projects.map((p) => p.id));
  const items = [
    ...(show !== 'projects' ? tasks.filter((t) => t.dueOn).map((t) => ({ id: t.id, date: t.dueOn!, label: t.title, color: 'var(--c-accent)', muted: t.status === 'Done', onClick: () => openTask(t.id) })) : []),
    ...(show !== 'tasks' ? projects.filter((p) => p.dueOn).map((p: Project) => ({ id: `p-${p.id}`, date: p.dueOn!, label: `${p.name} due`, color: STAGE_COLORS[p.stage as Stage], onClick: () => nav(`/work/p/${p.id}`) })) : []),
    ...(show !== 'tasks' && prefs.modules.milestones ? milestones.filter((m) => m.dueOn && live.has(m.projectId)).map((m) => ({ id: m.id, date: m.dueOn!, label: m.title, color: 'var(--c-warn)', muted: m.status === 'Complete', onClick: () => nav(`/work/p/${m.projectId}`) })) : []),
  ];
  return (
    <>
      <PageHeader title="Calendar" sub={`Due dates for ${prefs.labels.tasks.toLowerCase()}, ${prefs.labels.projects.toLowerCase()}${prefs.modules.milestones ? ' and milestones' : ''} in one place. Today is ${formatDate(today(), { year: true })}.`}
        action={<Segmented value={show} onChange={setShow} options={[{ value: 'all', label: 'Everything' }, { value: 'tasks', label: prefs.labels.tasks }, { value: 'projects', label: prefs.labels.projects }]} />} />
      <MonthCalendar items={items} weekStartsOn={ws.weekStartsOn} />
      <div className="mt-3 flex flex-wrap gap-4 text-[12px] text-muted">
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-accent" />{prefs.labels.tasks}</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: STAGE_COLORS['In progress'] }} />{prefs.labels.project} due (stage colour)</span>
        {prefs.modules.milestones && <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-warn" />Milestones</span>}
      </div>
    </>
  );
}
