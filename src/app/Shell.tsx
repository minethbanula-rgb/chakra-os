import * as React from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Home, FolderKanban, Users, Wallet, Settings, Search, Plus, Cloud, CloudOff, Loader2, Moon, Sun, CheckSquare,
  ChevronDown, ChevronsLeft, ChevronsRight, ArrowLeft, Folder, CalendarDays, Hourglass, Receipt, type LucideIcon,
} from 'lucide-react';
import type { Stage, TaskStatus } from '@/data/types';
import { useStore, updateWorkspace } from '@/data/store';
import { useWorkspace, useUI, openQuickAdd, useRecord, useMeId, useMoneyVisible, usePrefs, useLive } from '@/data/hooks';
import { Avatar, Button, cx } from '@/components/ui';
import { BrandMark } from '@/components/Brand';
import { TaskPanel } from '@/features/tasks';
import { QuickAdd, CommandPalette, NewProjectDialog, NewClientDialog } from '@/features/global';
import { inkOn, isHex, stageLabel, statusLabel } from '@/lib/prefs';
import { today } from '@/lib/dates';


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
            active ? 'bg-accent-soft font-semibold text-ink' : 'text-muted hover:bg-hover hover:text-ink')}>
          <Icon size={17} strokeWidth={1.8} className={cx('shrink-0', active ? 'text-accent' : 'text-muted')} />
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

function Sidebar({ collapsed, setCollapsed }: { collapsed: boolean; setCollapsed: (v: boolean) => void }) {
  const { pathname } = useLocation();
  const ws = useWorkspace();
  const prefs = usePrefs();
  const money = useMoneyVisible();
  const meId = useMeId();
  const me = useRecord('members', meId);
  const tasks = useLive('tasks');
  const t = today();
  const overdue = tasks.filter((x) => x.status !== 'Done' && x.dueOn && x.dueOn < t && (!meId || x.assigneeId === meId || !x.assigneeId)).length;
  const L = prefs.labels;
  const name = me?.name || ws.ownerName || 'You';

  return (
    <aside className={cx('no-print hidden shrink-0 flex-col border-r border-line bg-sidebar transition-[width] duration-200 md:flex', collapsed ? 'w-[68px]' : 'w-[232px]')}>
      <div className={cx('flex items-center gap-2.5 px-3 pb-4 pt-4', collapsed && 'flex-col px-2')}>
        <Link to="/" className="flex min-w-0 flex-1 items-center gap-2.5">
          <BrandMark size={30} />
          {!collapsed && <span className="truncate text-[14.5px] font-semibold">{ws.name}</span>}
        </Link>
        <button aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed(!collapsed)} className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-faint hover:bg-hover hover:text-ink">
          {collapsed ? <ChevronsRight size={15} /> : <ChevronsLeft size={15} />}
        </button>
      </div>

      <nav aria-label="Sidebar" className="grid gap-1 px-2.5">
        {!collapsed && <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-faint">Workspace</p>}
        <NavItem to="/" label="Today" icon={Home} active={pathname === '/'} badge={overdue} collapsed={collapsed} />
        <NavItem to="/work" label={L.projects} icon={FolderKanban} active={pathname === '/work' || pathname.startsWith('/work/p/')} collapsed={collapsed} />
        <NavItem to="/work/tasks" label={L.tasks} icon={CheckSquare} active={pathname === '/work/tasks'} collapsed={collapsed} />
        <NavItem to="/calendar" label="Calendar" icon={CalendarDays} active={pathname === '/calendar'} collapsed={collapsed} />
        <NavItem to="/shelf" label="Project health" icon={Hourglass} active={pathname === '/shelf'} collapsed={collapsed} />
        {!collapsed && <p className="mt-4 px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-faint">Business</p>}
        <NavItem to="/clients" label={L.clients} icon={Users} active={pathname.startsWith('/clients')} collapsed={collapsed} />
        {money && <><NavItem to="/money" label="Money" icon={Wallet} active={pathname.startsWith('/money') && !pathname.startsWith('/money/invoices')} collapsed={collapsed} /><NavItem to="/money/invoices" label="Invoices" icon={Receipt} active={pathname.startsWith('/money/invoices')} collapsed={collapsed} /></>}
      </nav>

      <div className="mt-auto grid gap-0.5 px-2.5 pb-2">
        <NavItem to="/settings" label="Settings" icon={Settings} active={pathname.startsWith('/settings') && pathname !== '/settings/profile'} collapsed={collapsed} />
        <div className={cx('flex items-center justify-between px-2.5 pt-1', collapsed && 'flex-col gap-1 px-0')}><SyncBadge compact={collapsed} /><ThemeToggle /></div>
      </div>
      <Link to="/settings/profile" className={cx('m-2.5 mt-1 flex items-center gap-2.5 rounded-xl p-2 hover:bg-hover', collapsed && 'justify-center p-1.5')}>
        <Avatar name={name} src={me?.avatar} size={30} />
        {!collapsed && <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-medium leading-tight">{name}</span><span className="block truncate text-[11.5px] text-faint">{me?.email || ws.email || 'Your profile'}</span></span>}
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
  if (parts[0] === 'shelf') return [{ label: 'Project health' }];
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
        <Search size={15} />Search<kbd className="ml-auto whitespace-nowrap rounded border border-line bg-panel px-1.5 font-sans text-[10.5px]">Ctrl/⌘ K</kbd>
      </button>
      <Button variant="primary" size="sm" onClick={() => openQuickAdd()}><Plus size={15} />Quick add {prefs.labels.task.toLowerCase()}</Button>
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
          <main ref={mainRef} tabIndex={-1} className="scroll-thin bg-bg/50 w-full min-w-0 flex-1 px-4 pb-28 pt-5 outline-none md:overflow-y-auto md:px-8 md:pb-12 md:pt-7">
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
