/* Invoice templates: three built-in presets, the studio's own copies, and fictional sample data for previews. */
import type { Invoice, InvoiceItem, InvoiceTemplate, Tables, Workspace } from '@/data/types';
import { emptyTables } from '@/data/store';
import { today } from './dates';

const common: Omit<InvoiceTemplate, 'id' | 'name' | 'base' | 'font' | 'accent' | 'header' | 'tableStyle' | 'topBar' | 'title'> = {
  showQty: true, showRate: true, showProject: true, showNotes: true,
  phone: '', registration: '', taxId: '', customFields: [],
  bankDetails: '', paymentInstructions: '', terms: '', signatureName: '', showSignatureLine: false, signature: null, stamp: null,
  footer: 'split', footerText: '', showPageNumbers: true,
};

/** The three originals. Editing one saves a copy; these stay as they are. */
export const PRESETS: InvoiceTemplate[] = [
  { ...common, id: 'minimal', name: 'Minimal', base: 'minimal', font: 'helvetica', accent: null, header: 'split', tableStyle: 'fill', topBar: false, title: 'Invoice' },
  { ...common, id: 'studio', name: 'Studio', base: 'studio', font: 'helvetica', accent: '#181818', header: 'left', tableStyle: 'underline', topBar: true, title: 'Invoice' },
  { ...common, id: 'corporate', name: 'Corporate', base: 'corporate', font: 'times', accent: '#1f2933', header: 'split', tableStyle: 'solid', topBar: false, title: 'TAX INVOICE', showSignatureLine: true, footer: 'centered' },
];

export const allTemplates = (ws: Pick<Workspace, 'invoiceTemplates'>): InvoiceTemplate[] => [...PRESETS, ...(ws.invoiceTemplates ?? [])];

/** The template for an id, falling back to the studio default, then Minimal. Missing fields are filled from the base preset. */
export function resolveTemplate(ws: Pick<Workspace, 'invoiceTemplates' | 'defaultInvoiceTemplate'>, id?: string | null): InvoiceTemplate {
  const list = allTemplates(ws);
  const t = list.find((x) => x.id === id) ?? list.find((x) => x.id === ws.defaultInvoiceTemplate) ?? PRESETS[0];
  const base = PRESETS.find((p) => p.id === t.base) ?? PRESETS[0];
  return { ...base, ...t };
}

export function newTemplateId() { return `tpl-${Math.random().toString(36).slice(2, 10)}`; }

/** Fictional invoice for previews. `lines` makes it long enough to test page breaks. */
export function sampleInvoice(ws: Pick<Workspace, 'currency' | 'invoicePrefix' | 'taxDefault'>, lines = 4): { inv: Invoice; tables: Tables } {
  const now = new Date().toISOString();
  const t = emptyTables();
  const base = { createdAt: now, updatedAt: now, deletedAt: null };
  t.clients['sample-client'] = { ...base, id: 'sample-client', name: 'Northwind Coffee Co.', status: 'Active', industry: 'Food and drink', website: '', location: '14 Harbour Street, Colombo', notes: '', flagged: false } as Tables['clients'][string];
  t.contacts['sample-contact'] = { ...base, id: 'sample-contact', clientId: 'sample-client', name: 'Amaya Perera', email: 'amaya@northwind.example', phone: '', isPrimary: true } as Tables['contacts'][string];
  const inv: Invoice = {
    ...base, id: 'sample-invoice', clientId: 'sample-client', projectId: null, number: `${ws.invoicePrefix}${today().slice(0, 4)}-001`,
    issuedOn: today(), dueOn: today(), status: 'Sent', currency: ws.currency, taxRate: ws.taxDefault || 0, advancePct: 0,
    notes: 'Thank you for your business. Final files are delivered once the balance is cleared.', sentAt: now,
  };
  const names = ['Brand identity: logo and guidelines', 'Packaging design, three variants', 'Website design, 5 pages', 'Photography day rate', 'Social media kit', 'Print production management'];
  for (let i = 0; i < lines; i++) {
    const it: InvoiceItem = { ...base, id: `sample-item-${i}`, invoiceId: inv.id, description: i < names.length ? names[i] : `Additional deliverable ${i + 1}: revisions and file preparation`, qty: i % 3 === 0 ? 1 : 2 + (i % 4), rateMinor: 12000 + i * 3500, position: i };
    t.invoiceItems[it.id] = it;
  }
  t.invoices[inv.id] = inv;
  return { inv, tables: t };
}
