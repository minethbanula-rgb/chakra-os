import * as React from 'react';
import { Copy, FileText, Plus, Star, Trash2, X } from 'lucide-react';
import type { InvoiceTemplate } from '@/data/types';
import { useLive, useTables, useWorkspace } from '@/data/hooks';
import { updateWorkspace } from '@/data/store';
import { PRESETS, allTemplates, newTemplateId, resolveTemplate, sampleInvoice } from '@/lib/invoiceTemplates';
import { isHex } from '@/lib/prefs';
import { readImageFile } from '@/components/SiteIcon';
import { Badge, Button, Checkbox, Field, IconButton, Input, Panel, Segmented, Select, Textarea, cx, toast, useConfirm } from '@/components/ui';
import { InvoicePreviewFrame } from '@/features/money/InvoicePreview';

const SWATCHES = ['#181818', '#1f2933', '#4b5563', '#2563eb', '#0f766e', '#b45309', '#9f1239'];
const FONTS = [{ value: 'helvetica', label: 'Sans (Helvetica)' }, { value: 'times', label: 'Serif (Times)' }, { value: 'courier', label: 'Mono (Courier)' }];

/** Settings → Invoices: pick or build a template and watch the A4 page change as you type. */
export function InvoiceTemplates() {
  const ws = useWorkspace();
  const tables = useTables();
  const confirm = useConfirm();
  const [selected, setSelected] = React.useState<string>(() => resolveTemplate(ws).id);
  const [source, setSource] = React.useState<string>('sample');
  const list = allTemplates(ws);
  const current = resolveTemplate(ws, selected);
  const isPreset = PRESETS.some((p) => p.id === current.id);
  const defaultId = resolveTemplate(ws).id;
  const invoices = useLive('invoices').sort((a, b) => b.issuedOn.localeCompare(a.issuedOn)).slice(0, 12);

  const preview = React.useMemo(() => {
    if (source === 'sample' || source === 'long') return sampleInvoice(ws, source === 'long' ? 40 : 4);
    const inv = invoices.find((i) => i.id === source);
    return inv ? { inv, tables } : sampleInvoice(ws);
  }, [source, ws, tables, invoices]);

  const save = (next: InvoiceTemplate[], extra: { defaultInvoiceTemplate?: string } = {}) => updateWorkspace({ invoiceTemplates: next, ...extra });
  /** Edit the selected template. The three originals are never changed; the first edit saves a copy. */
  const edit = (patch: Partial<InvoiceTemplate>) => {
    if (isPreset) {
      const copy: InvoiceTemplate = { ...current, ...patch, id: newTemplateId(), name: `${current.name} (custom)` };
      save([...(ws.invoiceTemplates ?? []), copy]);
      setSelected(copy.id);
      toast(`Saved as "${copy.name}". The original ${current.name} is unchanged.`);
    } else save((ws.invoiceTemplates ?? []).map((t) => (t.id === current.id ? { ...current, ...patch } : t)));
  };
  const duplicate = () => {
    const copy: InvoiceTemplate = { ...current, id: newTemplateId(), name: `${current.name} copy` };
    save([...(ws.invoiceTemplates ?? []), copy]);
    setSelected(copy.id);
  };
  const remove = () => confirm.ask(`Delete "${current.name}"?`, 'Invoices already sent keep their PDFs. New exports use the studio default.', 'Delete template', () => {
    save((ws.invoiceTemplates ?? []).filter((t) => t.id !== current.id), defaultId === current.id ? { defaultInvoiceTemplate: 'minimal' } : {});
    setSelected('minimal');
  });
  const image = async (key: 'signature' | 'stamp', f: File | undefined) => {
    if (!f) return;
    try { edit({ [key]: await readImageFile(f, 150_000) } as Partial<InvoiceTemplate>); } catch (e) { toast((e as Error).message, { tone: 'danger' }); }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,460px)_1fr]">
      <div className="grid content-start gap-4">
        <Panel icon={<FileText />} title="Templates" sub="Start from one of three, or make your own. The original three never change; editing one saves a copy."
          action={<Button size="sm" onClick={duplicate}><Copy size={14} />Duplicate</Button>}>
          <div className="grid gap-2 p-3">
            {list.map((t) => (
              <button key={t.id} onClick={() => setSelected(t.id)} aria-pressed={current.id === t.id}
                className={cx('flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-sm transition-colors', current.id === t.id ? 'border-ink bg-subtle' : 'border-line hover:bg-subtle')}>
                <span className="font-medium">{t.name}</span>
                <span className="flex items-center gap-2 text-xs text-faint">
                  {PRESETS.some((p) => p.id === t.id) && 'Built-in'}
                  {t.id === defaultId && <Badge tone="good">Default</Badge>}
                </span>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 border-t border-line p-3">
            <Button size="sm" disabled={current.id === defaultId} onClick={() => { updateWorkspace({ defaultInvoiceTemplate: current.id }); toast(`${current.name} is now the default`); }}><Star size={14} />Make default</Button>
            {!isPreset && <Button size="sm" variant="danger" onClick={remove}><Trash2 size={14} />Delete</Button>}
          </div>
        </Panel>

        <Panel title="Look">
          <div className="grid gap-4 p-4">
            {!isPreset && <Field label="Template name"><Input value={current.name} onChange={(e) => edit({ name: e.target.value })} /></Field>}
            <Field label="Document title" hint="Shown at the top, e.g. Invoice or Tax invoice."><Input value={current.title} maxLength={30} onChange={(e) => edit({ title: e.target.value })} /></Field>
            <Field label="Typeface"><Select value={current.font} onChange={(e) => edit({ font: e.target.value as InvoiceTemplate['font'] })} options={FONTS} /></Field>
            <Field label="Accent colour">
              <div className="flex flex-wrap items-center gap-2">
                <button aria-label="Ink" title="Ink" aria-pressed={!current.accent} onClick={() => edit({ accent: null })} className={cx('h-8 w-8 rounded-full bg-[#111113] ring-offset-2 ring-offset-panel', !current.accent ? 'ring-2 ring-ink' : 'ring-1 ring-line')} />
                {SWATCHES.map((c) => <button key={c} aria-label={`Use ${c}`} aria-pressed={current.accent === c} onClick={() => edit({ accent: c })} className={cx('h-8 w-8 rounded-full ring-offset-2 ring-offset-panel', current.accent === c ? 'ring-2 ring-ink' : 'ring-1 ring-line')} style={{ background: c }} />)}
                <Input aria-label="Hex colour" className="w-28" placeholder="#hex" defaultValue={current.accent && !SWATCHES.includes(current.accent) ? current.accent : ''} key={current.id + (current.accent ?? '')}
                  onBlur={(e) => { if (isHex(e.target.value)) edit({ accent: e.target.value }); }} />
              </div>
            </Field>
            <Field label="Header layout"><Segmented value={current.header} onChange={(v) => edit({ header: v })} options={[{ value: 'split', label: 'Studio left, title right' }, { value: 'left', label: 'Stacked left' }, { value: 'centered', label: 'Centred' }]} /></Field>
            <Field label="Table heading"><Segmented value={current.tableStyle} onChange={(v) => edit({ tableStyle: v })} options={[{ value: 'fill', label: 'Light band' }, { value: 'underline', label: 'Underline' }, { value: 'solid', label: 'Accent band' }]} /></Field>
            <Checkbox label="Accent bar across the top of each page" checked={current.topBar} onChange={(v) => edit({ topBar: v })} />
          </div>
        </Panel>

        <Panel title="Columns and details">
          <div className="grid gap-3 p-4">
            <p className="text-[12px] text-faint">Description and amount are always shown.</p>
            <Checkbox label="Quantity column" checked={current.showQty} onChange={(v) => edit({ showQty: v })} />
            <Checkbox label="Rate column" checked={current.showRate} onChange={(v) => edit({ showRate: v })} />
            <Checkbox label="Project name" checked={current.showProject} onChange={(v) => edit({ showProject: v })} />
            <Checkbox label="Invoice notes" checked={current.showNotes} onChange={(v) => edit({ showNotes: v })} />
            <div className="mt-1 grid gap-3">
              <div className="text-[13px] font-medium">Extra fields on the invoice</div>
              {current.customFields.map((f, i) => (
                <div key={i} className="flex gap-2">
                  <Input aria-label="Field name" placeholder="e.g. PO number" value={f.label} onChange={(e) => edit({ customFields: current.customFields.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
                  <Input aria-label="Field value" placeholder="Value" value={f.value} onChange={(e) => edit({ customFields: current.customFields.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)) })} />
                  <IconButton label="Remove field" onClick={() => edit({ customFields: current.customFields.filter((_, j) => j !== i) })}><X size={16} /></IconButton>
                </div>
              ))}
              {current.customFields.length < 6 && <div><Button size="sm" onClick={() => edit({ customFields: [...current.customFields, { label: '', value: '' }] })}><Plus size={14} />Add field</Button></div>}
            </div>
          </div>
        </Panel>

        <Panel title="Business details" sub="Printed under your studio name. Name, address, email, website and logo come from Settings → Studio.">
          <div className="grid gap-4 p-4 sm:grid-cols-2">
            <Field label="Phone"><Input value={current.phone} onChange={(e) => edit({ phone: e.target.value })} /></Field>
            <Field label="Business registration no."><Input value={current.registration} onChange={(e) => edit({ registration: e.target.value })} /></Field>
            <Field label="Tax ID" className="sm:col-span-2"><Input value={current.taxId} onChange={(e) => edit({ taxId: e.target.value })} /></Field>
          </div>
        </Panel>

        <Panel title="Payment and terms">
          <div className="grid gap-4 p-4">
            <Field label="Payment instructions"><Textarea rows={3} value={current.paymentInstructions} placeholder="e.g. Please pay within 14 days by bank transfer." onChange={(e) => edit({ paymentInstructions: e.target.value })} /></Field>
            <Field label="Bank details"><Textarea rows={4} value={current.bankDetails} placeholder={'Bank, account name, account number, branch'} onChange={(e) => edit({ bankDetails: e.target.value })} /></Field>
            <Field label="Terms and conditions"><Textarea rows={4} value={current.terms} onChange={(e) => edit({ terms: e.target.value })} /></Field>
          </div>
        </Panel>

        <Panel title="Signature and stamp">
          <div className="grid gap-4 p-4">
            <Checkbox label="Signature line" checked={current.showSignatureLine} onChange={(v) => edit({ showSignatureLine: v })} />
            <Field label="Name under the signature"><Input value={current.signatureName} placeholder="e.g. Mineth Banula, Director" onChange={(e) => edit({ signatureName: e.target.value })} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              {(['signature', 'stamp'] as const).map((k) => (
                <Field key={k} label={k === 'signature' ? 'Signature image' : 'Stamp image'} hint="PNG or JPG under 150 KB, on a white or transparent background.">
                  <div className="flex items-center gap-2">
                    {current[k] && <img src={current[k]!} alt="" className="h-10 max-w-24 rounded border border-line bg-white object-contain" />}
                    <input type="file" accept="image/png,image/jpeg" className="min-w-0 text-xs" onChange={(e) => { void image(k, e.target.files?.[0]); e.target.value = ''; }} />
                    {current[k] && <IconButton label={`Remove ${k}`} onClick={() => edit({ [k]: null } as Partial<InvoiceTemplate>)}><X size={16} /></IconButton>}
                  </div>
                </Field>
              ))}
            </div>
          </div>
        </Panel>

        <Panel title="Footer">
          <div className="grid gap-4 p-4">
            <Field label="Layout"><Segmented value={current.footer} onChange={(v) => edit({ footer: v })} options={[{ value: 'split', label: 'Left and right' }, { value: 'centered', label: 'Centred' }, { value: 'none', label: 'None' }]} /></Field>
            <Field label="Footer text" hint="Leave empty for your studio name and the invoice number."><Input value={current.footerText} onChange={(e) => edit({ footerText: e.target.value })} /></Field>
            <Checkbox label="Page numbers" checked={current.showPageNumbers} onChange={(v) => edit({ showPageNumbers: v })} />
          </div>
        </Panel>
      </div>

      <div className="lg:sticky lg:top-4 lg:self-start">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="text-[13px] font-medium">A4 preview</div>
          <Select className="h-9 w-56" aria-label="Preview with" value={source} onChange={(e) => setSource(e.target.value)}
            options={[{ value: 'sample', label: 'Sample invoice' }, { value: 'long', label: 'Sample, long (multi-page)' }, ...invoices.map((i) => ({ value: i.id, label: `${i.number} (yours)` }))]} />
        </div>
        <InvoicePreviewFrame inv={preview.inv} tables={preview.tables} ws={ws} template={current} className="h-[calc(100vh-9rem)] min-h-[600px]" />
        <p className="mt-2 text-[12px] text-faint">This is the exact PDF you download and, later, email. Sample data is fictional.</p>
      </div>
    </div>
  );
}
