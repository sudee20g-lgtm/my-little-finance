import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Heart, NotebookPen, Plus } from 'lucide-react';
import { noSpendDays } from '../lib/insights';
import { useFinance } from '../context/FinanceContext';
import { MONTHS, WEEKDAYS_SHORT, formatDateLong, toISODate, todayISO } from '../lib/dates';
import { useMoney } from '../components/hooks';
import { Card, EmptyState, PageHeader, cx } from '../components/ui';
import { TransactionList } from '../components/TransactionList';
import { TransactionFormModal } from '../components/TransactionForm';

export default function CalendarPage() {
  const { data } = useFinance();
  const money = useMoney();
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [selected, setSelected] = useState(todayISO());
  const [adding, setAdding] = useState(false);

  const days = useMemo(() => {
    const first = new Date(ym.y, ym.m, 1);
    const offset = (first.getDay() + 6) % 7; // Pazartesi başlangıçlı
    const count = new Date(ym.y, ym.m + 1, 0).getDate();
    const cells: Array<string | null> = Array.from({ length: offset }, () => null);
    for (let d = 1; d <= count; d++) cells.push(toISODate(new Date(ym.y, ym.m, d)));
    while (cells.length % 7) cells.push(null);
    return cells;
  }, [ym]);

  const byDay = useMemo(() => {
    const m = new Map<string, { income: number; expense: number; count: number; notes: number }>();
    for (const t of data.transactions) {
      const cur = m.get(t.date) ?? { income: 0, expense: 0, count: 0, notes: 0 };
      cur[t.type] += t.amount; cur.count++; if (t.note) cur.notes++;
      m.set(t.date, cur);
    }
    return m;
  }, [data.transactions]);

  const monthPrefix = `${ym.y}-${String(ym.m + 1).padStart(2, '0')}`;
  const monthTotals = [...byDay.entries()].filter(([d]) => d.startsWith(monthPrefix)).reduce((a, [, v]) => ({ income: a.income + v.income, expense: a.expense + v.expense, days: a.days + (v.expense ? 1 : 0) }), { income: 0, expense: 0, days: 0 });
  const maxExpense = Math.max(1, ...[...byDay.entries()].filter(([d]) => d.startsWith(monthPrefix)).map(([, v]) => v.expense));
  const calmDays = useMemo(() => new Set(noSpendDays(data)), [data]);
  const calmThisMonth = [...calmDays].filter((d) => d.startsWith(monthPrefix)).length;
  const dayItems = data.transactions.filter((t) => t.date === selected);
  const today = todayISO();
  const shift = (n: number) => setYm(({ y, m }) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });

  return (
    <div>
      <PageHeader title="Takvim & Harcama Günlüğü" subtitle="Günlerine dokun, o günün hikâyesini gör."
        actions={<>
          <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
            <button className="icon-btn h-8 w-8" onClick={() => shift(-1)} aria-label="Önceki ay"><ChevronLeft className="h-4 w-4" /></button>
            <span className="min-w-[120px] text-center font-display text-sm font-semibold">{MONTHS[ym.m]} {ym.y}</span>
            <button className="icon-btn h-8 w-8" onClick={() => shift(1)} aria-label="Sonraki ay"><ChevronRight className="h-4 w-4" /></button>
          </div>
          <button className="btn-outline" onClick={() => { setYm({ y: now.getFullYear(), m: now.getMonth() }); setSelected(today); }}>Bugün</button>
        </>} />

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <Card className="p-3 sm:p-5">
          <div className="mb-3 flex flex-wrap gap-3 px-1 text-xs text-muted">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-burgundy" />Gider</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-sage" />Gelir</span>
            <span className="flex items-center gap-1.5"><NotebookPen className="h-3 w-3" />Günlük notu</span>
            <span className="flex items-center gap-1.5"><Heart className="h-3 w-3 text-income" fill="currentColor" />Harcamasız gün{calmThisMonth ? ` (${calmThisMonth})` : ''}</span>
            <span className="ml-auto">Bu ay: <span className="font-semibold text-income">+{money(monthTotals.income, { compact: true })}</span> · <span className="font-semibold text-expense">−{money(monthTotals.expense, { compact: true })}</span></span>
          </div>
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {WEEKDAYS_SHORT.map((w) => <div key={w} className="pb-1 text-center text-[11px] font-semibold uppercase text-muted">{w}</div>)}
            {days.map((d, i) => {
              if (!d) return <div key={i} />;
              const v = byDay.get(d);
              const isSel = d === selected;
              const intensity = v?.expense ? 0.08 + (v.expense / maxExpense) * 0.22 : 0;
              return (
                <button key={d} onClick={() => setSelected(d)}
                  className={cx('relative flex min-h-[64px] flex-col items-start rounded-xl border p-1.5 text-left transition sm:min-h-[88px] sm:p-2',
                    isSel ? 'border-burgundy ring-2 ring-burgundy/15' : 'border-line hover:border-burgundy/30', d > today && 'opacity-60')}
                  style={{ background: intensity ? `rgba(128,15,53,${intensity})` : undefined }}>
                  <span className={cx('flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold', d === today ? 'bg-burgundy text-white' : 'text-ink')}>
                    {Number(d.slice(8))}
                  </span>
                  {v && (
                    <div className="mt-auto w-full space-y-0.5 text-[10px] font-semibold leading-tight tabular-nums sm:text-[11px]">
                      {v.expense > 0 && <p className="truncate text-expense">−{money(v.expense, { compact: true })}</p>}
                      {v.income > 0 && <p className="truncate text-income">+{money(v.income, { compact: true })}</p>}
                    </div>
                  )}
                  {v?.notes ? <NotebookPen className="absolute right-1.5 top-1.5 h-3 w-3 text-burgundy/60" /> : null}
                  {calmDays.has(d) && (
                    <span className="mt-auto flex items-center gap-1 text-[10px] font-semibold text-income" title="Harcamasız gün">
                      <Heart className="h-3 w-3" fill="currentColor" /><span className="hidden sm:inline">sakin gün</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </Card>

        <Card title={formatDateLong(selected)}
          subtitle={byDay.get(selected) ? `${byDay.get(selected)!.count} işlem${calmDays.has(selected) ? ' · harcamasız gün ♡' : ''}` : calmDays.has(selected) ? 'Harcamasız, sakin bir gün ♡' : 'Kayıt yok'}
          action={<button className="btn-soft px-3 py-1.5 text-xs" onClick={() => setAdding(true)}><Plus className="h-3.5 w-3.5" />Ekle</button>}>
          {byDay.get(selected) && (
            <div className="mb-4 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-blush px-3 py-2"><p className="text-[11px] text-muted">Gider</p><p className="font-semibold tabular-nums text-burgundy">{money(byDay.get(selected)!.expense)}</p></div>
              <div className="rounded-xl bg-income/10 px-3 py-2"><p className="text-[11px] text-muted">Gelir</p><p className="font-semibold tabular-nums text-income">{money(byDay.get(selected)!.income)}</p></div>
            </div>
          )}
          <TransactionList items={dayItems} empty={
            <EmptyState icon={<NotebookPen className="h-5 w-5" />} title="Bu gün sessiz geçmiş" text="Bir harcama ya da gelir ekleyip küçük bir not düşebilirsin ♡"
              action={<button className="btn-primary" onClick={() => setAdding(true)}>Bu güne ekle</button>} />
          } />
        </Card>
      </div>
      <TransactionFormModal open={adding} type="expense" defaultDate={selected} onClose={() => setAdding(false)} />
    </div>
  );
}
