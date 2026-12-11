import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { formatDate } from './dates';
import { cardsOf, paymentLabel, SPENDING_TYPES } from './defaults';
import { formatMoney } from './money';
import type { Category, Currency, Snapshot, Transaction, PaymentCard } from './types';
import { isArtifact, useCapability, type DownloadsCap } from './runtime';

async function download(blob: Blob, filename: string) {
  if (isArtifact) {
    const dl = await useCapability<DownloadsCap>('downloads');
    if (!dl) throw new Error('Bu görünümde dosya indirilemiyor.');
    try { await dl.save({ filename, data: blob }); } catch (e) {
      if ((e as { code?: string }).code === 'declined') return;
      throw new Error((e as Error).message || 'İndirme yapılamadı.');
    }
    return;
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Kuruşu "1250,50" biçiminde ondalık metne çevirir (CSV için). */
const decimal = (k: number) => `${k < 0 ? '-' : ''}${Math.trunc(Math.abs(k) / 100)},${String(Math.abs(k) % 100).padStart(2, '0')}`;

function txRows(txs: Transaction[], categories: Category[], cards: PaymentCard[] = []) {
  const cat = (id: string | null) => categories.find((c) => c.id === id)?.name ?? '';
  return txs.map((t) => ({
    Tarih: formatDate(t.date),
    Tür: t.type === 'income' ? 'Gelir' : 'Gider',
    'İşlem adı': t.title,
    Kategori: cat(t.category_id),
    Tutar: t.amount,
    'Ödeme yöntemi': paymentLabel(t, cards),
    'Harcama türü': t.spending_type ? SPENDING_TYPES[t.spending_type].label : '',
    Açıklama: t.description ?? '',
    Not: t.note ?? '',
    Tekrarlayan: t.is_recurring || t.recurrence_source_id ? 'Evet' : 'Hayır',
  }));
}

export async function exportCSV(txs: Transaction[], categories: Category[], filename = 'islemler.csv', cards: PaymentCard[] = []) {
  const rows = txRows(txs, categories, cards);
  const headers = Object.keys(rows[0] ?? { Tarih: '' });
  const esc = (v: string) => (/[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = [headers.join(';'), ...rows.map((r) => headers.map((h) => {
    const v = (r as Record<string, string | number>)[h];
    return esc(typeof v === 'number' ? decimal(v) : String(v));
  }).join(';'))];
  // Excel'in Türkçe karakterleri doğru okuması için BOM
  await download(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), filename);
}

export async function exportXLSX(s: Snapshot, txs: Transaction[], filename = 'my-little-finance.xlsx') {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'My Little Finance';
  const header = (ws: import('exceljs').Worksheet) => {
    const row = ws.getRow(1);
    row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF800F35' } };
    row.alignment = { vertical: 'middle' };
    row.height = 22;
    ws.views = [{ state: 'frozen', ySplit: 1 }];
  };
  const moneyFmt = '#,##0.00 "₺"';

  const ws = wb.addWorksheet('İşlemler');
  const rows = txRows(txs, s.categories, cardsOf(s.settings));
  ws.columns = Object.keys(rows[0] ?? { Tarih: '' }).map((k) => ({ header: k, key: k, width: k === 'İşlem adı' || k === 'Açıklama' || k === 'Not' ? 32 : 16 }));
  rows.forEach((r) => ws.addRow({ ...r, Tutar: r.Tutar / 100 }));
  ws.getColumn('Tutar').numFmt = moneyFmt;
  header(ws);

  const goals = wb.addWorksheet('Birikim Hedefleri');
  goals.columns = [
    { header: 'Hedef', key: 'n', width: 30 }, { header: 'Hedef tutar', key: 't', width: 16 }, { header: 'Biriken', key: 's', width: 16 },
    { header: 'İlerleme', key: 'p', width: 12 }, { header: 'Hedef tarihi', key: 'd', width: 14 },
  ];
  for (const g of s.savings_goals) {
    const saved = s.savings_contributions.filter((c) => c.goal_id === g.id).reduce((a, c) => a + c.amount, 0);
    goals.addRow({ n: g.name, t: g.target_amount / 100, s: saved / 100, p: g.target_amount ? saved / g.target_amount : 0, d: g.target_date ? formatDate(g.target_date) : '' });
  }
  goals.getColumn('t').numFmt = moneyFmt; goals.getColumn('s').numFmt = moneyFmt; goals.getColumn('p').numFmt = '0%';
  header(goals);

  const subs = wb.addWorksheet('Abonelikler');
  subs.columns = [
    { header: 'Abonelik', key: 'n', width: 24 }, { header: 'Ücret', key: 'a', width: 14 }, { header: 'Sıklık', key: 'f', width: 12 },
    { header: 'Sonraki ödeme', key: 'd', width: 16 }, { header: 'Durum', key: 's', width: 10 },
  ];
  const freq = { weekly: 'Haftalık', monthly: 'Aylık', quarterly: '3 aylık', yearly: 'Yıllık' };
  for (const x of s.subscriptions) subs.addRow({ n: x.name, a: x.amount / 100, f: freq[x.frequency], d: formatDate(x.next_payment_date), s: x.active ? 'Aktif' : 'Pasif' });
  subs.getColumn('a').numFmt = moneyFmt;
  header(subs);

  const buf = await wb.xlsx.writeBuffer();
  await download(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename);
}

export async function exportJSON(s: Snapshot, filename: string) {
  const payload = { app: 'my-little-finance', version: 1, exported_at: new Date().toISOString(), data: s };
  await download(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), filename);
}

/**
 * React içeriğini A4 sayfalar halinde PDF'e dönüştürür.
 * İçerikteki her [data-pdf-page] öğesi ayrı bir sayfa olarak yakalanır; böylece Türkçe karakterler
 * ve uygulamanın yazı tipleri PDF'te birebir korunur.
 */
export async function exportPDF(node: ReactNode, filename: string) {
  const [{ jsPDF }, html2canvas] = await Promise.all([import('jspdf'), import('html2canvas').then((m) => m.default)]);
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:794px;z-index:-1;';
  host.setAttribute('data-theme', 'light');
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    root.render(node);
    await new Promise((r) => setTimeout(r, 120));
    await document.fonts?.ready;
    const pages = Array.from(host.querySelectorAll<HTMLElement>('[data-pdf-page]'));
    const pdf = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
    const W = pdf.internal.pageSize.getWidth();
    const H = pdf.internal.pageSize.getHeight();
    for (let i = 0; i < pages.length; i++) {
      const canvas = await html2canvas(pages[i], { scale: 2, backgroundColor: '#FFF9F5', useCORS: true, logging: false });
      if (i > 0) pdf.addPage();
      const ratio = Math.min(W / canvas.width, H / canvas.height);
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, canvas.width * ratio, canvas.height * ratio);
    }
    await download(pdf.output('blob'), filename);
  } finally {
    root.unmount();
    host.remove();
  }
}

export const fmtFor = (c: Currency) => (k: number) => formatMoney(k, c);
