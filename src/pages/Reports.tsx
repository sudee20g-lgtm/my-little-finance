import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowRight, CalendarDays, Download, Heart, Loader2, Receipt, Sparkle, Sparkles } from 'lucide-react';
import { YearSummary } from '../components/YearSummary';
import { useFinance } from '../context/FinanceContext';
import { change, currentKey, lastMonths, monthStats } from '../lib/analytics';
import { addMonths, formatDate, monthLabel, monthShortLabel, parseISO, periodRange, addDays } from '../lib/dates';
import { SPENDING_TYPES } from '../lib/defaults';
import { formatPercent } from '../lib/money';
import { exportPDF } from '../lib/export';
import type { SpendingType } from '../lib/types';
import { useMoney } from '../components/hooks';
import { Card, CategoryBadge, ChangePill, EmptyState, PageHeader, Progress } from '../components/ui';
import { MonthPicker } from '../components/MonthPicker';
import { DailyBars, DonutChart, IncomeExpenseChart } from '../components/charts';
import { MonthlyReportDoc } from '../components/PdfDocuments';
import { useToast } from '../components/Toast';
import { Select } from '../components/pickers';

export default function Reports() {
  const [yearOpen, setYearOpen] = useState(false);
  const { data } = useFinance();
  const money = useMoney();
  const toast = useToast();
  const [params] = useSearchParams();
  const initial = params.get('ay') && /^\d{4}-\d{2}$/.test(params.get('ay')!) ? params.get('ay')! : currentKey(data);
  const [month, setMonth] = useState(initial);
  const [compareTo, setCompareTo] = useState(addMonths(initial, -1));
  const [busy, setBusy] = useState(false);

  const stats = useMemo(() => monthStats(data, month), [data, month]);
  const other = useMemo(() => monthStats(data, compareTo), [data, compareTo]);
  const prev = useMemo(() => monthStats(data, addMonths(month, -1)), [data, month]);
  const trend = useMemo(() => lastMonths(month, 6).map((k) => { const s = monthStats(data, k); return { label: monthShortLabel(k), income: s.income, expense: s.expense, savings: s.savings }; }), [data, month]);

  const daily = useMemo(() => {
    const { start } = periodRange(month, data.settings.month_start_day);
    const out: Array<{ label: string; expense: number; income: number }> = [];
    for (let i = 0; i < stats.days; i++) {
      const d = addDays(start, i);
      const txs = stats.txs.filter((t) => t.date === d);
      out.push({ label: String(parseISO(d).getDate()), expense: txs.filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0), income: 0 });
    }
    return out;
  }, [stats, month, data.settings.month_start_day]);

  const top = stats.byCategory[0];
  const least = stats.byCategory[stats.byCategory.length - 1];

  const downloadPdf = async () => {
    setBusy(true);
    try {
      await exportPDF(<MonthlyReportDoc stats={stats} prev={prev} currency={data.settings.currency} categories={data.categories} />, `rapor-${month}.pdf`);
      toast.show('Raporun indirildi ♡');
    } catch (e) {
      toast.show('PDF oluşturulamadı: ' + (e as Error).message, 'error');
    } finally { setBusy(false); }
  };

  const monthOptions = lastMonths(currentKey(data), 24).reverse();

  return (
    <div>
      <PageHeader title="Raporlar" subtitle="Geçmiş aylarını incele, kendi hikâyeni keşfet."
        actions={<>
          <MonthPicker value={month} onChange={(m) => { setMonth(m); setCompareTo(addMonths(m, -1)); }} />
          <button className="btn-outline" onClick={() => setYearOpen(true)} disabled={!data.transactions.length}><Sparkles className="h-4 w-4" />{month.slice(0, 4)} özeti</button>
          <button className="btn-primary" onClick={downloadPdf} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}PDF rapor</button>
        </>} />

      {stats.count === 0 ? (
        <Card><EmptyState icon={<CalendarDays className="h-5 w-5" />} title={`${monthLabel(month)} için kayıt yok`} text="Başka bir ay seçebilir ya da bu aya işlem ekleyebilirsin." /></Card>
      ) : (
        <div className="space-y-6">
          {/* Ay özeti */}
          <section className="relative overflow-hidden rounded-3xl border border-line bg-gradient-to-br from-blush via-cream to-surface p-6 sm:p-8">
            <Sparkle className="absolute right-8 top-8 h-5 w-5 text-burgundy/25" fill="currentColor" />
            <Heart className="absolute bottom-6 right-10 h-10 w-10 text-soft" fill="currentColor" />
            <h2 className="text-xl font-bold text-burgundy sm:text-2xl">{monthLabel(month)} senin finansal özetin ♡</h2>
            <div className="mt-3 max-w-2xl space-y-1 text-sm leading-relaxed text-ink/80 sm:text-base">
              <p>Bu ay <b>{money(stats.income)}</b> gelir elde ettin.</p>
              <p><b>{money(stats.expense)}</b> harcama yaptın.</p>
              <p><b>{money(stats.net)}</b> bakiyen {stats.net >= 0 ? 'kaldı' : 'farkı oluştu'}.</p>
              {top && <p>En çok harcama yaptığın kategori: <b>{top.category?.name ?? 'Kategorisiz'}</b>.</p>}
              <p className="pt-1">{stats.savings > 0 ? 'Geleceğin için birikime de yer açtın. ' : ''}Bu ay finansal durumunu takip ederek geleceğin için güzel bir adım attın!</p>
            </div>
          </section>

          {/* İstatistikler */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ['Toplam gelir', money(stats.income), <ChangePill key="a" ratio={change(stats.income, prev.income)} />],
              ['Toplam gider', money(stats.expense), <ChangePill key="b" ratio={change(stats.expense, prev.expense)} invert />],
              ['Net fark', money(stats.net), <ChangePill key="c" ratio={change(stats.net, prev.net)} />],
              ['Birikime aktarılan', money(stats.savings), null],
              ['Tasarruf oranı', formatPercent(stats.savingsRate, 1), <span key="e" className="text-[11px] text-muted">net fark / gelir</span>],
            ].map(([l, v, extra]) => (
              <div key={l as string} className="card p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{l}</p>
                <p className="mt-1 font-display text-xl font-bold tabular-nums">{v}</p>
                <div className="mt-1">{extra}</div>
              </div>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ['En çok harcanan', top ? top.category?.name ?? 'Kategorisiz' : '—', top ? money(top.amount) : ''],
              ['En az harcanan', least ? least.category?.name ?? 'Kategorisiz' : '—', least ? money(least.amount) : ''],
              ['Günlük ortalama', money(stats.dailyAvg), 'harcama'],
              ['En yüksek gün', stats.topDay ? formatDate(stats.topDay.date) : '—', stats.topDay ? money(stats.topDay.amount) : ''],
              ['İşlem sayısı', String(stats.count), `${stats.txs.filter((t) => t.type === 'expense').length} gider · ${stats.txs.filter((t) => t.type === 'income').length} gelir`],
            ].map(([l, v, s]) => (
              <div key={l} className="card p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{l}</p>
                <p className="mt-1 truncate font-display text-base font-bold">{v}</p>
                <p className="text-xs text-muted">{s}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-5">
            <Card className="lg:col-span-2" title="Kategori dağılımı" subtitle="Toplam harcamanın kategorilere göre payı">
              <DonutChart height={220}
                rows={stats.byCategory.map((c) => ({ name: c.category?.name ?? 'Kategorisiz', value: c.amount, color: c.category?.color ?? '#96868C' }))}
                center={<><p className="text-[11px] text-muted">toplam</p><p className="font-display text-lg font-bold">{money(stats.expense, { compact: true })}</p></>} />
              <div className="mt-4 space-y-2.5">
                {stats.byCategory.map((c) => (
                  <div key={c.id} className="flex items-center gap-2.5 text-sm">
                    <CategoryBadge category={c.category} size="sm" />
                    <span className="min-w-0 flex-1 truncate">{c.category?.name ?? 'Kategorisiz'}</span>
                    <span className="tabular-nums text-muted">{money(c.amount)}</span>
                    <span className="w-14 text-right font-semibold tabular-nums">{formatPercent(stats.expense ? c.amount / stats.expense : 0, 1)}</span>
                  </div>
                ))}
              </div>
            </Card>
            <div className="space-y-6 lg:col-span-3">
              <Card title="Günlük harcamalar">
                <DailyBars rows={daily} />
              </Card>
              <Card title="Harcama türleri">
                <div className="space-y-3">
                  {(Object.keys(SPENDING_TYPES) as SpendingType[]).map((k) => (
                    <div key={k}>
                      <div className="mb-1 flex justify-between text-sm"><span className="font-medium">{SPENDING_TYPES[k].label}</span>
                        <span className="tabular-nums text-muted">{money(stats.bySpendingType[k])} · {formatPercent(stats.expense ? stats.bySpendingType[k] / stats.expense : 0)}</span></div>
                      <Progress ratio={stats.expense ? stats.bySpendingType[k] / stats.expense : 0} color={SPENDING_TYPES[k].color} height="h-2" />
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        </div>
      )}

      {/* Karşılaştırma */}
      <Card className="mt-6" title="Aylık karşılaştırma"
        action={<Select size="sm" className="w-40" value={compareTo} onChange={setCompareTo} ariaLabel="Karşılaştırılacak ay"
          options={monthOptions.filter((m) => m !== month).map((m) => ({ value: m, label: monthLabel(m) }))} />}>
        <div className="grid items-stretch gap-4 md:grid-cols-[1fr_auto_1fr]">
          {[other, stats].map((s, i) => (
            <div key={i} className={i ? 'rounded-2xl border border-burgundy/30 bg-blush/60 p-5' : 'rounded-2xl border border-line bg-cream p-5'}>
              <p className="font-display font-bold">{monthLabel(s.key)}</p>
              <dl className="mt-3 space-y-1.5 text-sm">
                <div className="flex justify-between"><dt className="text-muted">Gelir</dt><dd className="font-semibold tabular-nums">{money(s.income)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">Gider</dt><dd className="font-semibold tabular-nums">{money(s.expense)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">Kalan</dt><dd className="font-semibold tabular-nums">{money(s.net)}</dd></div>
                <div className="flex justify-between"><dt className="text-muted">Birikim</dt><dd className="font-semibold tabular-nums">{money(s.savings)}</dd></div>
              </dl>
            </div>
          ))}
          <div className="order-first flex items-center justify-center md:order-none"><ArrowRight className="h-5 w-5 rotate-90 text-muted md:rotate-0" /></div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          {[
            ['Gelir değişimi', stats.income - other.income, change(stats.income, other.income), false],
            ['Gider değişimi', stats.expense - other.expense, change(stats.expense, other.expense), true],
            ['Kalan değişimi', stats.net - other.net, change(stats.net, other.net), false],
            ['Birikim değişimi', stats.savings - other.savings, change(stats.savings, other.savings), false],
          ].map(([l, diff, r, inv]) => (
            <div key={l as string} className="rounded-xl border border-line px-4 py-3">
              <p className="text-xs text-muted">{l as string}</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="font-semibold tabular-nums">{money(diff as number, { sign: true })}</span>
                <ChangePill ratio={r as number | null} invert={inv as boolean} />
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm text-muted">
          {stats.net >= other.net
            ? `${monthLabel(stats.key)} ayında ${monthLabel(other.key)} ayına göre ${money(stats.net - other.net)} daha fazla alanın kaldı. Hedefine biraz daha yaklaştın ♡`
            : `${monthLabel(stats.key)} ayında kendin için de güzel şeylere yer açtın. Birikim yolculuğunda küçük adımlar da önemlidir ♡`}
        </p>
      </Card>

      <Card className="mt-6" title="Son 6 ay" subtitle="Gelir, gider ve birikim trendin">
        <IncomeExpenseChart rows={trend} height={260} />
      </Card>
      <p className="mt-4 flex items-center gap-1.5 text-xs text-muted"><Receipt className="h-3.5 w-3.5" />Tüm hesaplamalar kayıtlı işlemlerin üzerinden kuruş hassasiyetinde yapılır.</p>
      {yearOpen && <YearSummary year={Number(month.slice(0, 4))} onClose={() => setYearOpen(false)} />}
    </div>
  );
}
