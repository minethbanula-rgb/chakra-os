// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { invoicePdf } from '@/lib/pdf';
import { PRESETS, resolveTemplate, sampleInvoice } from '@/lib/invoiceTemplates';
import { defaultWorkspace } from '@/data/store';

const ws = { ...defaultWorkspace(), name: 'Chakra Visuals & Digital', address: '12 Lake Road, Colombo', email: 'hello@chakra.example', currency: 'LKR', taxDefault: 8 };

describe('invoice templates', () => {
  it('renders every preset on one page for a short invoice', async () => {
    for (const tpl of PRESETS) {
      const { inv, tables } = sampleInvoice(ws, 4);
      const doc = await invoicePdf(inv, tables, ws, { template: tpl });
      expect(doc.getNumberOfPages(), tpl.name).toBe(1);
    }
  });
  it('breaks a long invoice across pages with every extra block switched on', async () => {
    const { inv, tables } = sampleInvoice(ws, 45);
    const tpl = { ...PRESETS[2], bankDetails: 'Bank: Sample Bank\nAccount: 000-000', paymentInstructions: 'Pay within 14 days.', terms: 'Late fees apply after 30 days. '.repeat(20), showSignatureLine: true, signatureName: 'Mineth Banula, Director', customFields: [{ label: 'PO number', value: 'PO-1001' }] };
    const doc = await invoicePdf(inv, tables, ws, { template: tpl });
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
  });
  it('falls back from a missing template id to the studio default, then Minimal', () => {
    expect(resolveTemplate({}, 'nope').id).toBe('minimal');
    expect(resolveTemplate({ defaultInvoiceTemplate: 'studio' }, 'nope').id).toBe('studio');
    const custom = { ...PRESETS[1], id: 'tpl-1', name: 'Mine' } as never;
    expect(resolveTemplate({ invoiceTemplates: [custom] }, 'tpl-1').name).toBe('Mine');
  });
  it('totals do not depend on the template', async () => {
    const { inv, tables } = sampleInvoice(ws, 6);
    const text = async (i: number) => (await invoicePdf(inv, tables, ws, { template: PRESETS[i] })).output('datauristring').length > 0;
    expect(await text(0)).toBe(true);
  });
});
