import { Response } from 'express';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { sendSuccess } from '../utils/response';

export interface ExportColumn {
  key: string;
  label: string;
  /** 'money' renders ₹ with 2 dp; 'number' right-aligns. */
  type?: 'text' | 'money' | 'number' | 'date';
}

export interface ExportPayload {
  title: string;
  columns: ExportColumn[];
  rows: Record<string, any>[];
  totals?: Record<string, any>;
  format?: string;           // 'json' (default) | 'xlsx' | 'pdf'
  filters?: Record<string, any>;
  chart?: { label: string; value: number }[];
  filename?: string;
}

const BRAND = '#1D4ED8';
const money = (v: any) => (v === null || v === undefined || v === '' ? '' : `Rs ${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

function cellText(col: ExportColumn, v: any): string {
  if (v === null || v === undefined) return '';
  if (col.type === 'money') return money(v);
  if (col.type === 'date') return String(v).slice(0, 10);
  if (v instanceof Date) return v.toISOString().slice(0, 16).replace('T', ' ');
  return String(v);
}

function filtersLine(filters?: Record<string, any>): string {
  const parts = Object.entries(filters ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`);
  return parts.length ? parts.join('   ·   ') : 'All records';
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'report';

/** Sends a report as JSON (`{ columns, rows, totals, chart }`), an Excel workbook, or a PDF. */
export async function sendExport(res: Response, p: ExportPayload) {
  const format = (p.format ?? 'json').toLowerCase();
  const base = p.filename ?? `livconnect-${slug(p.title)}-${new Date().toISOString().slice(0, 10)}`;

  if (format === 'xlsx') {
    const wb = new ExcelJS.Workbook();
    wb.creator = 'LivConnect';
    const ws = wb.addWorksheet(p.title.slice(0, 31));
    ws.addRow([`LivConnect — ${p.title}`]).font = { bold: true, size: 14, color: { argb: 'FF1D4ED8' } };
    ws.addRow([filtersLine(p.filters)]).font = { italic: true, color: { argb: 'FF64748B' } };
    ws.addRow([]);
    const header = ws.addRow(p.columns.map(c => c.label));
    header.eachCell(cell => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
    });
    for (const r of p.rows) {
      ws.addRow(p.columns.map(c => (c.type === 'money' || c.type === 'number') && r[c.key] !== null && r[c.key] !== undefined ? Number(r[c.key]) : cellText(c, r[c.key])));
    }
    if (p.totals && Object.keys(p.totals).length) {
      const t = ws.addRow(p.columns.map((c, i) => (i === 0 ? 'Total' : p.totals![c.key] ?? '')));
      t.font = { bold: true };
    }
    p.columns.forEach((c, i) => {
      const col = ws.getColumn(i + 1);
      col.width = Math.min(40, Math.max(12, c.label.length + 4));
      if (c.type === 'money') col.numFmt = '"₹"#,##0.00';
    });
    ws.addRow([]);
    ws.addRow(['Powered by NXRA']).font = { italic: true, color: { argb: 'FF94A3B8' } };
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${base}.xlsx"`);
    await wb.xlsx.write(res);
    return res.end();
  }

  if (format === 'pdf') {
    const doc = new PDFDocument({ size: 'A4', layout: p.columns.length > 6 ? 'landscape' : 'portrait', margin: 36, bufferPages: true });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${base}.pdf"`);
    doc.pipe(res);
    writePdfTable(doc, p);
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const y = doc.page.height - 28;
      doc.fontSize(8).fillColor('#94A3B8')
        .text('Powered by NXRA', 36, y, { lineBreak: false })
        .text(`Page ${i + 1} of ${range.count}`, doc.page.width - 136, y, { width: 100, align: 'right', lineBreak: false });
    }
    doc.end();
    return;
  }

  return sendSuccess(res, { title: p.title, columns: p.columns, rows: p.rows, totals: p.totals ?? {}, chart: p.chart ?? [] });
}

function writePdfTable(doc: PDFKit.PDFDocument, p: ExportPayload) {
  const left = 36;
  const width = doc.page.width - 72;
  doc.fillColor(BRAND).fontSize(18).text('LivConnect', left, 36);
  doc.fillColor('#0F172A').fontSize(13).text(p.title);
  doc.fillColor('#64748B').fontSize(9).text(filtersLine(p.filters));
  doc.moveDown(0.8);

  const colW = width / p.columns.length;
  const rowH = 18;
  const bottom = () => doc.page.height - 48;

  const drawHeader = () => {
    const y = doc.y;
    doc.rect(left, y, width, rowH).fill(BRAND);
    doc.fillColor('#FFFFFF').fontSize(8.5);
    p.columns.forEach((c, i) => doc.text(c.label, left + i * colW + 4, y + 5, { width: colW - 8, ellipsis: true, lineBreak: false }));
    doc.y = y + rowH;
  };
  const drawRow = (values: string[], opts: { bold?: boolean; shade?: boolean }) => {
    if (doc.y + rowH > bottom()) { doc.addPage(); doc.y = 36; drawHeader(); }
    const y = doc.y;
    if (opts.shade) doc.rect(left, y, width, rowH).fill('#F1F5FD');
    doc.fillColor('#0F172A').fontSize(8.5).font(opts.bold ? 'Helvetica-Bold' : 'Helvetica');
    values.forEach((v, i) => {
      const align = p.columns[i]!.type === 'money' || p.columns[i]!.type === 'number' ? 'right' : 'left';
      doc.text(v, left + i * colW + 4, y + 5, { width: colW - 8, align, ellipsis: true, lineBreak: false });
    });
    doc.font('Helvetica');
    doc.y = y + rowH;
  };

  drawHeader();
  if (!p.rows.length) drawRow(['No records for the selected filters', ...p.columns.slice(1).map(() => '')], {});
  p.rows.forEach((r, idx) => drawRow(p.columns.map(c => cellText(c, r[c.key])), { shade: idx % 2 === 1 }));
  if (p.totals && Object.keys(p.totals).length) {
    drawRow(p.columns.map((c, i) => (i === 0 ? 'Total' : cellText(c, p.totals![c.key]))), { bold: true });
  }
}
