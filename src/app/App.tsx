import * as React from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useStore } from '@/data/store';
import { useMoneyVisible, usePrefs } from '@/data/hooks';
import { Toaster } from '@/components/ui';
import { Shell, useApplyTheme } from './Shell';
import { Today } from '@/features/today/Today';
import { Projects, AllTasks } from '@/features/work/Work';
import { ProjectPage } from '@/features/work/ProjectPage';
import { Onboarding } from '@/features/onboarding/Onboarding';
import { useOverdueNudge } from './nudge';

/* Screens other than Today and Projects load on first visit, so the app opens faster.
   The service worker precaches every chunk, so they still open offline. */
const lazyNamed = <M extends Record<string, unknown>, K extends keyof M>(load: () => Promise<M>, name: K) =>
  React.lazy(() => load().then((m) => ({ default: m[name] as React.ComponentType })));
const money = () => import('@/features/money/Money');
const clients = () => import('@/features/clients/Clients');
const shelf = () => import('@/features/shelf/Shelf');
const MoneyOverview = lazyNamed(money, 'MoneyOverview');
const Invoices = lazyNamed(money, 'Invoices');
const Expenses = lazyNamed(money, 'Expenses');
const Subscriptions = lazyNamed(money, 'Subscriptions');
const Reports = lazyNamed(money, 'Reports');
const InvoicePage = lazyNamed(() => import('@/features/money/InvoicePage'), 'InvoicePage');
const Clients = lazyNamed(clients, 'Clients');
const ClientPage = lazyNamed(clients, 'ClientPage');
const Settings = lazyNamed(() => import('@/features/settings/Settings'), 'Settings');
const Shelf = lazyNamed(shelf, 'Shelf');
const CalendarPage = lazyNamed(shelf, 'CalendarPage');
const Portal = lazyNamed(() => import('@/features/portal/Portal'), 'Portal');
function Money({ children }: { children: React.ReactNode }) {
  return useMoneyVisible() ? <>{children}</> : <Navigate to="/" replace />;
}
function Module({ on, children }: { on: keyof ReturnType<typeof usePrefs>['modules']; children: React.ReactNode }) {
  return usePrefs().modules[on] ? <>{children}</> : <Navigate to="/" replace />;
}

function Studio() {
  useApplyTheme();
  useOverdueNudge();
  const onboarded = useStore((s) => s.workspace.onboarded);
  if (!onboarded) return <Onboarding />;
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Today />} />
        <Route path="work" element={<Projects />} />
        <Route path="work/tasks" element={<AllTasks />} />
        <Route path="work/p/:id" element={<ProjectPage />} />
        <Route path="clients" element={<Clients />} />
        <Route path="clients/:id" element={<ClientPage />} />
        <Route path="money" element={<Money><MoneyOverview /></Money>} />
        <Route path="money/invoices" element={<Money><Invoices /></Money>} />
        <Route path="money/invoices/:id" element={<Money><InvoicePage /></Money>} />
        <Route path="money/expenses" element={<Money><Expenses /></Money>} />
        <Route path="money/subscriptions" element={<Money><Module on="subscriptions"><Subscriptions /></Module></Money>} />
        <Route path="money/reports" element={<Money><Reports /></Money>} />
        <Route path="shelf" element={<Shelf />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="settings" element={<Settings />} />
        <Route path="settings/:tab" element={<Settings />} />
        {/* v1 links */}
        <Route path="projects" element={<Navigate to="/work" replace />} />
        <Route path="tasks" element={<Navigate to="/work/tasks" replace />} />
        <Route path="finance" element={<Navigate to="/money" replace />} />
        <Route path="bills" element={<Navigate to="/money/invoices" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <HashRouter>
      <Routes>
        <Route path="/p/:token" element={<React.Suspense fallback={null}><Portal /></React.Suspense>} />
        <Route path="*" element={<Studio />} />
      </Routes>
      <Toaster />
    </HashRouter>
  );
}
