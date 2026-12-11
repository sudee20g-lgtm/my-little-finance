import type { ReactNode } from 'react';
import { formatDate, monthLabel, formatDateLong, todayISO } from '../lib/dates';
import { SPENDING_TYPES } from '../lib/defaults';
import { formatMoney, formatPercent } from '../lib/money';
import type { MonthStats } from '../lib/analytics';
import type { Category, Currency, Transaction } from '../lib/types';

/** A4 oranında (794 × 1123 px) tek PDF sayfası */
function Page({ children, page, total, title }: { children: ReactNode; page: number; total: number; title: string }) {
  return (
    <div data-pdf-page style={{ width: 794, height: 1123, background: '#FFF9F5', color: '#382A30', fontFamily: 'Inter, sans-serif', position: 'relative', overflow: 'hidden' }}>
      <div style={{ height: 8, background: '#800F35' }} />
      <div style={{ padding: '36px 48px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 32, height: 32, borderRadius: 10, background: '#800F35', color: '#F9EBEF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>♥</div>
          <div>
            <div style={{ fontFamily: '"Plus Jakarta Sans"', fontWeight: 700, fontSize: 14 }}>My Little Finance</div>
            <div style={{ fontSize: 10, color: '#96868C' }}>{title}</div>
          </div>
        </div>
        <div style={{ fontSize: 10, color: '#96868C' }}>Oluşturulma: {formatDate(todayISO())}</div>
      </div>
      <div style={{ padding: '24px 48px' }}>{children}</div>
      <div style={{ position: 'absolute', bottom: 24, left: 48, right: 48, display: 'flex', justifyContent: 'space-between', fontSize: 9, color: '#96868C', borderTop: '1px solid #EEE2E6', paddingTop: 10 }}>
        <span>Harcamaların seni tanımlamaz. Önemli olan paranı nasıl yönettiğindir. ♡</span>
        <span>{page} / {total}</span>
      </div>
    </div>
  );
}

const box = { background: '#FFFFFF', border: '1px solid #EEE2E6', borderRadius: 16, padding: 16 } as const;
const label = { fontSize: 9, letterSpacing: 0.6, textTransform: 'uppercase', color: '#96868C', fontWeight: 600 } as const;

export function MonthlyReportDoc({ stats, prev, currency, categories }: { stats: MonthStats; prev: MonthStats; currency: Currency; categories: Category[] }) {
  const m = (k: number) => formatMoney(k, currency);
  const top = stats.byCategory[0];
  const least = stats.byCategory[stats.byCategory.length - 1];
  const expenses = stats.txs.filter((t) => t.type === 'expense').sort((a, b) => b.amount - a.amount).slice(0, 14);
  const catName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? 'Kategorisiz';
  const total = 2;
  return (
    <>
      <Page page={1} total={total} title="Aylık finansal rapor">
        <div style={{ fontFamily: '"Plus Jakarta Sans"', fontSize: 30, fontWeight: 800, color: '#800F35' }}>{monthLabel(stats.key)}</div>
        <div style={{ fontSize: 13, color: '#96868C', marginTop: 4 }}>senin finansal özetin ♡</div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginTop: 24 }}>
          {[
            ['Toplam gelir', m(stats.income), '#800F35'],
            ['Toplam gider', m(stats.expense), '#CD3A56'],
            ['Net fark', m(stats.net), '#5B102A'],
            ['Birikime aktarılan', m(stats.savings), '#6E8C73'],
          ].map(([l, v, c]) => (
            <div key={l} style={box}>
              <div style={label}>{l}</div>
              <div style={{ fontFamily: '"Plus Jakarta Sans"', fontWeight: 700, fontSize: 17, marginTop: 6, color: c }}>{v}</div>
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginTop: 12 }}>
          {[
            ['Tasarruf oranı', formatPercent(stats.savingsRate, 1)],
            ['Günlük ortalama harcama', m(stats.dailyAvg)],
            ['İşlem sayısı', String(stats.count)],
            ['En çok harcanan kategori', top ? `${top.category?.name ?? 'Kategorisiz'} · ${m(top.amount)}` : '—'],
            ['En az harcanan kategori', least ? `${least.category?.name ?? 'Kategorisiz'} · ${m(least.amount)}` : '—'],
            ['En yüksek harcama günü', stats.topDay ? `${formatDate(stats.topDay.date)} · ${m(stats.topDay.amount)}` : '—'],
          ].map(([l, v]) => (
            <div key={l} style={box}>
              <div style={label}>{l}</div>
              <div style={{ fontWeight: 600, fontSize: 12.5, marginTop: 6 }}>{v}</div>
            </div>
          ))}
        </div>

        <div style={{ ...box, marginTop: 20 }}>
          <div style={{ fontFamily: '"Plus Jakarta Sans"', fontWeight: 700, fontSize: 14, marginBottom: 12 }}>Kategori dağılımı</div>
          {stats.byCategory.slice(0, 10).map((c) => {
            const pct = stats.expense ? c.amount / stats.expense : 0;
            return (
              <div key={c.id} style={{ marginBottom: 9 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4 }}>
                  <span style={{ fontWeight: 600 }}>{c.category?.name ?? 'Kategorisiz'}</span>
                  <span style={{ color: '#96868C' }}>{m(c.amount)} · {formatPercent(pct, 1)}</span>
                </div>
                <div style={{ height: 7, background: '#F9EBEF', borderRadius: 8 }}>
                  <div style={{ height: 7, width: `${pct * 100}%`, background: c.category?.color ?? '#96868C', borderRadius: 8 }} />
                </div>
              </div>
            );
          })}
          {!stats.byCategory.length && <div style={{ fontSize: 11, color: '#96868C' }}>Bu ay için harcama kaydı yok.</div>}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 12 }}>
          <div style={box}>
            <div style={{ fontFamily: '"Plus Jakarta Sans"', fontWeight: 700, fontSize: 14, marginBottom: 10 }}>Harcama türleri</div>
            {(Object.keys(SPENDING_TYPES) as Array<keyof typeof SPENDING_TYPES>).map((k) => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, padding: '5px 0' }}>
                <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 8, background: SPENDING_TYPES[k].color, marginRight: 6 }} />{SPENDING_TYPES[k].label}</span>
                <span style={{ fontWeight: 600 }}>{m(stats.bySpendingType[k])}</span>
              </div>
            ))}
          </div>
          <div style={box}>
            <div style={{ fontFamily: '"Plus Jakarta Sans"', fontWeight: 700, fontSize: 14, marginBottom: 10 }}>Önceki ayla karşılaştırma</div>
            {[
              ['Gelir', stats.income, prev.income],
              ['Gider', stats.expense, prev.expense],
              ['Net fark', stats.net, prev.net],
            ].map(([l, a, b]) => (
              <div key={l as string} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, padding: '5px 0' }}>
                <span>{l}</span>
                <span><span style={{ color: '#96868C' }}>{m(b as number)} → </span><span style={{ fontWeight: 600 }}>{m(a as number)}</span></span>
              </div>
            ))}
          </div>
        </div>
      </Page>

      <Page page={2} total={total} title="Aylık finansal rapor">
        <div style={{ ...box, background: '#F9EBEF', borderColor: '#F4DCE5', padding: 24 }}>
          <div style={{ fontFamily: '"Plus Jakarta Sans"', fontWeight: 800, fontSize: 18, color: '#800F35' }}>{monthLabel(stats.key)} senin finansal özetin ♡</div>
          <div style={{ fontSize: 12.5, lineHeight: 1.8, marginTop: 10 }}>
            Bu ay {m(stats.income)} gelir elde ettin.<br />
            {m(stats.expense)} harcama yaptın.<br />
            {m(stats.net)} bakiyen {stats.net >= 0 ? 'kaldı' : 'farkı oluştu'}.<br />
            {top && <>En çok harcama yaptığın kategori: {top.category?.name ?? 'Kategorisiz'}.<br /></>}
            Bu ay finansal durumunu takip ederek geleceğin için güzel bir adım attın!
          </div>
        </div>

        <div style={{ ...box, marginTop: 16 }}>
          <div style={{ fontFamily: '"Plus Jakarta Sans"', fontWeight: 700, fontSize: 14, marginBottom: 10 }}>Ayın en büyük harcamaları</div>
          <table style={{ width: '100%', fontSize: 11, borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ color: '#96868C', textAlign: 'left' }}>
                <th style={{ padding: '6px 4px', fontWeight: 600 }}>Tarih</th>
                <th style={{ padding: '6px 4px', fontWeight: 600 }}>İşlem</th>
                <th style={{ padding: '6px 4px', fontWeight: 600 }}>Kategori</th>
                <th style={{ padding: '6px 4px', fontWeight: 600, textAlign: 'right' }}>Tutar</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map((t) => (
                <tr key={t.id} style={{ borderTop: '1px solid #F4DCE5' }}>
                  <td style={{ padding: '7px 4px' }}>{formatDate(t.date)}</td>
                  <td style={{ padding: '7px 4px', fontWeight: 600 }}>{t.title}</td>
                  <td style={{ padding: '7px 4px' }}>{catName(t.category_id)}</td>
                  <td style={{ padding: '7px 4px', textAlign: 'right', fontWeight: 600 }}>{m(t.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!expenses.length && <div style={{ fontSize: 11, color: '#96868C' }}>Kayıt yok.</div>}
        </div>
      </Page>
    </>
  );
}

const PER_PAGE = 26;

export function TransactionsDoc({ txs, currency, categories, subtitle }: { txs: Transaction[]; currency: Currency; categories: Category[]; subtitle: string }) {
  const m = (k: number) => formatMoney(k, currency);
  const pages: Transaction[][] = [];
  for (let i = 0; i < Math.max(1, txs.length); i += PER_PAGE) pages.push(txs.slice(i, i + PER_PAGE));
  const income = txs.filter((t) => t.type === 'income').reduce((a, t) => a + t.amount, 0);
  const expense = txs.filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
  const catName = (id: string | null) => categories.find((c) => c.id === id)?.name ?? 'Kategorisiz';
  return (
    <>
      {pages.map((rows, pi) => (
        <Page key={pi} page={pi + 1} total={pages.length} title="İşlem dökümü">
          {pi === 0 && (
            <>
              <div style={{ fontFamily: '"Plus Jakarta Sans"', fontSize: 24, fontWeight: 800, color: '#800F35' }}>İşlem dökümü</div>
              <div style={{ fontSize: 11, color: '#96868C', marginTop: 4 }}>{subtitle} · {formatDateLong(todayISO())}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, margin: '18px 0' }}>
                {[['Gelir', m(income)], ['Gider', m(expense)], ['Net', m(income - expense)]].map(([l, v]) => (
                  <div key={l} style={box}><div style={label}>{l}</div><div style={{ fontWeight: 700, fontSize: 15, marginTop: 4 }}>{v}</div></div>
                ))}
              </div>
            </>
          )}
          <table style={{ width: '100%', fontSize: 10.5, borderCollapse: 'collapse', background: '#fff', borderRadius: 12 }}>
            <thead>
              <tr style={{ background: '#800F35', color: '#fff', textAlign: 'left' }}>
                {['Tarih', 'İşlem', 'Kategori', 'Tür', 'Tutar'].map((h, i) => (
                  <th key={h} style={{ padding: '8px 8px', fontWeight: 600, textAlign: i === 4 ? 'right' : 'left' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((t, i) => (
                <tr key={t.id} style={{ background: i % 2 ? '#FFF9F5' : '#fff' }}>
                  <td style={{ padding: '7px 8px' }}>{formatDate(t.date)}</td>
                  <td style={{ padding: '7px 8px', fontWeight: 600 }}>{t.title}</td>
                  <td style={{ padding: '7px 8px' }}>{catName(t.category_id)}</td>
                  <td style={{ padding: '7px 8px', color: t.type === 'income' ? '#2E8F58' : '#D7334D' }}>{t.type === 'income' ? 'Gelir' : 'Gider'}</td>
                  <td style={{ padding: '7px 8px', textAlign: 'right', fontWeight: 600 }}>{t.type === 'income' ? '+' : '−'}{m(t.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!txs.length && <div style={{ fontSize: 11, color: '#96868C', marginTop: 12 }}>Seçili filtrelerde işlem yok.</div>}
        </Page>
      ))}
    </>
  );
}
