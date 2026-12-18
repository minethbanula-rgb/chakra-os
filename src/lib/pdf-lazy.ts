// Loads the PDF builder (jsPDF) only when someone exports, keeping the main bundle small.
import type { Invoice, Tables, Workspace } from '@/data/types';
import type { Range } from './dates';

import type { InvoicePdfOptions } from './pdf';

export async function downloadInvoicePdf(inv: Invoice, t: Tables, ws: Workspace, opts?: InvoicePdfOptions) {
  return (await import('./pdf')).downloadInvoicePdf(inv, t, ws, opts);
}
export async function invoicePdfUrl(inv: Invoice, t: Tables, ws: Workspace, opts?: InvoicePdfOptions) {
  return (await import('./pdf')).invoicePdfUrl(inv, t, ws, opts);
}
export async function downloadReportPdf(t: Tables, ws: Workspace, r: Range) {
  return (await import('./pdf')).downloadReportPdf(t, ws, r);
}

export async function invoicePdfBytes(inv: Invoice, t: Tables, ws: Workspace, opts?: InvoicePdfOptions) {
  return (await import('./pdf')).invoicePdfBytes(inv, t, ws, opts);
}
