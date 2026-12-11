import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Heart, PiggyBank, Receipt, Sparkle, Target, TrendingUp, Wallet } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { change, currentKey, goalProgress, lastMonths, monthStats, totalSavingsUntil, yearlyTotals, monthlySubscriptionTotal } from '../lib/analytics';
import { addMonths, formatDateLong, monthShortLabel, periodRange, todayISO, MONTHS_SHORT, splitKey } from '../lib/dates';
import { MOTIVATION } from '../lib/defaults';
import { useMoney } from '../components/hooks';
import { Card, ChangePill, EmptyState, Progress, Segmented, cx } from '../components/ui';
import { IncomeExpenseChart, Sparkline, CHART } from '../components/charts';
import { TransactionList } from '../components/TransactionList';
import { TransactionFormModal } from '../components/TransactionForm';

function StatCard({ title, value, ratio, invert, icon: Icon, spark, color, hint }: {
  title: string; value: string; ratio: number | null; invert?: boolean; icon: typeof Wallet; spark: number[]; color: string; hint: string;
}) {
  return (
    <div className="card card-hover relative overflow-hidden p-5">
      <div className="flex items-start justify-between">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: color + '1a', color }}>
          <Icon className="h-5 w-5" strokeWidth={1.8} />
        </span>
        <ChangePill ratio={ratio} invert={invert} />
      </div>
      <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">{title}</p>
      <p className="mt-1 font-display text-2xl font-bold tabular-nums text-ink">{value}</p>
      <p className="mt-0.5 text-[11px] text-muted">{hint}</p>
      <div className="-mx-1 mt-2"><Sparkline values={spark} color={color} /></div>
    </div>
  );
}

export default function Dashboard() {
  const { data } = useFinance();
  const money = useMoney();
  const [view, setView] = useState<'monthly' | 'yearly'>('monthly');
  const [addOpen, setAddOpen] = useState(false);

  const key = currentKey(data);
  const cur = useMemo(() => monthStats(data, key), [data, key]);
  const prev = useMemo(() => monthStats(data, addMonths(key, -1)), [data, key]);
  const months6 = useMemo(() => lastMonths(key, 6).map((k) => monthStats(data, k)), [data, key]);

  const startDay = data.settings.month_start_day;
  const totalSavings = totalSavingsUntil(data);
  const prevEnd = periodRange(addMonths(key, -1), startDay).end;
  const savingsPrev = totalSavingsUntil(data, prevEnd);
  const savingsSpark = lastMonths(key, 6).map((k) => totalSavingsUntil(data, periodRange(k, startDay).end));

  const chartRows = useMemo(() => {
    if (view === 'yearly') return yearlyTotals(data).map((y) => ({ label: String(y.year), ...y }));
    const { y } = splitKey(key);
    return Array.from({ length: 12 }, (_, m) => {
      const k = `${y}-${String(m + 1).padStart(2, '0')}`;
      const s = monthStats(data, k);
      return { label: MONTHS_SHORT[m], income: s.income, expense: s.expense, savings: s.savings };
    });
  }, [data, view, key]);

  const message = MOTIVATION[new Date().getDate() % MOTIVATION.length];
  const recent = useMemo(() => [...data.transactions].sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? '')).slice(0, 5), [data.transactions]);
  const goals = data.savings_goals.filter((g) => !g.completed_at).slice(0, 3);
  const budget = data.monthly_budgets.find((b) => b.month === key);
  const name = data.settings.display_name;

  return (
    <div className="space-y-6">
      {/* Karşılama */}
      <section className="relative overflow-hidden rounded-3xl border border-line bg-gradient-to-br from-blush via-cream to-surface p-6 sm:p-8">
        <Sparkle className="absolute right-8 top-6 h-5 w-5 text-burgundy/20" fill="currentColor" />
        <Sparkle className="absolute right-24 top-16 h-3 w-3 text-burgundy/25" fill="currentColor" />
        <Heart className="absolute bottom-6 right-12 h-8 w-8 text-soft" fill="currentColor" />
        <p className="text-sm font-medium text-muted">{formatDateLong(todayISO())}</p>
        <h1 className="mt-2 text-2xl font-bold text-ink sm:text-3xl">
          Merhaba{name ? `, ${name}` : ''}! Bugün paranı nasıl yönetiyoruz? <span className="text-burgundy">♡</span>
        </h1>
        <p className="mt-2 max-w-xl text-sm text-ink/70 sm:text-base">{message}</p>
      </section>

      {/* Özet kartları */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Toplam Gelir" value={money(cur.income)} ratio={change(cur.income, prev.income)} icon={Wallet}
          spark={months6.map((m) => m.income)} color={CHART.income} hint="bu ay · önceki aya göre" />
        <StatCard title="Toplam Gider" value={money(cur.expense)} ratio={change(cur.expense, prev.expense)} invert icon={Receipt}
          spark={months6.map((m) => m.expense)} color="#C2577A" hint="bu ay · önceki aya göre" />
        <StatCard title="Kalan Bakiye" value={money(cur.net)} ratio={change(cur.net, prev.net)} icon={TrendingUp}
          spark={months6.map((m) => m.net)} color="#B97A4E" hint="gelir − gider" />
        <StatCard title="Toplam Birikim" value={money(totalSavings)} ratio={change(totalSavings, savingsPrev)} icon={PiggyBank}
          spark={savingsSpark} color={CHART.savings} hint={`bu ay ${money(cur.savings, { sign: true })}`} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Gelir, gider ve birikim"
          subtitle={view === 'monthly' ? `${splitKey(key).y} yılı aylık görünüm` : 'Yıllara göre toplamlar'}
          action={<Segmented size="sm" value={view} onChange={setView} options={[{ value: 'monthly', label: 'Aylık' }, { value: 'yearly', label: 'Yıllık' }]} />}>
          {data.transactions.length ? <IncomeExpenseChart rows={chartRows} /> : (
            <EmptyState title="Grafiğin seni bekliyor" text="İlk gelir veya giderini eklediğinde burada aylık tablon oluşacak."
              action={<button className="btn-primary" onClick={() => setAddOpen(true)}>İlk kaydını ekle</button>} />
          )}
        </Card>

        <Card title="Bu ayın bütçesi" subtitle={budget ? 'Planına göre durumun' : undefined}
          action={<Link to="/butcem" className="text-xs font-semibold text-burgundy hover:underline">Düzenle</Link>}>
          {budget ? (
            <div className="space-y-4">
              {[
                { label: 'Harcama', value: cur.expense, plan: budget.planned_expense, color: '#C2577A' },
                { label: 'Birikim', value: cur.savings, plan: budget.savings_target, color: CHART.savings },
                { label: 'Gelir', value: cur.income, plan: budget.income_plan, color: CHART.income },
              ].map((r) => (
                <div key={r.label}>
                  <div className="mb-1.5 flex justify-between text-sm">
                    <span className="font-medium">{r.label}</span>
                    <span className="tabular-nums text-muted">{money(r.value, { compact: true })} / {money(r.plan, { compact: true })}</span>
                  </div>
                  <Progress ratio={r.plan ? r.value / r.plan : 0} color={r.color} />
                </div>
              ))}
              <p className="rounded-xl bg-cream px-3 py-2.5 text-xs leading-relaxed text-muted">
                {cur.expense <= budget.planned_expense
                  ? `Planladığın harcamanın ${money(budget.planned_expense - cur.expense)} kadarı hâlâ alanında. ♡`
                  : 'Bu ay kendin için de güzel şeylere yer açtın. Gelecek ay için planını birlikte düzenleyebiliriz ♡'}
              </p>
              <p className="text-xs text-muted">Aktif abonelikler: <span className="font-semibold text-ink">{money(monthlySubscriptionTotal(data))}</span> / ay</p>
            </div>
          ) : (
            <EmptyState icon={<PiggyBank className="h-5 w-5" />} title="Bu ay için bir planın yok"
              text="Küçük bir plan, büyük bir rahatlık sağlar." action={<Link to="/butcem" className="btn-soft">Bütçe oluştur</Link>} />
          )}
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Son işlemler"
          action={<Link to="/islemler" className="inline-flex items-center gap-1 text-xs font-semibold text-burgundy hover:underline">Tüm işlemleri gör <ArrowRight className="h-3 w-3" /></Link>}>
          <TransactionList items={recent} compact empty={
            <EmptyState title="Henüz işlem yok" text="Her kuruşun bir hikâyesi var. İlkini yazmaya ne dersin?"
              action={<button className="btn-primary" onClick={() => setAddOpen(true)}>İşlem ekle</button>} />
          } />
        </Card>

        <Card title="Birikim hedeflerin" action={<Link to="/hedefler" className="text-xs font-semibold text-burgundy hover:underline">Tümü</Link>}>
          {goals.length ? (
            <div className="space-y-5">
              {goals.map((g) => {
                const p = goalProgress(data, g);
                return (
                  <div key={g.id}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-semibold">{g.name}</span>
                      <span className="text-xs font-semibold text-burgundy">%{Math.floor(Math.min(1, p.ratio) * 100)}</span>
                    </div>
                    <Progress ratio={p.ratio} color={g.color} />
                    <p className="mt-1 text-[11px] text-muted">{money(p.saved)} / {money(g.target_amount)}</p>
                  </div>
                );
              })}
              <p className="text-xs text-muted">Birikim yolculuğunda küçük adımlar da önemlidir ♡</p>
            </div>
          ) : (
            <EmptyState icon={<Target className="h-5 w-5" />} title="Bir hayalin mi var?" text="Ona bir isim ver, adım adım yaklaş."
              action={<Link to="/hedefler" className="btn-soft">Hedef oluştur</Link>} />
          )}
        </Card>
      </div>

      {/* Ayın özeti kısa cümle */}
      {cur.count > 0 && (
        <div className={cx('card flex flex-col gap-2 p-5 sm:flex-row sm:items-center sm:justify-between')}>
          <p className="text-sm text-ink/80">
            <Heart className="mr-1.5 inline h-4 w-4 text-burgundy" fill="currentColor" />
            Bu ay {cur.count} işlem kaydettin{cur.byCategory[0]?.category ? `; en çok “${cur.byCategory[0].category.name}” kategorisine yer açtın` : ''}. Takip etmek bile güzel bir başlangıç!
          </p>
          <Link to="/raporlar" className="btn-outline shrink-0">Ayın raporu</Link>
        </div>
      )}
      <p className="sr-only">{monthShortLabel(key)}</p>

      <TransactionFormModal open={addOpen} type="expense" onClose={() => setAddOpen(false)} />
    </div>
  );
}
