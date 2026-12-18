import * as React from 'react';
import { Blocks, Hourglass, ListChecks, Palette, RotateCcw, Type } from 'lucide-react';
import type { Priority, Stage, TaskStatus, WorkspacePrefs } from '@/data/types';
import { OPEN_STAGES, PRIORITIES, STAGES, TASK_STATUSES } from '@/data/types';
import { usePrefs, useWorkspace } from '@/data/hooks';
import { updateWorkspace } from '@/data/store';
import { ACCENTS, DEFAULT_PREFS, MONO, OPTIONAL_STAGES, isHex } from '@/lib/prefs';
import { Button, Checkbox, Field, InlineInput, Panel, Segmented, cx, toast, useConfirm } from '@/components/ui';
import { STAGE_ICONS, STATUS_ICONS } from '@/components/icons';
import { PriorityFlag, STAGE_COLORS } from '@/components/widgets';

const PRESETS: { name: string; labels: WorkspacePrefs['labels'] }[] = [
  { name: 'Studio', labels: DEFAULT_PREFS.labels },
  { name: 'Agency', labels: { project: 'Job', projects: 'Jobs', client: 'Account', clients: 'Accounts', task: 'Task', tasks: 'Tasks' } },
  { name: 'Freelance', labels: { project: 'Gig', projects: 'Gigs', client: 'Client', clients: 'Clients', task: 'To-do', tasks: 'To-dos' } },
  { name: 'Production', labels: { project: 'Production', projects: 'Productions', client: 'Client', clients: 'Clients', task: 'Shot', tasks: 'Shots' } },
];

const MODULES: { key: keyof WorkspacePrefs['modules']; label: string; text: string }[] = [
  { key: 'money', label: 'Money', text: 'Invoices, income and expenses, reports.' },
  { key: 'subscriptions', label: 'Subscriptions', text: 'Track software and service renewals (needs Money).' },
  { key: 'portal', label: 'Client portal', text: 'Private progress links for clients.' },
  { key: 'templates', label: 'Project templates', text: 'Start projects with dated milestones and tasks.' },
  { key: 'milestones', label: 'Milestones', text: 'Client-facing checkpoints on projects.' },
];

export function Customize() {
  const ws = useWorkspace();
  const prefs = usePrefs();
  const confirm = useConfirm();
  const set = (patch: Partial<WorkspacePrefs>) => updateWorkspace({ prefs: { ...ws.prefs, ...patch } });
  const setMap = <K extends 'stageLabels' | 'statusLabels' | 'priorityLabels' | 'shelfLimits'>(key: K, k: string, v: WorkspacePrefs[K][keyof WorkspacePrefs[K]]) =>
    set({ [key]: { ...prefs[key], [k]: v } } as Partial<WorkspacePrefs>);
  const [hex, setHex] = React.useState(prefs.accent);
  React.useEffect(() => setHex(prefs.accent), [prefs.accent]);

  return (
    <div className="grid max-w-4xl gap-4">
      <Panel icon={<Palette />} title="Brand and appearance" sub="How the app looks for everyone in this studio">
        <div className="grid gap-5 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="App name" hint="Shown in the browser tab and notifications. Your studio name and logo are on the Studio tab.">
              <InlineInput value={prefs.appName} onCommit={(v) => set({ appName: v.trim() || DEFAULT_PREFS.appName })} />
            </Field>
            <Field label="Sidebar subtitle" hint="Under your studio name, e.g. your domain. Empty uses your website.">
              <InlineInput value={prefs.tagline} onCommit={(v) => set({ tagline: v.trim() })} placeholder="e.g. northlight.studio" />
            </Field>
          </div>
          <div>
            <div className="mb-2 text-[12.5px] font-medium text-muted">Brand colour</div>
            <div className="flex flex-wrap items-center gap-2">
              {ACCENTS.map((c) => (
                <button key={c} aria-label={c === MONO ? 'Use monochrome' : `Use ${c}`} title={c === MONO ? 'Monochrome' : c} aria-pressed={prefs.accent === c} onClick={() => set({ accent: c })}
                  className={cx('h-8 w-8 rounded-full ring-offset-2 ring-offset-panel transition-transform hover:scale-110', prefs.accent === c ? 'ring-2 ring-ink' : 'ring-1 ring-line')} style={{ background: c === MONO ? 'var(--c-ink)' : c }} />
              ))}
              <label className="ml-2 flex items-center gap-2 rounded-lg border border-line bg-panel px-2 py-1 shadow-card">
                <input type="color" aria-label="Custom colour" value={isHex(hex) ? hex : '#181818'} onChange={(e) => { setHex(e.target.value); set({ accent: e.target.value }); }} className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0" />
                <input aria-label="Hex colour" placeholder="#hex" value={hex === MONO ? '' : hex} onChange={(e) => setHex(e.target.value)} onBlur={() => (isHex(hex) ? set({ accent: hex.toLowerCase() }) : setHex(prefs.accent))} className="w-20 bg-transparent text-[13px] tabular outline-none" />
              </label>
            </div>
          </div>
          <div className="flex flex-wrap gap-x-8 gap-y-4">
            <div><div className="mb-2 text-[12.5px] font-medium text-muted">Theme</div><Segmented value={ws.theme} onChange={(theme) => updateWorkspace({ theme })} options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System' }]} /></div>
            <div><div className="mb-2 text-[12.5px] font-medium text-muted">Corners</div><Segmented value={prefs.radius} onChange={(radius) => set({ radius })} options={[{ value: 'sharp', label: 'Sharp' }, { value: 'soft', label: 'Soft' }, { value: 'round', label: 'Round' }]} /></div>
            <div><div className="mb-2 text-[12.5px] font-medium text-muted">Density</div><Segmented value={prefs.density} onChange={(density) => set({ density })} options={[{ value: 'comfortable', label: 'Comfortable' }, { value: 'compact', label: 'Compact' }]} /></div>
            <div><div className="mb-2 text-[12.5px] font-medium text-muted">Week starts</div><Segmented value={String(ws.weekStartsOn) as '0' | '1'} onChange={(v) => updateWorkspace({ weekStartsOn: Number(v) as 0 | 1 })} options={[{ value: '1', label: 'Monday' }, { value: '0', label: 'Sunday' }]} /></div>
          </div>
        </div>
      </Panel>

      <Panel icon={<Type />} title="Words" sub="What your studio calls things. Used in the sidebar, page titles and buttons.">
        <div className="grid gap-4 p-4">
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <span className="text-muted">Presets:</span>
            {PRESETS.map((p) => (
              <Button key={p.name} size="sm" variant={JSON.stringify(p.labels) === JSON.stringify(prefs.labels) ? 'primary' : 'secondary'} onClick={() => set({ labels: p.labels })}>{p.name}</Button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {(['project', 'client', 'task'] as const).map((k) => (
              <div key={k} className="grid grid-cols-2 gap-2">
                <Field label={`${DEFAULT_PREFS.labels[k]} (one)`}><InlineInput value={prefs.labels[k]} onCommit={(v) => set({ labels: { ...prefs.labels, [k]: v.trim() || DEFAULT_PREFS.labels[k] } })} /></Field>
                <Field label="(many)"><InlineInput value={prefs.labels[`${k}s` as const]} onCommit={(v) => set({ labels: { ...prefs.labels, [`${k}s`]: v.trim() || DEFAULT_PREFS.labels[`${k}s` as const] } })} /></Field>
              </div>
            ))}
          </div>
        </div>
      </Panel>

      <Panel icon={<Hourglass />} title="Stages and shelf time" sub="Rename stages, switch off the ones you don't use, and set how long a project may sit in each before it's flagged.">
        <div className="divide-y divide-line">
          <div className="hidden grid-cols-[180px_minmax(0,1fr)_150px_90px] gap-3 px-4 py-2 text-[12px] font-medium text-muted sm:grid"><span>Stage</span><span>Your name for it</span><span>Shelf limit</span><span>Shown</span></div>
          {STAGES.map((s: Stage) => {
            const Icon = STAGE_ICONS[s];
            const open = OPEN_STAGES.includes(s);
            const optional = OPTIONAL_STAGES.includes(s);
            return (
              <div key={s} className="grid items-center gap-3 px-4 py-2.5 sm:grid-cols-[180px_minmax(0,1fr)_150px_90px]">
                <span className="flex items-center gap-2 text-[13px] font-medium"><span className="grid h-6 w-6 place-items-center rounded-md" style={{ background: `color-mix(in srgb, ${STAGE_COLORS[s]} 30%, transparent)` }}><Icon size={14} /></span>{s}</span>
                <InlineInput aria-label={`Name for ${s}`} value={prefs.stageLabels[s] ?? ''} placeholder={s} onCommit={(v) => setMap('stageLabels', s, v.trim())} />
                {open ? (
                  <span className="flex items-center gap-2 text-[13px] text-muted">
                    <InlineInput aria-label={`Shelf limit for ${s} in days`} inputMode="numeric" className="!w-20" value={String(prefs.shelfLimits[s] ?? 0)} onCommit={(v) => setMap('shelfLimits', s, Math.max(0, Math.min(365, Math.round(Number(v) || 0))))} />days
                  </span>
                ) : <span className="text-[12.5px] text-faint">No limit (closed)</span>}
                {optional ? <Checkbox checked={!prefs.hiddenStages.includes(s)} label={`Show ${s}`} onChange={(v) => set({ hiddenStages: v ? prefs.hiddenStages.filter((x) => x !== s) : [...prefs.hiddenStages, s] })} /> : <span className="text-[12.5px] text-faint">Always</span>}
              </div>
            );
          })}
          <p className="px-4 py-3 text-[12px] text-faint">0 days = no limit. Projects turn amber at 75% of the limit and red once past it. A hidden stage still shows while a project is in it.</p>
        </div>
      </Panel>

      <Panel icon={<ListChecks />} title="Task statuses, priorities and IDs">
        <div className="grid gap-5 p-4 md:grid-cols-2">
          <div className="grid gap-2">
            <div className="text-[12.5px] font-medium text-muted">Status names</div>
            {TASK_STATUSES.map((s: TaskStatus) => { const Icon = STATUS_ICONS[s]; return (
              <div key={s} className="flex items-center gap-2"><Icon size={15} className="shrink-0 text-faint" /><span className="w-20 shrink-0 text-[13px]">{s}</span><InlineInput aria-label={`Name for ${s} status`} value={prefs.statusLabels[s] ?? ''} placeholder={s} onCommit={(v) => setMap('statusLabels', s, v.trim())} /></div>
            ); })}
          </div>
          <div className="grid content-start gap-2">
            <div className="text-[12.5px] font-medium text-muted">Priority names</div>
            {[...PRIORITIES].reverse().map((p: Priority) => (
              <div key={p} className="flex items-center gap-2"><span className="w-28 shrink-0"><PriorityFlag priority={p} /></span><InlineInput aria-label={`Name for ${p} priority`} value={prefs.priorityLabels[p] ?? ''} placeholder={p} onCommit={(v) => setMap('priorityLabels', p, v.trim())} /></div>
            ))}
            <Field label="Task ID prefix" hint={`Tasks are numbered ${prefs.taskKey || 'TSK'}-1, ${prefs.taskKey || 'TSK'}-2…`} className="mt-2">
              <InlineInput value={prefs.taskKey} maxLength={6} onCommit={(v) => set({ taskKey: v.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || DEFAULT_PREFS.taskKey })} />
            </Field>
          </div>
        </div>
      </Panel>

      <Panel icon={<Blocks />} title="Modules" sub="Turn off what your studio doesn't need. Nothing is deleted; switching back brings it all back.">
        <div className="grid gap-1 p-2 sm:grid-cols-2">
          {MODULES.map((m) => (
            <label key={m.key} className="flex cursor-pointer items-start gap-3 rounded-xl p-3 hover:bg-subtle">
              <Checkbox checked={prefs.modules[m.key]} label={m.label} onChange={(v) => set({ modules: { ...prefs.modules, [m.key]: v } })} className="mt-0.5" />
              <span className="min-w-0"><span className="block text-[13.5px] font-medium">{m.label}</span><span className="block text-[12.5px] text-muted">{m.text}</span></span>
            </label>
          ))}
        </div>
      </Panel>

      <div className="flex justify-end">
        <Button variant="ghost" onClick={() => confirm.ask('Reset customization?', 'Brand colour, words, stage names, shelf limits and modules go back to the defaults. Your data is not touched.', 'Reset', () => { updateWorkspace({ prefs: {} }); toast('Customization reset', { undo: false }); })}><RotateCcw size={14} />Reset to defaults</Button>
      </div>
      {confirm.node}
    </div>
  );
}
