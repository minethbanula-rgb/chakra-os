import * as React from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Home, FolderKanban, Users, Wallet, Settings, Search, Plus, Cloud, CloudOff, Loader2, Moon, Sun, CheckSquare,
  FileText, ArrowLeftRight, RefreshCw, BarChart3, CalendarDays, ChevronDown, ChevronsLeft, ChevronsRight, ArrowLeft,
  Folder, Hourglass, UserPlus, ChevronsUpDown, type LucideIcon,
} from 'lucide-react';
import type { Stage, TaskStatus } from '@/data/types';
import { STAGES, TASK_STATUSES } from '@/data/types';
import { useStore, updateWorkspace } from '@/data/store';
import { useWorkspace, useUI, openQuickAdd, useRecord, useMeId, useMoneyVisible, usePrefs, useLive } from '@/data/hooks';
import { Avatar, Button, cx } from '@/components/ui';
import { BrandMark } from '@/components/Brand';
import { TaskPanel } from '@/features/tasks';
import { QuickAdd, CommandPalette, NewProjectDialog, NewClientDialog } from '@/features/global';
import { inkOn, isHex, stageLabel, statusLabel } from '@/lib/prefs';
import { shelvedProjects } from '@/lib/shelf';
import { isOpenProject } from '@/lib/domain';
import { today } from '@/lib/dates';
import { STAGE_ICONS, STATUS_ICONS } from '@/components/icons';


const NAV_KEYS: Record<string, string> = { t: '/', w: '/work', c: '/clients', m: '/money', s: '/settings', k: '/work/tasks' };

function useShortcuts() {
  const nav = useNavigate();
  React.useEffect(() => {
    let g = false;
    let timer: ReturnType<typeof setTimeout>;
    const h = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || el.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
      const k = e.key.toLowerCase();
      if (g) {
        g = false;
        if (NAV_KEYS[k]) { e.preventDefault(); nav(NAV_KEYS[k]); }
        return;
      }
      if (k === 'g') { g = true; clearTimeout(timer); timer = setTimeout(() => (g = false), 1200); }
      else if (k === 'n') { e.preventDefault(); openQuickAdd(); }
      else if (k === '/') { e.preventDefault(); useUI.setState({ palette: true }); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [nav]);
}

/** Theme, brand colour, corner radius, density and tab title, all from the studio's settings. */
export function useApplyTheme() {
  const ws = useWorkspace();
  const prefs = usePrefs();
  React.useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => document.documentElement.classList.toggle('dark', ws.theme === 'dark' || (ws.theme === 'system' && mq.matches));
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [ws.theme]);
  React.useEffect(() => {
    const root = document.documentElement;
    const accent = isHex(prefs.accent) ? prefs.accent : '#6366f1';
    root.style.setProperty('--c-accent', accent);
    root.style.setProperty('--c-accent-ink', inkOn(accent));
    root.classList.remove('radius-sharp', 'radius-round', 'density-compact');
    if (prefs.radius !== 'soft') root.classList.add(`radius-${prefs.radius}`);
    if (prefs.density === 'compact') root.classList.add('density-compact');
    document.title = ws.name && ws.name !== prefs.appName ? `${ws.name} · ${prefs.appName}` : prefs.appName;
  }, [prefs.accent, prefs.radius, prefs.density, prefs.appName, ws.name]);
}

function SyncBadge({ compact }: { compact?: boolean }) {
  const sync = useStore((s) => s.sync);
  const kind = useStore((s) => s.backend?.kind);
  const label = (t: string) => (compact ? null : t);
  if (sync.status === 'saving') return <span className="inline-flex items-center gap-1.5 text-xs text-faint"><Loader2 size={14} className="animate-spin" />{label('Saving')}</span>;
  if (sync.status === 'error' || sync.status === 'offline')
    return <span title={sync.message} className="inline-flex items-center gap-1.5 text-xs font-medium text-bad"><CloudOff size={14} />{label(sync.status === 'offline' ? 'Offline' : 'Not saved')}</span>;
  return <span className="inline-flex items-center gap-1.5 text-xs text-faint" title={kind === 'cloud' ? 'Saved to the cloud' : 'Saved in this browser'}><Cloud size={14} />{label(kind === 'cloud' ? 'Synced' : 'Saved locally')}</span>;
}

function ThemeToggle() {
  const theme = useWorkspace().theme;
  const dark = theme === 'dark' || (theme === 'system' && typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  return (
    <button aria-label="Toggle dark mode" title="Toggle dark mode" onClick={() => updateWorkspace({ theme: dark ? 'light' : 'dark' })}
      className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-hover hover:text-ink">{dark ? <Sun size={16} /> : <Moon size={16} />}</button>
  );
}

/* ---------- Sidebar ---------- */

interface Child { to: string; label: string; icon: LucideIcon; count?: number; active: boolean }

function NavItem({ to, label, icon: Icon, active, badge, badgeTone, collapsed, children, open, onToggle }: {
  to: string; label: string; icon: LucideIcon; active: boolean; badge?: number; badgeTone?: 'bad' | 'warn'; collapsed: boolean;
  children?: Child[]; open?: boolean; onToggle?: () => void;
}) {
  return (
    <div>
      <div className="relative">
        <Link to={to} aria-current={active ? 'page' : undefined} title={collapsed ? label : undefined}
          className={cx('flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] transition-colors',
            collapsed && 'justify-center px-0',
            active ? 'bg-panel font-medium text-ink shadow-[0_1px_2px_rgb(0_0_0/0.06),0_0_0_1px_var(--c-line)]' : 'text-muted hover:bg-hover hover:text-ink')}>
          <Icon size={17} strokeWidth={1.8} className={cx('shrink-0', active ? 'text-ink' : 'text-faint')} />
          {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
          {!collapsed && children && <span className="w-4" />}
          {!collapsed && !!badge && <span className={cx('tabular grid h-[18px] min-w-[18px] place-items-center rounded-md px-1 text-[11px] font-semibold text-white', badgeTone === 'warn' ? 'bg-warn' : 'bg-bad')}>{badge}</span>}
          {collapsed && !!badge && <span className={cx('absolute right-1.5 top-1.5 h-2 w-2 rounded-full', badgeTone === 'warn' ? 'bg-warn' : 'bg-bad')} />}
        </Link>
        {!collapsed && children && (
          <button aria-label={open ? `Collapse ${label}` : `Expand ${label}`} aria-expanded={open} onClick={onToggle}
            className={cx('absolute top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md text-faint hover:bg-hover hover:text-ink', badge ? 'right-8' : 'right-1.5')}>
            <ChevronDown size={14} className={cx('transition-transform', !open && '-rotate-90')} />
          </button>
        )}
      </div>
      {!collapsed && children && open && (
        <div className="relative ml-[18px] mt-0.5 grid gap-0.5 border-l border-line-strong/70 pl-2.5">
          {children.map((c) => (
            <Link key={c.to} to={c.to} aria-current={c.active ? 'page' : undefined}
              className={cx('flex h-8 items-center gap-2 rounded-lg px-2 text-[13px] transition-colors', c.active ? 'bg-panel font-medium text-ink shadow-[0_0_0_1px_var(--c-line)]' : 'text-muted hover:bg-hover hover:text-ink')}>
              <c.icon size={15} strokeWidth={1.8} className="shrink-0 text-faint" />
              <span className="min-w-0 flex-1 truncate">{c.label}</span>
              {c.count !== undefined && <span className="tabular text-[12px] text-faint">{c.count}</span>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function Section({ title, collapsed, children, id }: { title: string; collapsed: boolean; children: React.ReactNode; id: string }) {
  const [open, setOpen] = React.useState(() => localStorage.getItem(`chakra-nav-${id}`) !== 'closed');
  const toggle = () => { setOpen(!open); localStorage.setItem(`chakra-nav-${id}`, open ? 'closed' : 'open'); };
  return (
    <div className="mb-3">
      {collapsed ? <div className="mx-auto my-2 h-px w-6 bg-line" /> : (
        <button onClick={toggle} aria-expanded={open} className="flex h-7 items-center gap-1 px-2.5 text-[12.5px] text-faint hover:text-muted">
          {title}<ChevronDown size={13} className={cx('transition-transform', !open && '-rotate-90')} />
        </button>
      )}
      {(open || collapsed) && <nav className="grid gap-0.5" aria-label={title}>{children}</nav>}
    </div>
  );
}

function Sidebar({ collapsed, setCollapsed }: { collapsed: boolean; setCollapsed: (v: boolean) => void }) {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const ws = useWorkspace();
  const prefs = usePrefs();
  const money = useMoneyVisible();
  const me = useRecord('members', useMeId());
  const meId = useMeId();
  const projects = useLive('projects');
  const tasks = useLive('tasks');
  const [openProjects, setOpenProjects] = React.useState(() => localStorage.getItem('chakra-nav-projects') !== 'closed');
  const [openTasks, setOpenTasks] = React.useState(() => localStorage.getItem('chakra-nav-tasks') === 'open');
  const flip = (key: string, v: boolean, set: (v: boolean) => void) => { set(!v); localStorage.setItem(`chakra-nav-${key}`, v ? 'closed' : 'open'); };

  const t = today();
  const overdue = tasks.filter((x) => x.status !== 'Done' && x.dueOn && x.dueOn < t && (!meId || x.assigneeId === meId || !x.assigneeId)).length;
  const shelved = shelvedProjects(projects.filter(isOpenProject), prefs).filter((x) => x.state === 'over').length;
  const L = prefs.labels;

  const stageParam = params.get('stage');
  const statusParam = params.get('status');
  const onProjects = pathname === '/work';
  const onTasks = pathname === '/work/tasks';
  const stageChildren: Child[] = STAGES.filter((s) => s !== 'Archived' && (!prefs.hiddenStages.includes(s) || projects.some((p) => p.stage === s)))
    .map((s) => ({ to: `/work?stage=${encodeURIComponent(s)}`, label: stageLabel(prefs, s), icon: STAGE_ICONS[s], count: projects.filter((p) => p.stage === s).length, active: onProjects && stageParam === s }));
  const statusChildren: Child[] = TASK_STATUSES.map((s) => ({ to: `/work/tasks?status=${encodeURIComponent(s)}`, label: statusLabel(prefs, s), icon: STATUS_ICONS[s], count: tasks.filter((x) => x.status === s).length, active: onTasks && statusParam === s }));
  const name = me?.name || ws.ownerName || 'You';
  const host = (() => { try { return ws.website ? new URL(ws.website.startsWith('http') ? ws.website : `https://${ws.website}`).host.replace(/^www\./, '') : ''; } catch { return ''; } })();

  return (
    <aside className={cx('no-print hidden shrink-0 flex-col border-r border-line bg-sidebar transition-[width] duration-200 md:flex', collapsed ? 'w-[68px]' : 'w-[248px]')}>
      <div className={cx('flex items-center gap-2.5 px-3 pb-3 pt-4', collapsed && 'flex-col px-2')}>
        <Link to="/" className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-panel shadow-[0_1px_2px_rgb(0_0_0/0.06),0_0_0_1px_var(--c-line)]"><BrandMark size={24} /></span>
          {!collapsed && <span className="min-w-0"><span className="block truncate text-[14px] font-semibold leading-tight">{ws.name}</span><span className="block truncate text-[12px] text-faint">{prefs.tagline || host || prefs.appName}</span></span>}
        </Link>
        <button aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed(!collapsed)} className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-line bg-panel text-faint hover:text-ink">
          {collapsed ? <ChevronsRight size={14} /> : <ChevronsLeft size={14} />}
        </button>
      </div>

      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2.5 pb-2">
        <Section id="overview" title="Overview" collapsed={collapsed}>
          <NavItem to="/" label="Today" icon={Home} active={pathname === '/'} badge={overdue} collapsed={collapsed} />
          <NavItem to="/work" label={L.projects} icon={FolderKanban} active={(onProjects && !stageParam) || pathname.startsWith('/work/p/')} collapsed={collapsed}
            open={openProjects} onToggle={() => flip('projects', openProjects, setOpenProjects)} children={stageChildren} />
          <NavItem to="/work/tasks" label={L.tasks} icon={CheckSquare} active={onTasks && !statusParam} collapsed={collapsed}
            open={openTasks || (onTasks && !!statusParam)} onToggle={() => flip('tasks', openTasks, setOpenTasks)} children={statusChildren} />
          <NavItem to="/calendar" label="Calendar" icon={CalendarDays} active={pathname === '/calendar'} collapsed={collapsed} />
          <NavItem to="/clients" label={L.clients} icon={Users} active={pathname.startsWith('/clients')} collapsed={collapsed} />
        </Section>
        {money && (
          <Section id="money" title="Money" collapsed={collapsed}>
            <NavItem to="/money" label="Overview" icon={Wallet} active={pathname === '/money'} collapsed={collapsed} />
            <NavItem to="/money/invoices" label="Invoices" icon={FileText} active={pathname.startsWith('/money/invoices')} collapsed={collapsed} />
            <NavItem to="/money/expenses" label="Income & expenses" icon={ArrowLeftRight} active={pathname.startsWith('/money/expenses')} collapsed={collapsed} />
            {prefs.modules.subscriptions && <NavItem to="/money/subscriptions" label="Subscriptions" icon={RefreshCw} active={pathname.startsWith('/money/subscriptions')} collapsed={collapsed} />}
            <NavItem to="/money/reports" label="Reports" icon={BarChart3} active={pathname.startsWith('/money/reports')} collapsed={collapsed} />
          </Section>
        )}
        <Section id="metrics" title="Metrics" collapsed={collapsed}>
          <NavItem to="/shelf" label="Shelf time" icon={Hourglass} active={pathname === '/shelf'} badge={shelved} badgeTone="warn" collapsed={collapsed} />
        </Section>
      </div>

      <div className="grid gap-0.5 px-2.5 pb-2 pt-2">
        <NavItem to="/settings" label="Settings" icon={Settings} active={pathname.startsWith('/settings') && pathname !== '/settings/team' && pathname !== '/settings/profile'} collapsed={collapsed} />
        <NavItem to="/settings/team" label="Invite team" icon={UserPlus} active={pathname === '/settings/team'} collapsed={collapsed} />
        <div className={cx('flex items-center justify-between px-2.5 pt-1', collapsed && 'flex-col gap-1 px-0')}><SyncBadge compact={collapsed} /><ThemeToggle /></div>
      </div>
      <Link to="/settings/profile" className={cx('m-2.5 mt-1 flex items-center gap-2.5 rounded-xl border border-line bg-panel p-2 shadow-card hover:border-line-strong', collapsed && 'justify-center p-1.5')}>
        <Avatar name={name} src={me?.avatar} size={30} />
        {!collapsed && <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium leading-tight">{name}</span><span className="block truncate text-[11.5px] text-faint">{me?.email || ws.email || 'Your profile'}</span></span>}
        {!collapsed && <ChevronsUpDown size={14} className="shrink-0 text-faint" />}
      </Link>
    </aside>
  );
}

/* ---------- Top bar ---------- */

function useCrumbs(): { label: string; to?: string }[] {
  const { pathname } = useLocation();
  const [params] = useSearchParams();
  const prefs = usePrefs();
  const parts = pathname.split('/').filter(Boolean);
  const project = useRecord('projects', parts[0] === 'work' && parts[1] === 'p' ? parts[2] : null);
  const client = useRecord('clients', parts[0] === 'clients' ? parts[1] : null);
  const invoice = useRecord('invoices', parts[0] === 'money' && parts[1] === 'invoices' ? parts[2] : null);
  const L = prefs.labels;
  if (!parts.length) return [{ label: 'Today' }];
  if (parts[0] === 'work') {
    if (parts[1] === 'tasks') { const s = params.get('status') as TaskStatus | null; return s ? [{ label: L.tasks, to: '/work/tasks' }, { label: statusLabel(prefs, s) }] : [{ label: L.tasks }]; }
    if (parts[1] === 'p') return [{ label: L.projects, to: '/work' }, { label: project?.name ?? L.project }];
    const s = params.get('stage') as Stage | null;
    return s ? [{ label: L.projects, to: '/work' }, { label: stageLabel(prefs, s) }] : [{ label: L.projects }];
  }
  if (parts[0] === 'clients') return parts[1] ? [{ label: L.clients, to: '/clients' }, { label: client?.name ?? L.client }] : [{ label: L.clients }];
  if (parts[0] === 'money') {
    const sub: Record<string, string> = { invoices: 'Invoices', expenses: 'Income & expenses', subscriptions: 'Subscriptions', reports: 'Reports' };
    if (!parts[1]) return [{ label: 'Money' }];
    if (parts[1] === 'invoices' && parts[2]) return [{ label: 'Money', to: '/money' }, { label: 'Invoices', to: '/money/invoices' }, { label: invoice?.number ?? 'Invoice' }];
    return [{ label: 'Money', to: '/money' }, { label: sub[parts[1]] ?? parts[1] }];
  }
  if (parts[0] === 'settings') return [{ label: 'Settings', to: parts[1] ? '/settings' : undefined }, ...(parts[1] ? [{ label: parts[1][0].toUpperCase() + parts[1].slice(1) }] : [])];
  if (parts[0] === 'shelf') return [{ label: 'Metrics' }, { label: 'Shelf time' }];
  if (parts[0] === 'calendar') return [{ label: 'Calendar' }];
  return [];
}

function TopBar() {
  const crumbs = useCrumbs();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const prefs = usePrefs();
  return (
    <header className="no-print hidden h-14 shrink-0 items-center gap-3 border-b border-line px-6 md:flex">
      <button aria-label="Back" onClick={() => (pathname === '/' ? undefined : nav(-1))} disabled={pathname === '/'} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-hover hover:text-ink disabled:opacity-40"><ArrowLeft size={17} /></button>
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13.5px]">
        {crumbs.map((c, i) => (
          <React.Fragment key={i}>
            {i > 0 && <ChevronDown size={14} className="-rotate-90 text-faint" />}
            <span className="flex min-w-0 items-center gap-1.5">
              <Folder size={15} className="shrink-0 fill-line-strong/60 text-faint" />
              {c.to ? <Link to={c.to} className="truncate text-muted hover:text-ink">{c.label}</Link> : <span className="truncate font-medium text-ink">{c.label}</span>}
            </span>
          </React.Fragment>
        ))}
      </nav>
      <button onClick={() => useUI.setState({ palette: true })} className="ml-auto flex h-9 w-full max-w-[260px] items-center gap-2 rounded-lg bg-subtle px-3 text-[13px] text-faint ring-1 ring-inset ring-line transition-colors hover:ring-line-strong">
        <Search size={15} />Search<kbd className="ml-auto rounded border border-line bg-panel px-1.5 font-sans text-[10.5px]">⌘K</kbd>
      </button>
      <Button variant="ghost" size="sm" onClick={() => nav('/settings/customize')}><Settings size={15} />Customize</Button>
      <Button variant="primary" size="sm" onClick={() => openQuickAdd()}><Plus size={15} />Create {prefs.labels.task.toLowerCase()}</Button>
    </header>
  );
}

/* ---------- Shell ---------- */

export function Shell() {
  useShortcuts();
  const ws = useWorkspace();
  const prefs = usePrefs();
  const me = useRecord('members', useMeId());
  const loc = useLocation();
  const mainRef = React.useRef<HTMLElement>(null);
  const money = useMoneyVisible();
  const [collapsed, setCollapsedState] = React.useState(() => localStorage.getItem('chakra-sidebar') === 'collapsed');
  const setCollapsed = (v: boolean) => { setCollapsedState(v); localStorage.setItem('chakra-sidebar', v ? 'collapsed' : 'open'); };
  React.useEffect(() => { mainRef.current?.focus({ preventScroll: true }); mainRef.current?.scrollTo(0, 0); window.scrollTo(0, 0); }, [loc.pathname]);
  const name = me?.name || ws.ownerName || ws.name;
  const tabs: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
    { to: '/', label: 'Today', icon: Home, end: true },
    { to: '/work', label: prefs.labels.projects, icon: FolderKanban },
    { to: '/clients', label: prefs.labels.clients, icon: Users },
    money ? { to: '/money', label: 'Money', icon: Wallet } : { to: '/work/tasks', label: prefs.labels.tasks, icon: CheckSquare },
  ];

  return (
    <div className="min-h-dvh md:h-dvh md:p-3">
      <div className="md:flex md:h-full md:overflow-hidden md:rounded-[18px] md:border md:border-line md:bg-panel md:shadow-frame">
        <Sidebar collapsed={collapsed} setCollapsed={setCollapsed} />

        <div className="flex min-w-0 flex-1 flex-col bg-panel">
          <TopBar />
          {/* Phone top bar */}
          <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-panel/90 px-3 backdrop-blur md:hidden">
            <BrandMark size={26} />
            <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">{ws.name}</span>
            <SyncBadge compact />
            <button aria-label="Search" onClick={() => useUI.setState({ palette: true })} className="grid h-10 w-10 place-items-center rounded-lg text-muted hover:bg-hover"><Search size={19} /></button>
            <NavLink to="/settings/profile" aria-label="Your profile"><Avatar name={name} src={me?.avatar} size={30} /></NavLink>
          </header>
          <main ref={mainRef} tabIndex={-1} className="scroll-thin w-full min-w-0 flex-1 px-4 pb-28 pt-5 outline-none md:overflow-y-auto md:px-8 md:pb-12 md:pt-7">
            <div className="mx-auto max-w-[1240px]"><Outlet /></div>
          </main>
        </div>
      </div>

      {/* Phone tab bar */}
      <nav aria-label="Main" className="no-print pb-safe fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-panel/90 backdrop-blur-xl md:hidden">
        {tabs.slice(0, 2).map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className={({ isActive }) => cx('flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium', isActive ? 'text-ink' : 'text-faint')}><Icon size={21} strokeWidth={1.8} />{label}</NavLink>
        ))}
        <div className="grid place-items-center">
          <button aria-label={`New ${prefs.labels.task.toLowerCase()}`} onClick={() => openQuickAdd()} className="btn-glow grid h-12 w-12 place-items-center rounded-full active:scale-95"><Plus size={24} /></button>
        </div>
        {tabs.slice(2).map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} className={({ isActive }) => cx('flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium', isActive ? 'text-ink' : 'text-faint')}><Icon size={21} strokeWidth={1.8} />{label}</NavLink>
        ))}
      </nav>

      <TaskPanel />
      <QuickAdd />
      <CommandPalette />
      <NewProjectDialog />
      <NewClientDialog />
    </div>
  );
}
