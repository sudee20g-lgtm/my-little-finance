import { useMemo, useState } from 'react';
import { Plus, Repeat, Wallet } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { change, currentKey, lastMonths, monthStats } from '../lib/analytics';
import { addMonths, monthShortLabel, periodRange } from '../lib/dates';
import { useMoney } from '../components/hooks';
import { Card, CategoryBadge, ChangePill, EmptyState, PageHeader, Progress } from '../components/ui';
import { MonthPicker } from '../components/MonthPicker';
import { TransactionList } from '../components/TransactionList';
import { TransactionFormModal } from '../components/TransactionForm';
import { IncomeExpenseChart } from '../components/charts';

export default function Income() {
  const { data } = useFinance();
  const money = useMoney();
  const [month, setMonth] = useState(currentKey(data));
  const [adding, setAdding] = useState(false);

  const { start, end } = periodRange(month, data.settings.month_start_day);
  const items = useMemo(() => data.transactions.filter((t) => t.type === 'income' && t.date >= start && t.date <= end)
    .sort((a, b) => b.date.localeCompare(a.date)), [data.transactions, start, end]);
  const total = items.reduce((a, t) => a + t.amount, 0);
  const prevTotal = monthStats(data, addMonths(month, -1)).income;

  const byCat = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of items) m.set(t.category_id ?? 'none', (m.get(t.category_id ?? 'none') ?? 0) + t.amount);
    return [...m.entries()].map(([id, amount]) => ({ id, amount, category: data.categories.find((c) => c.id === id) ?? null })).sort((a, b) => b.amount - a.amount);
  }, [items, data.categories]);

  const recurring = data.transactions.filter((t) => t.type === 'income' && t.is_recurring && !t.recurrence_source_id);
  const trend = lastMonths(month, 6).map((k) => { const s = monthStats(data, k); return { label: monthShortLabel(k), income: s.income, expense: 0, savings: 0 }; });

  return (
    <div>
      <PageHeader title="Gelirler" subtitle="Tüm gelir kaynaklarını tek yerde gör."
        actions={<><MonthPicker value={month} onChange={setMonth} /><button className="btn-primary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Gelir ekle</button></>} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <div className="flex items-start justify-between">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-income/15 text-income"><Wallet className="h-5 w-5" /></span>
            <ChangePill ratio={change(total, prevTotal)} />
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">Bu dönemki toplam gelir</p>
          <p className="mt-1 font-display text-3xl font-bold tabular-nums">{money(total)}</p>
          <p className="mt-1 text-xs text-muted">{items.length} kayıt · önceki ay {money(prevTotal)}</p>

          <div className="mt-6 space-y-3">
            {byCat.map((c) => (
              <div key={c.id} className="flex items-center gap-3">
                <CategoryBadge category={c.category} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex justify-between text-sm"><span className="truncate font-medium">{c.category?.name ?? 'Kategorisiz'}</span><span className="tabular-nums text-muted">{money(c.amount)}</span></div>
                  <Progress ratio={total ? c.amount / total : 0} color={c.category?.color} height="h-1.5" />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="lg:col-span-2" title="Son 6 ayın gelirleri">
          <IncomeExpenseChart rows={trend} height={250} />
        </Card>
      </div>

      {recurring.length > 0 && (
        <Card className="mt-6" title="Tekrarlayan gelirlerin" subtitle="Her ay otomatik olarak kaydedilir">
          <div className="flex flex-wrap gap-3">
            {recurring.map((t) => {
              const cat = data.categories.find((c) => c.id === t.category_id);
              return (
                <div key={t.id} className="flex items-center gap-3 rounded-2xl border border-line bg-cream px-4 py-3">
                  <CategoryBadge category={cat} size="sm" />
                  <div><p className="text-sm font-semibold">{t.title}</p><p className="text-xs text-muted"><Repeat className="mr-1 inline h-3 w-3" />her ayın {Number(t.date.slice(8))}. günü</p></div>
                  <p className="ml-2 font-semibold tabular-nums">{money(t.amount)}</p>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <Card className="mt-6" title="Gelir kayıtları">
        <TransactionList items={items} empty={
          <EmptyState icon={<Wallet className="h-5 w-5" />} title="Bu dönem için gelir kaydı yok"
            text="Maaş, prim, ek iş… Tüm gelir kaynaklarını ekleyebilirsin." action={<button className="btn-primary" onClick={() => setAdding(true)}>Gelir ekle</button>} />
        } />
      </Card>
      <TransactionFormModal open={adding} type="income" defaultDate={undefined} onClose={() => setAdding(false)} />
    </div>
  );
}
