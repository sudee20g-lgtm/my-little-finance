import { useEffect, useMemo, useState } from 'react';
import { Copy, Heart, Loader2, PiggyBank, Save, Trash2 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { currentKey, monthStats } from '../lib/analytics';
import { addMonths, monthLabel } from '../lib/dates';
import { formatPercent } from '../lib/money';
import { useMoney } from '../components/hooks';
import { Card, CategoryBadge, ConfirmDialog, EmptyState, Field, MoneyInput, PageHeader, Progress, cx } from '../components/ui';
import { MonthPicker } from '../components/MonthPicker';
import { useToast } from '../components/Toast';

export default function Budget() {
  const { data, saveBudget, deleteBudget } = useFinance();
  const money = useMoney();
  const toast = useToast();
  const [month, setMonth] = useState(currentKey(data));
  const budget = data.monthly_budgets.find((b) => b.month === month);
  const stats = useMemo(() => monthStats(data, month), [data, month]);

  const [incomePlan, setIncomePlan] = useState<number | null>(null);
  const [planned, setPlanned] = useState<number | null>(null);
  const [savingsTarget, setSavingsTarget] = useState<number | null>(null);
  const [limits, setLimits] = useState<Record<string, number | null>>({});
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setIncomePlan(budget?.income_plan ?? null);
    setPlanned(budget?.planned_expense ?? null);
    setSavingsTarget(budget?.savings_target ?? null);
    setLimits(budget?.category_limits ?? {});
    setEditing(false);
  }, [budget, month]);

  const expenseCats = data.categories.filter((c) => c.kind === 'expense').sort((a, b) => a.sort_order - b.sort_order);
  const free = (incomePlan ?? 0) - (planned ?? 0) - (savingsTarget ?? 0);
  const limitSum = Object.values(limits).reduce<number>((a, v) => a + (v ?? 0), 0);
  const prevBudget = data.monthly_budgets.find((b) => b.month === addMonths(month, -1));

  const save = async () => {
    if (incomePlan == null || planned == null) return toast.show('Aylık gelir ve planlanan gider alanlarını doldurmalısın.', 'error');
    setBusy(true);
    try {
      const clean = Object.fromEntries(Object.entries(limits).filter(([, v]) => v && v > 0)) as Record<string, number>;
      await saveBudget({ month, income_plan: incomePlan, planned_expense: planned, savings_target: savingsTarget ?? 0, category_limits: clean });
      setEditing(false);
    } catch { /* toast */ } finally { setBusy(false); }
  };

  const copyPrev = () => {
    if (!prevBudget) return;
    setIncomePlan(prevBudget.income_plan); setPlanned(prevBudget.planned_expense); setSavingsTarget(prevBudget.savings_target);
    setLimits(prevBudget.category_limits); setEditing(true);
    toast.show(`${monthLabel(prevBudget.month)} bütçesi kopyalandı. Kaydetmeyi unutma ♡`, 'info');
  };

  const showForm = editing || !budget;

  return (
    <div>
      <PageHeader title="Bütçem" subtitle="Her ay için küçük bir plan, büyük bir rahatlık."
        actions={<MonthPicker value={month} onChange={setMonth} />} />

      {budget && !editing && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              { l: 'Aylık gelir', plan: budget.income_plan, actual: stats.income, c: '#800F35', txt: 'gerçekleşen' },
              { l: 'Planlanan gider', plan: budget.planned_expense, actual: stats.expense, c: '#CD3A56', txt: 'harcanan' },
              { l: 'Birikim hedefi', plan: budget.savings_target, actual: stats.savings, c: '#91A995', txt: 'biriken' },
              { l: 'Serbest bütçe', plan: budget.income_plan - budget.planned_expense - budget.savings_target, actual: null, c: '#E9B68D', txt: '' },
            ].map((x) => (
              <div key={x.l} className="card p-5">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">{x.l}</p>
                <p className="mt-1 font-display text-2xl font-bold tabular-nums">{money(x.plan)}</p>
                {x.actual != null ? (
                  <>
                    <p className="mb-2 mt-1 text-xs text-muted">{x.txt}: <span className="font-semibold text-ink">{money(x.actual)}</span> · {x.plan ? formatPercent(x.actual / x.plan) : '—'}</p>
                    <Progress ratio={x.plan ? x.actual / x.plan : 0} color={x.c} />
                  </>
                ) : <p className="mt-1 text-xs text-muted">Gelir − gider − birikim. Kendine ayırabileceğin alan ♡</p>}
              </div>
            ))}
          </div>

          <Card className="mt-6" title={`${monthLabel(month)} kategori bütçeleri`}
            action={<div className="flex gap-2">
              <button className="btn-outline px-3 py-1.5 text-xs" onClick={() => setEditing(true)}>Düzenle</button>
              <button className="icon-btn" onClick={() => setConfirmDelete(true)} aria-label="Bütçeyi sil"><Trash2 className="h-4 w-4" /></button>
            </div>}>
            {Object.keys(budget.category_limits).length === 0 ? (
              <EmptyState title="Kategori bütçesi belirlenmemiş" text="Giyim, kozmetik, yeme-içme gibi kategoriler için küçük sınırlar belirleyebilirsin."
                action={<button className="btn-soft" onClick={() => setEditing(true)}>Kategori bütçesi ekle</button>} />
            ) : (
              <div className="grid gap-x-8 gap-y-5 md:grid-cols-2">
                {expenseCats.filter((c) => budget.category_limits[c.id]).map((c) => {
                  const limit = budget.category_limits[c.id];
                  const spent = stats.byCategory.find((x) => x.id === c.id)?.amount ?? 0;
                  const r = spent / limit;
                  return (
                    <div key={c.id}>
                      <div className="mb-2 flex items-center gap-3">
                        <CategoryBadge category={c} size="sm" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold">{c.name}</p>
                          <p className="text-xs tabular-nums text-muted">{money(spent)} / {money(limit)}</p>
                        </div>
                        <span className={cx('chip', r > 1 ? 'bg-peach/25 text-[#a7683a]' : r >= 0.85 ? 'bg-peach/15 text-[#a7683a]' : 'bg-blush text-burgundy')}>
                          {formatPercent(r)} kullanıldı
                        </span>
                      </div>
                      <Progress ratio={r} color={r > 1 ? '#E9B68D' : c.color} />
                      {r > 1 && (
                        <p className="mt-2 flex items-start gap-1.5 rounded-xl bg-cream px-3 py-2 text-xs text-ink/80">
                          <Heart className="mt-0.5 h-3 w-3 shrink-0 text-burgundy" fill="currentColor" />
                          Bu kategoride planladığından biraz daha fazla harcadın. Bir sonraki ay için bütçeni birlikte düzenleyebiliriz. ♡
                        </p>
                      )}
                      {r >= 0.85 && r <= 1 && <p className="mt-1.5 text-xs text-muted">Planına çok yakınsın, harika gidiyorsun.</p>}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </>
      )}

      {showForm && (
        <Card title={budget ? `${monthLabel(month)} bütçesini düzenle` : `${monthLabel(month)} bütçesi`}
          subtitle={budget ? undefined : 'Bu ay için henüz bir planın yok. Birlikte oluşturalım ♡'}
          action={prevBudget && <button className="btn-ghost px-3 py-1.5 text-xs" onClick={copyPrev}><Copy className="h-3.5 w-3.5" />Önceki aydan kopyala</button>}>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Aylık gelir"><MoneyInput value={incomePlan} onChange={setIncomePlan} currency={data.settings.currency} /></Field>
            <Field label="Planlanan gider"><MoneyInput value={planned} onChange={setPlanned} currency={data.settings.currency} /></Field>
            <Field label="Birikim hedefi"><MoneyInput value={savingsTarget} onChange={setSavingsTarget} currency={data.settings.currency} /></Field>
          </div>
          <div className={cx('mt-4 flex items-center justify-between rounded-2xl px-4 py-3', free >= 0 ? 'bg-cream' : 'bg-peach/15')}>
            <span className="flex items-center gap-2 text-sm font-medium"><PiggyBank className="h-4 w-4 text-burgundy" />Serbest bütçe</span>
            <span className="font-display text-lg font-bold tabular-nums">{money(free)}</span>
          </div>
          {free < 0 && <p className="mt-2 text-xs text-muted">Planın gelirini biraz aşıyor; gider ya da birikim hedefini birlikte yeniden düşünebiliriz.</p>}

          <div className="mt-6">
            <div className="mb-3 flex items-baseline justify-between">
              <p className="label mb-0">Kategori bütçeleri (isteğe bağlı)</p>
              <p className="text-xs text-muted">Toplam: <span className="font-semibold text-ink">{money(limitSum)}</span>
                {planned ? <> / {money(planned)}</> : null}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {expenseCats.map((c) => (
                <div key={c.id} className="flex items-center gap-3 rounded-xl border border-line p-2.5">
                  <CategoryBadge category={c} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.name}</span>
                  <div className="w-32"><MoneyInput value={limits[c.id] ?? null} onChange={(v) => setLimits((l) => ({ ...l, [c.id]: v }))} currency={data.settings.currency} placeholder="—" /></div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 flex justify-end gap-2">
            {budget && <button className="btn-ghost" onClick={() => setEditing(false)}>Vazgeç</button>}
            <button className="btn-primary" onClick={save} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Bütçeyi kaydet</button>
          </div>
        </Card>
      )}

      <ConfirmDialog open={confirmDelete} title="Bütçeyi sil" onClose={() => setConfirmDelete(false)}
        message={`${monthLabel(month)} bütçesini silmek istediğine emin misin? İşlemlerin etkilenmez.`}
        onConfirm={() => deleteBudget(budget!.id)} />
    </div>
  );
}
