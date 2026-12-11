import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BarChart3, Star, ChevronLeft, ChevronRight, Heart, PiggyBank, Receipt, Sparkle, Target, TrendingUp, Wallet } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { change, currentKey, goalProgress, monthStats, totalSavingsUntil, trackedMonths, yearlyTotals, monthlySubscriptionTotal } from '../lib/analytics';
import { addMonths, formatDateLong, monthLabel, monthShortLabel, periodRange, todayISO, MONTHS, MONTHS_SHORT, splitKey } from '../lib/dates';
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
    <div className="card card-hover relative overflow-hidden p-5" style={{ background: `linear-gradient(160deg, ${color}0f, rgb(var(--surface)) 50%)` }}>
      <Heart className="absolute -right-3 -top-3 h-16 w-16 rotate-12 opacity-[.05]" style={{ color }} fill="currentColor" />
      <div className="relative flex items-start justify-between">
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

  const nowKey = currentKey(data);
  const tracked = useMemo(() => trackedMonths(data), [data]);
  const [picked, setPicked] = useState<string | null>(null);
  const key = picked && tracked.includes(picked) ? picked : nowKey;
  const isNow = key === nowKey;
  const thisLabel = isNow ? 'bu ay' : monthLabel(key);
  const cur = useMemo(() => monthStats(data, key), [data, key]);
  const prev = useMemo(() => monthStats(data, addMonths(key, -1)), [data, key]);
  const trackedStats = useMemo(() => tracked.map((k) => monthStats(data, k)), [data, tracked]);
  // Küçük grafikler: seçilen aya kadar girilen aylar
  const months6 = trackedStats.filter((m) => m.key <= key).slice(-6);
  const keyIdx = tracked.indexOf(key);

  const startDay = data.settings.month_start_day;
  const totalSavings = totalSavingsUntil(data);
  const prevEnd = periodRange(addMonths(key, -1), startDay).end;
  const savingsPrev = totalSavingsUntil(data, prevEnd);
  const totalSavingsAt = totalSavingsUntil(data, periodRange(key, startDay).end);
  const savingsSpark = months6.map((m) => totalSavingsUntil(data, periodRange(m.key, startDay).end));

  const chartRows = useMemo(() => {
    if (view === 'yearly') return yearlyTotals(data).map((y) => ({ label: String(y.year), ...y }));
    // Yalnızca veri girdiğin aylar
    const multiYear = new Set(tracked.map((k) => k.slice(0, 4))).size > 1;
    return trackedStats.map((s) => ({
      label: multiYear ? monthShortLabel(s.key) : MONTHS_SHORT[splitKey(s.key).m0],
      income: s.income, expense: s.expense, savings: s.savings,
    }));
  }, [data, view, tracked, trackedStats]);

  const message = MOTIVATION[new Date().getDate() % MOTIVATION.length];
  const recent = useMemo(() => [...(isNow ? data.transactions : cur.txs)].sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? '')).slice(0, 5), [data.transactions, cur.txs, isNow]);
  const goals = data.savings_goals.filter((g) => !g.completed_at).slice(0, 3);
  const budget = data.monthly_budgets.find((b) => b.month === key);
  const name = data.settings.display_name;

  return (
    <div className="space-y-6">
      {/* Karşılama */}
      <section className="relative overflow-hidden rounded-3xl border border-soft bg-gradient-to-br from-blush via-cream to-surface p-6 shadow-soft sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-burgundy/[.06] blur-2xl" />
        <div className="pointer-events-none absolute -bottom-24 right-40 h-52 w-52 rounded-full bg-soft/70 blur-2xl" />
        <Sparkle className="absolute right-8 top-6 h-5 w-5 animate-drift text-burgundy/30" fill="currentColor" />
        <Sparkle className="absolute right-28 top-16 h-3 w-3 animate-drift text-burgundy/25 [animation-delay:1.2s]" fill="currentColor" />
        <Heart className="absolute bottom-6 right-12 h-9 w-9 animate-heartbeat text-soft" fill="currentColor" />
        <Heart className="absolute bottom-16 right-32 h-4 w-4 animate-drift text-burgundy/20 [animation-delay:.6s]" fill="currentColor" />
        <Star className="absolute right-48 top-9 hidden h-3.5 w-3.5 animate-drift text-peach/80 [animation-delay:2s] sm:block" fill="currentColor" />
        <p className="text-sm font-medium text-muted">{formatDateLong(todayISO())}</p>
        <h1 className="mt-2 text-2xl font-bold sm:text-3xl">
          <span className="text-gradient">Merhaba{name ? `, ${name}` : ''}!</span> <span className="text-ink">Bugün paranı nasıl yönetiyoruz?</span> <span className="text-burgundy">♡</span>
        </h1>
        <p className="mt-2 max-w-xl text-sm text-ink/70 sm:text-base">{message}</p>
      </section>

      {/* Ay seçimi: veri girdiğin aylar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold">{monthLabel(key)} özeti</h2>
          <p className="text-xs text-muted">{isNow ? 'Devam eden ay' : 'Geçmiş bir ayı inceliyorsun'} · bir aya dokunarak o ayın tablosunu gör</p>
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
          <button className="icon-btn h-8 w-8" disabled={keyIdx <= 0} onClick={() => setPicked(tracked[keyIdx - 1])} aria-label="Önceki ay"><ChevronLeft className="h-4 w-4" /></button>
          <div className="scrollbar-thin flex max-w-[70vw] gap-1 overflow-x-auto">
            {tracked.map((k) => (
              <button key={k} onClick={() => setPicked(k)}
                className={cx('whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition', k === key ? 'bg-burgundy text-white shadow-sm [[data-theme=dark]_&]:text-canvas' : 'text-muted hover:bg-blush hover:text-burgundy')}>
                {tracked.length > 6 ? monthShortLabel(k) : MONTHS[splitKey(k).m0]}
              </button>
            ))}
          </div>
          <button className="icon-btn h-8 w-8" disabled={keyIdx >= tracked.length - 1} onClick={() => setPicked(tracked[keyIdx + 1])} aria-label="Sonraki ay"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>

      {/* Özet kartları */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard title="Toplam Gelir" value={money(cur.income)} ratio={change(cur.income, prev.income)} icon={Wallet}
          spark={months6.map((m) => m.income)} color={CHART.income} hint={`${thisLabel} · önceki aya göre`} />
        <StatCard title="Toplam Gider" value={money(cur.expense)} ratio={change(cur.expense, prev.expense)} invert icon={Receipt}
          spark={months6.map((m) => m.expense)} color={CHART.expense} hint={`${thisLabel} · önceki aya göre`} />
        <StatCard title="Kalan Bakiye" value={money(cur.net)} ratio={change(cur.net, prev.net)} icon={TrendingUp}
          spark={months6.map((m) => m.net)} color="#800F35" hint="gelir − gider" />
        <StatCard title="Toplam Birikim" value={money(isNow ? totalSavings : totalSavingsAt)} ratio={change(isNow ? totalSavings : totalSavingsAt, savingsPrev)} icon={PiggyBank}
          spark={savingsSpark} color={CHART.savings} hint={`${thisLabel} ${money(cur.savings, { sign: true })}`} />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2" title="Gelir, gider ve birikim"
          subtitle={view === 'monthly' ? `Veri girdiğin ${tracked.length} ay · bir aya tıklayarak seç` : 'Yıllara göre toplamlar'}
          action={<Segmented size="sm" value={view} onChange={setView} options={[{ value: 'monthly', label: 'Aylık' }, { value: 'yearly', label: 'Yıllık' }]} />}>
          {data.transactions.length ? <IncomeExpenseChart rows={chartRows} activeIndex={view === 'monthly' ? keyIdx : undefined} onSelect={view === 'monthly' ? (i) => setPicked(tracked[i]) : undefined} /> : (
            <EmptyState title="Grafiğin seni bekliyor" text="İlk gelir veya giderini eklediğinde burada aylık tablon oluşacak."
              action={<button className="btn-primary" onClick={() => setAddOpen(true)}>İlk kaydını ekle</button>} />
          )}
        </Card>

        <Card title={isNow ? 'Bu ayın bütçesi' : `${monthLabel(key)} bütçesi`} subtitle={budget ? 'Planına göre durumun' : undefined}
          action={<Link to="/butcem" className="text-xs font-semibold text-burgundy hover:underline">Düzenle</Link>}>
          {budget ? (
            <div className="space-y-4">
              {[
                { label: 'Harcama', value: cur.expense, plan: budget.planned_expense, color: CHART.expense },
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
            <EmptyState icon={<PiggyBank className="h-5 w-5" />} title={isNow ? 'Bu ay için bir planın yok' : 'Bu ay için plan yapılmamış'}
              text="Küçük bir plan, büyük bir rahatlık sağlar." action={<Link to="/butcem" className="btn-soft">Bütçe oluştur</Link>} />
          )}
        </Card>
      </div>

      <PeriodAnalysis stats={trackedStats} />

      <div className="grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2" title={isNow ? 'Son işlemler' : `${monthLabel(key)} işlemleri`}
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
            {isNow ? 'Bu ay' : `${monthLabel(key)} ayında`} {cur.count} işlem kaydettin{cur.byCategory[0]?.category ? `; en çok “${cur.byCategory[0].category.name}” kategorisine yer açtın` : ''}. Takip etmek bile güzel bir başlangıç!
          </p>
          <Link to="/raporlar" className="btn-outline shrink-0">Ayın raporu</Link>
        </div>
      )}

      <TransactionFormModal open={addOpen} type="expense" onClose={() => setAddOpen(false)} />
    </div>
  );
}

/** Veri girilen ayların toplu analizi (ör. Eylül–Aralık). */
function PeriodAnalysis({ stats }: { stats: ReturnType<typeof monthStats>[] }) {
  const money = useMoney();
  const withData = stats.filter((m) => m.count > 0);
  if (withData.length < 2) return null;
  const n = withData.length;
  const income = withData.reduce((a, m) => a + m.income, 0);
  const expense = withData.reduce((a, m) => a + m.expense, 0);
  const net = income - expense;
  const rate = income > 0 ? net / income : 0;
  const byExpense = [...withData].sort((a, b) => b.expense - a.expense);
  const cats = new Map<string, { name: string; amount: number }>();
  for (const m of withData) for (const c of m.byCategory) {
    const cur = cats.get(c.id) ?? { name: c.category?.name ?? 'Kategorisiz', amount: 0 };
    cats.set(c.id, { ...cur, amount: cur.amount + c.amount });
  }
  const topCats = [...cats.values()].sort((a, b) => b.amount - a.amount).slice(0, 3);
  const span = `${monthLabel(withData[0].key)} – ${monthLabel(withData[n - 1].key)}`;
  const items = [
    { label: 'Toplam gelir', value: money(income), sub: `aylık ort. ${money(Math.round(income / n))}` },
    { label: 'Toplam gider', value: money(expense), sub: `aylık ort. ${money(Math.round(expense / n))}` },
    { label: 'Kalan', value: money(net), sub: `gelirinin %${Math.round(rate * 100)}’i` },
    { label: 'En yoğun ay', value: monthLabel(byExpense[0].key), sub: `${money(byExpense[0].expense)} harcama` },
    { label: 'En sakin ay', value: monthLabel(byExpense[n - 1].key), sub: `${money(byExpense[n - 1].expense)} harcama` },
  ];
  return (
    <Card title={<span className="flex items-center gap-2"><BarChart3 className="h-4 w-4 text-burgundy" />Girdiğin {n} ayın analizi</span>} subtitle={span}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {items.map((it) => (
          <div key={it.label} className="rounded-2xl bg-cream px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{it.label}</p>
            <p className="mt-1 font-display text-lg font-bold tabular-nums">{it.value}</p>
            <p className="text-xs text-muted">{it.sub}</p>
          </div>
        ))}
      </div>
      {topCats.length > 0 && (
        <div className="mt-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">Bu dönemde en çok yer açtığın kategoriler</p>
          <div className="space-y-2">
            {topCats.map((c) => (
              <div key={c.name}>
                <div className="mb-1 flex justify-between text-sm"><span className="font-medium">{c.name}</span><span className="tabular-nums text-muted">{money(c.amount)} · %{expense ? Math.round((c.amount / expense) * 100) : 0}</span></div>
                <Progress ratio={expense ? c.amount / expense : 0} color={CHART.expense} />
              </div>
            ))}
          </div>
        </div>
      )}
      <p className="mt-4 text-xs text-muted">
        {n} aydır gelir ve giderlerini takip ediyorsun; ortalama her ay {money(Math.round(net / n))} {net >= 0 ? 'kenara kalıyor' : 'gelirini aşan harcama oluyor; küçük bir bütçe planı dengelemene yardımcı olabilir'}. ♡
      </p>
    </Card>
  );
}
