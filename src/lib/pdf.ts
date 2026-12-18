/* PDF export (invoices, reports) built with jsPDF: real vector text, A4, downloads as a .pdf file. */
import { jsPDF } from 'jspdf';
import type { Invoice, InvoiceTemplate, Tables, Workspace } from '@/data/types';
import { resolveTemplate } from './invoiceTemplates';
import { displayStatus, itemsOf, paymentsOf, totalsFor, invoiceMath, live, byCategory, totalsIn } from './domain';
import { formatDate, inRange, today, type Range } from './dates';

const M = 18; // margin, mm
const W = 210;
const INK: [number, number, number] = [17, 17, 19];
const MUTED: [number, number, number] = [110, 110, 118];
const LINE: [number, number, number] = [228, 228, 231];
const FILL: [number, number, number] = [244, 244, 245];

/** "USD 1,250.00" — currency codes always render in the built-in PDF fonts (₹, ₨ etc. may not). */
export function pdfMoney(minor: number, currency: string) {
  const n = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(minor) / 100);
  return `${minor < 0 ? '-' : ''}${currency} ${n}`;
}

/** jsPDF draws PNG/JPEG; SVG/WebP logos are rasterised first. Returns null if the image can't be read. */
export async function logoForPdf(src: string | null): Promise<{ data: string; w: number; h: number } | null> {
  if (!src) return null;
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    await img.decode();
    const w = img.naturalWidth || 256;
    const h = img.naturalHeight || 256;
    const scale = Math.min(1, 600 / Math.max(w, h)) * 2;
    const c = document.createElement('canvas');
    c.width = Math.round(w * scale);
    c.height = Math.round(h * scale);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return { data: c.toDataURL('image/png'), w, h };
  } catch {
    return null;
  }
}

type Font = 'helvetica' | 'times' | 'courier';
let FONT: Font = 'helvetica';
const rgb = (hex: string | null): [number, number, number] => {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex ?? '').trim());
  if (!m) return INK;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
/** True when white text reads better than black on this colour. */
const darkEnough = (c: [number, number, number]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2] < 140;

function text(doc: jsPDF, s: string, x: number, y: number, o: { size?: number; bold?: boolean; color?: [number, number, number]; align?: 'left' | 'right' | 'center' } = {}) {
  doc.setFont(FONT, o.bold ? 'bold' : 'normal');
  doc.setFontSize(o.size ?? 10);
  doc.setTextColor(...(o.color ?? INK));
  doc.text(s, x, y, { align: o.align ?? 'left' });
}

function rule(doc: jsPDF, y: number, x1 = M, x2 = W - M) {
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.25);
  doc.line(x1, y, x2, y);
}

function footer(doc: jsPDF, label: string) {
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    text(doc, label, M, 289, { size: 8, color: MUTED });
    text(doc, `Page ${p} of ${pages}`, W - M, 289, { size: 8, color: MUTED, align: 'right' });
  }
}

interface Col { label: string; width: number; align?: 'left' | 'right' }
/** Simple table with wrapping first column and page breaks. Returns the y after the table. */
function table(doc: jsPDF, y: number, cols: Col[], rows: string[][], opts: { bottom?: number; style?: 'fill' | 'underline' | 'solid'; accent?: [number, number, number] } = {}) {
  const bottom = opts.bottom ?? 272;
  const style = opts.style ?? 'fill';
  const accent = opts.accent ?? INK;
  const header = () => {
    const onSolid = style === 'solid';
    if (style === 'fill') { doc.setFillColor(...FILL); doc.rect(M, y - 5, W - 2 * M, 8, 'F'); }
    if (onSolid) { doc.setFillColor(...accent); doc.rect(M, y - 5, W - 2 * M, 8, 'F'); }
    if (style === 'underline') { doc.setDrawColor(...accent); doc.setLineWidth(0.5); doc.line(M, y + 3, W - M, y + 3); }
    const color: [number, number, number] = onSolid ? (darkEnough(accent) ? [255, 255, 255] : [17, 17, 19]) : style === 'underline' ? INK : MUTED;
    let x = M + 3;
    for (const c of cols) {
      text(doc, c.label.toUpperCase(), c.align === 'right' ? x + c.width - 6 : x, y, { size: 7.5, bold: true, color, align: c.align });
      x += c.width;
    }
    y += 8;
  };
  header();
  for (const r of rows) {
    doc.setFont(FONT, 'normal');
    doc.setFontSize(9.5);
    const lines = doc.splitTextToSize(r[0] || '-', cols[0].width - 6) as string[];
    const block = (Math.max(1, lines.length) - 1) * 4.6; // extra height of wrapped lines
    if (y + block + 4 > bottom) { doc.addPage(); y = M + 6; header(); }
    let x = M + 3;
    cols.forEach((c, i) => {
      if (i === 0) { lines.forEach((ln, k) => text(doc, ln, x, y + k * 4.6, { size: 9.5 })); }
      else text(doc, r[i] ?? '', c.align === 'right' ? x + c.width - 6 : x, y, { size: 9.5, align: c.align });
      x += c.width;
    });
    rule(doc, y + block + 3);       // hairline under the row's last text line
    y += block + 9;                 // next baseline sits clear below the line
  }
  return y - 2;
}

/* ---------- Invoice ---------- */

export interface InvoicePdfOptions {
  template?: InvoiceTemplate;
  /** Per-export switches that sit on top of the template. */
  show?: { notes?: boolean; bank?: boolean; terms?: boolean };
}

export async function invoicePdf(inv: Invoice, t: Tables, ws: Workspace, opts: InvoicePdfOptions = {}): Promise<jsPDF> {
  // A sent invoice keeps the studio details and template it went out with, unless a template is chosen on purpose.
  if (inv.snapshot) ws = { ...ws, ...inv.snapshot.studio };
  const tpl = opts.template ?? (inv.snapshot ? resolveTemplate({ ...ws, invoiceTemplates: [inv.snapshot.template], defaultInvoiceTemplate: inv.snapshot.template.id }) : resolveTemplate(ws));
  FONT = tpl.font;
  const accent = tpl.accent ? rgb(tpl.accent) : INK;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setProperties({ title: `${inv.number} — ${ws.name}`, author: ws.name, creator: 'StudioOS' });
  const items = itemsOf(t, inv.id);
  const payments = paymentsOf(t, inv.id);
  const m = invoiceMath(inv, items, payments);
  const client = inv.clientId ? t.clients[inv.clientId] : null;
  const contacts = client ? live(t.contacts).filter((c) => c.clientId === client.id) : [];
  const contact = contacts.find((c) => c.isPrimary) ?? contacts[0];
  const project = inv.projectId ? t.projects[inv.projectId] : null;
  const money = (n: number) => pdfMoney(n, inv.currency);
  const status = displayStatus(inv);
  const showNotes = (opts.show?.notes ?? true) && tpl.showNotes;
  const showBank = opts.show?.bank ?? true;
  const showTerms = opts.show?.terms ?? true;
  const BOTTOM = 276;
  let y = 0;
  const ensure = (h: number) => { if (y + h > BOTTOM) { doc.addPage(); y = M + 6; } };
  const wrapped = (s: string, width: number, size = 9.5) => { doc.setFont(FONT, 'normal'); doc.setFontSize(size); return doc.splitTextToSize(s, width) as string[]; };
  const block = (label: string, body: string, x = M, width = W - 2 * M) => {
    const lines = body.split('\n').flatMap((l) => wrapped(l || ' ', width));
    ensure(8 + lines.length * 4.4);
    text(doc, label.toUpperCase(), x, y, { size: 7.5, bold: true, color: MUTED });
    let yy = y + 5;
    for (const ln of lines) { text(doc, ln, x, yy, { size: 9.5 }); yy += 4.4; }
    y = yy + 3;
  };

  // ----- Header -----
  const studioLines = [ws.address, ws.email, tpl.phone, ws.website, tpl.registration && `Reg. no. ${tpl.registration}`, tpl.taxId && `Tax ID ${tpl.taxId}`].filter(Boolean) as string[];
  const meta: [string, string][] = [
    ['Number', inv.number], ['Issued', formatDate(inv.issuedOn, { year: true })], ['Due', formatDate(inv.dueOn, { year: true })],
    ...(project && tpl.showProject ? [['Project', project.name] as [string, string]] : []),
    ...tpl.customFields.filter((f) => f.label.trim() && f.value.trim()).map((f) => [f.label, f.value] as [string, string]),
  ];
  const logo = await logoForPdf(ws.logo);
  const statusColor: [number, number, number] = status === 'Paid' ? [31, 138, 91] : status === 'Overdue' ? [194, 65, 45] : MUTED;
  const title = tpl.title.trim() || 'Invoice';
  y = M + 2;

  if (tpl.header === 'split') {
    let ly = y;
    if (logo) { const r = logo.w / logo.h, w = Math.min(44, r * 14); doc.addImage(logo.data, 'PNG', M, ly - 2, w, w / r); ly += 18; }
    text(doc, ws.name, M, ly, { size: 13, bold: true }); ly += 5.5;
    for (const line of studioLines) { text(doc, line, M, ly, { size: 9, color: MUTED }); ly += 4.5; }
    text(doc, title, W - M, M + 8, { size: 24, bold: true, align: 'right', color: accent });
    let my = M + 17;
    for (const [k, v] of meta) { text(doc, k, W - M - 52, my, { size: 9, color: MUTED }); text(doc, v, W - M, my, { size: 9, align: 'right' }); my += 5; }
    if (status !== 'Draft') { text(doc, status.toUpperCase(), W - M, my + 1.5, { size: 8, bold: true, align: 'right', color: statusColor }); my += 5; }
    y = Math.max(ly, my) + 4;
  } else {
    const centered = tpl.header === 'centered';
    const x = centered ? W / 2 : M;
    const align = centered ? 'center' : 'left';
    if (logo) { const r = logo.w / logo.h, w = Math.min(44, r * 14), h = w / r; doc.addImage(logo.data, 'PNG', centered ? x - w / 2 : x, y - 2, w, h); y += h + 4; }
    text(doc, ws.name, x, y + 2, { size: 13, bold: true, align }); y += 7.5;
    for (const line of studioLines) { text(doc, line, x, y, { size: 9, color: MUTED, align }); y += 4.5; }
    y += 3;
    text(doc, title, x, y + 6, { size: 24, bold: true, align, color: accent }); y += 11;
    // Details in two neat columns under the title
    const colW = 58;
    meta.forEach(([k, v], i) => {
      const cx = centered ? W / 2 - colW + (i % 2) * colW : M + (i % 2) * colW;
      if (i % 2 === 0 && i > 0) y += 5;
      text(doc, k, cx, y, { size: 9, color: MUTED }); text(doc, v, cx + 22, y, { size: 9 });
    });
    y += 5;
    if (status !== 'Draft') { text(doc, status.toUpperCase(), x, y + 1, { size: 8, bold: true, align, color: statusColor }); y += 5; }
  }

  y += 4;
  doc.setDrawColor(...(tpl.tableStyle === 'underline' ? accent : LINE)); doc.setLineWidth(0.25); doc.line(M, y, W - M, y);
  y += 8;
  text(doc, 'BILL TO', M, y, { size: 7.5, bold: true, color: MUTED });
  y += 5.5;
  text(doc, client?.name ?? '—', M, y, { size: 11, bold: true });
  y += 5;
  for (const line of [contact?.name, contact?.email, client?.location].filter(Boolean) as string[]) { text(doc, line, M, y, { size: 9, color: MUTED }); y += 4.5; }
  y += 8;

  // ----- Line items -----
  const amountW = 29, qtyW = tpl.showQty ? 18 : 0, rateW = tpl.showRate ? 29 : 0;
  const cols: Col[] = [{ label: 'Description', width: W - 2 * M - amountW - qtyW - rateW }];
  if (tpl.showQty) cols.push({ label: 'Qty', width: qtyW, align: 'right' });
  if (tpl.showRate) cols.push({ label: 'Rate', width: rateW, align: 'right' });
  cols.push({ label: 'Amount', width: amountW, align: 'right' });
  const rows = items.map((it) => [it.description, ...(tpl.showQty ? [String(it.qty)] : []), ...(tpl.showRate ? [money(it.rateMinor)] : []), money(Math.round(it.qty * it.rateMinor))]);
  y = table(doc, y, cols, rows, { bottom: 250, style: tpl.tableStyle, accent });

  // ----- Totals -----
  ensure(50);
  y += 4;
  const tx = W - M - 72;
  const row = (label: string, value: string, bold = false, color?: [number, number, number]) => {
    text(doc, label, tx, y, { size: bold ? 10.5 : 9.5, bold, color: bold ? INK : MUTED });
    text(doc, value, W - M, y, { size: bold ? 10.5 : 9.5, bold, align: 'right', color });
    y += bold ? 7 : 5.5;
  };
  row('Subtotal', money(m.subtotal));
  if (inv.taxRate) row(`Tax (${inv.taxRate}%)`, money(m.tax));
  rule(doc, y - 3, tx, W - M);
  y += 1.5;
  row('Total', money(m.total), true, tpl.base === 'minimal' ? undefined : accent);
  if (inv.advancePct > 0) row(`Advance requested (${inv.advancePct}%)`, money(m.advance));
  if (m.paid > 0) {
    row('Paid', `-${money(m.paid)}`);
    row('Balance due', money(m.balance), true, m.balance > 0 && status === 'Overdue' ? [194, 65, 45] : undefined);
  }

  // ----- Notes, payment details, terms -----
  y += 6;
  if (showNotes && inv.notes) block('Notes', inv.notes);
  const pay = [showBank && tpl.paymentInstructions, showBank && tpl.bankDetails].filter(Boolean) as string[];
  if (pay.length === 2) {
    // side by side when both exist
    const half = (W - 2 * M - 8) / 2;
    const l = wrapped(pay[0], half).length, r = wrapped(pay[1], half).length;
    ensure(10 + Math.max(l, r) * 4.4);
    const top = y;
    block('Payment instructions', pay[0], M, half);
    const afterLeft = y;
    y = top;
    block('Bank details', pay[1], M + half + 8, half);
    y = Math.max(afterLeft, y);
  } else if (pay.length === 1) block(tpl.bankDetails && showBank && !tpl.paymentInstructions ? 'Bank details' : 'Payment instructions', pay[0]);
  if (showTerms && tpl.terms) block('Terms and conditions', tpl.terms);

  // ----- Signature and stamp -----
  if (tpl.showSignatureLine || tpl.signature || tpl.stamp || tpl.signatureName) {
    ensure(28);
    y += 2;
    const sx = M, sw = 64;
    if (tpl.signature) { const si = await logoForPdf(tpl.signature); if (si) { const r = si.w / si.h, h = Math.min(16, 40 / r), w = h * r; doc.addImage(si.data, 'PNG', sx, y - 1, w, h); } }
    y += 14;
    if (tpl.showSignatureLine || tpl.signature) { doc.setDrawColor(...MUTED); doc.setLineWidth(0.25); doc.line(sx, y, sx + sw, y); }
    if (tpl.signatureName) text(doc, tpl.signatureName, sx, y + 4.5, { size: 9, color: MUTED });
    if (tpl.stamp) { const st = await logoForPdf(tpl.stamp); if (st) { const r = st.w / st.h, h = Math.min(26, 36 / r), w = h * r; doc.addImage(st.data, 'PNG', sx + sw + 14, y - h + 4, w, h); } }
    y += 8;
  }

  // ----- Footer on every page -----
  const pages = doc.getNumberOfPages();
  const label = tpl.footerText.trim() || `${ws.name} · ${inv.number}`;
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    if (tpl.topBar) { doc.setFillColor(...accent); doc.rect(0, 0, W, 3, 'F'); }
    if (tpl.footer !== 'none') text(doc, label, tpl.footer === 'centered' ? W / 2 : M, 289, { size: 8, color: MUTED, align: tpl.footer === 'centered' ? 'center' : 'left' });
    if (tpl.showPageNumbers) text(doc, `Page ${p} of ${pages}`, W - M, tpl.footer === 'centered' ? 293 : 289, { size: 8, color: MUTED, align: 'right' });
  }
  return doc;
}

export async function downloadInvoicePdf(inv: Invoice, t: Tables, ws: Workspace, opts: InvoicePdfOptions = {}) {
  const doc = await invoicePdf(inv, t, ws, opts);
  doc.save(`${inv.number}${inv.clientId && t.clients[inv.clientId] ? ` - ${t.clients[inv.clientId].name}` : ''}.pdf`.replace(/[\\/:*?"<>|]/g, '-'));
}

/** The same PDF as a blob URL for the on-screen preview, so what you see is what you export. */
export async function invoicePdfUrl(inv: Invoice, t: Tables, ws: Workspace, opts: InvoicePdfOptions = {}): Promise<string> {
  const doc = await invoicePdf(inv, t, ws, opts);
  return URL.createObjectURL(doc.output('blob'));
}

/* ---------- Report ---------- */

export async function reportPdf(t: Tables, ws: Workspace, r: Range): Promise<jsPDF> {
  FONT = 'helvetica';
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  doc.setProperties({ title: `Report ${r.start} – ${r.end} — ${ws.name}`, author: ws.name, creator: 'Chakra Studio OS' });
  const txs = live(t.transactions);
  const money = (n: number) => pdfMoney(n, ws.currency);
  let y = M + 2;
  const logo = await logoForPdf(ws.logo);
  if (logo) {
    const ratio = logo.w / logo.h;
    const w = Math.min(40, ratio * 12);
    doc.addImage(logo.data, 'PNG', M, y - 2, w, w / ratio);
    y += 16;
  }
  text(doc, 'Financial report', M, y + 4, { size: 20, bold: true });
  text(doc, `${ws.name} · ${formatDate(r.start, { year: true })} – ${formatDate(r.end, { year: true })}`, M, y + 11, { size: 10, color: MUTED });
  text(doc, `Generated ${formatDate(today(), { year: true })}`, W - M, y + 11, { size: 8.5, color: MUTED, align: 'right' });
  y += 22;

  const totals = totalsIn(txs, r);
  const boxW = (W - 2 * M - 8) / 3;
  ([['Income', totals.income], ['Expenses', totals.expense], ['Net', totals.net]] as [string, number][]).forEach(([k, v], i) => {
    const x = M + i * (boxW + 4);
    doc.setFillColor(...FILL);
    doc.roundedRect(x, y, boxW, 20, 2, 2, 'F');
    text(doc, k, x + 4, y + 7, { size: 8.5, color: MUTED });
    text(doc, money(v), x + 4, y + 15, { size: 12.5, bold: true, color: k === 'Net' && v < 0 ? [194, 65, 45] : INK });
  });
  y += 30;

  const section = (title: string) => { if (y > 250) { doc.addPage(); y = M + 6; } text(doc, title, M, y, { size: 11.5, bold: true }); y += 7; };

  const inR = txs.filter((x) => inRange(x.occurredOn, r) && x.occurredOn <= today());
  const byClient = new Map<string, number>();
  for (const x of inR) {
    if (x.type !== 'Income' || !x.invoiceId) continue;
    const inv = t.invoices[x.invoiceId];
    const name = inv?.clientId ? t.clients[inv.clientId]?.name ?? 'Unknown' : 'No client';
    byClient.set(name, (byClient.get(name) ?? 0) + x.amountMinor);
  }
  section('Income by client');
  y = byClient.size
    ? table(doc, y, [{ label: 'Client', width: 130 }, { label: 'Amount', width: 44, align: 'right' }], [...byClient.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, money(v)]))
    : (text(doc, 'No invoice payments in this period.', M, y, { size: 9.5, color: MUTED }), y + 8);
  y += 4;

  section('Expenses by category');
  const cats = byCategory(txs, r, 'Expense');
  y = cats.length
    ? table(doc, y, [{ label: 'Category', width: 130 }, { label: 'Amount', width: 44, align: 'right' }], cats.map((c) => [c.name, money(c.amount)]))
    : (text(doc, 'No expenses in this period.', M, y, { size: 9.5, color: MUTED }), y + 8);
  y += 4;

  const unpaid = live(t.invoices).filter((i) => i.status === 'Sent' || i.status === 'Partially paid');
  section('Unpaid invoices');
  y = unpaid.length
    ? table(doc, y, [{ label: 'Invoice · client', width: 96 }, { label: 'Due', width: 34 }, { label: 'Balance', width: 44, align: 'right' }],
      unpaid.map((i) => [`${i.number} · ${i.clientId ? t.clients[i.clientId]?.name ?? '' : ''}`, formatDate(i.dueOn, { year: true }), pdfMoney(totalsFor(t, i).balance, i.currency)]))
    : (text(doc, 'Everything is paid.', M, y, { size: 9.5, color: MUTED }), y + 8);
  y += 4;

  section('All entries');
  y = inR.length
    ? table(doc, y, [{ label: 'Description', width: 76 }, { label: 'Date', width: 26 }, { label: 'Category', width: 34 }, { label: 'Amount', width: 38, align: 'right' }],
      inR.sort((a, b) => a.occurredOn.localeCompare(b.occurredOn)).map((x) => [x.title || x.category, formatDate(x.occurredOn, { year: true }), x.category, `${x.type === 'Expense' ? '-' : ''}${money(x.amountMinor)}`]))
    : (text(doc, 'No entries in this period.', M, y, { size: 9.5, color: MUTED }), y + 8);

  footer(doc, `${ws.name} · Financial report`);
  return doc;
}

export async function downloadReportPdf(t: Tables, ws: Workspace, r: Range) {
  const doc = await reportPdf(t, ws, r);
  doc.save(`${ws.name.replace(/[\\/:*?"<>|]/g, '-')} report ${r.start} to ${r.end}.pdf`);
}

/** The finished invoice PDF as raw bytes, for attaching to an email. */
export async function invoicePdfBytes(inv: Invoice, t: Tables, ws: Workspace, opts: InvoicePdfOptions = {}): Promise<ArrayBuffer> {
  return (await invoicePdf(inv, t, ws, opts)).output('arraybuffer');
}
