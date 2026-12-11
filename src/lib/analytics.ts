import { addMonths, daysInPeriod, periodOf, periodRange, todayISO } from './dates';
import { FREQUENCIES } from './defaults';
import { sum } from './money';
import type { Category, SavingsGoal, Snapshot, SpendingType, Subscription, Transaction } from './types';

/**
 * Birikim tanımı (çift sayımı önler):
 *   birikim hareketi = hedeflere eklenen/çekilen tutarlar (savings_contributions)
 *                    + "Birikim / yatırım" türünde girilmiş ama bir hedefe bağlanmamış giderler
 * Bir gider bir hedefe bağlandığında, tutar yalnızca hedef hareketi olarak sayılır.
 */
/** Aboneliğin belirli bir tarihteki fiyatı (zamlar dikkate alınır). */
export function subscriptionAmountAt(sub: Subscription, date: string) {
  const changes = [...(sub.price_changes ?? [])].sort((a, b) => a.from.localeCompare(b.from));
  if (!changes.length) return sub.amount;
  let price = changes[0].prev;
  for (const c of changes) if (c.from <= date) price = c.amount;
  return price;
}

export function savingsMovements(s: Snapshot) {
  const linked = new Set(s.savings_contributions.map((c) => c.transaction_id).filter(Boolean));
  const fromGoals = s.savings_contributions.map((c) => ({ date: c.date, amount: c.amount }));
  const fromTx = s.transactions
    .filter((t) => t.type === 'expense' && t.spending_type === 'savings' && !linked.has(t.id))
    .map((t) => ({ date: t.date, amount: t.amount }));
  return [...fromGoals, ...fromTx];
}

export function txInRange(txs: Transaction[], start: string, end: string) {
  return txs.filter((t) => t.date >= start && t.date <= end);
}

export interface MonthStats {
  key: string;
  income: number;
  expense: number;
  net: number;
  savings: number;
  savingsRate: number;
  count: number;
  txs: Transaction[];
  byCategory: Array<{ category: Category | null; id: string; amount: number; count: number }>;
  bySpendingType: Record<SpendingType, number>;
  dailyAvg: number;
  topDay: { date: string; amount: number } | null;
  days: number;
}

export function monthStats(s: Snapshot, key: string): MonthStats {
  const startDay = s.settings.month_start_day;
  const { start, end } = periodRange(key, startDay);
  const txs = txInRange(s.transactions, start, end);
  const income = sum(txs.filter((t) => t.type === 'income').map((t) => t.amount));
  const expenses = txs.filter((t) => t.type === 'expense');
  const expense = sum(expenses.map((t) => t.amount));
  const savings = sum(savingsMovements(s).filter((m) => m.date >= start && m.date <= end).map((m) => m.amount));

  const catMap = new Map<string, { amount: number; count: number }>();
  for (const t of expenses) {
    const k = t.category_id ?? 'none';
    const cur = catMap.get(k) ?? { amount: 0, count: 0 };
    catMap.set(k, { amount: cur.amount + t.amount, count: cur.count + 1 });
  }
  const byCategory = [...catMap.entries()]
    .map(([id, v]) => ({ id, category: s.categories.find((c) => c.id === id) ?? null, ...v }))
    .sort((a, b) => b.amount - a.amount);

  const bySpendingType: Record<SpendingType, number> = { essential: 0, discretionary: 0, savings: 0 };
  for (const t of expenses) bySpendingType[t.spending_type ?? 'essential'] += t.amount;

  const dayMap = new Map<string, number>();
  for (const t of expenses) dayMap.set(t.date, (dayMap.get(t.date) ?? 0) + t.amount);
  let topDay: MonthStats['topDay'] = null;
  for (const [date, amount] of dayMap) if (!topDay || amount > topDay.amount) topDay = { date, amount };

  // Devam eden dönemde ortalama, bugüne kadar geçen gün sayısına göre hesaplanır
  const today = todayISO();
  const total = daysInPeriod(key, startDay);
  const elapsed = today >= start && today <= end
    ? Math.round((new Date(today).getTime() - new Date(start).getTime()) / 86400000) + 1
    : total;
  const net = income - expense;

  return {
    key, income, expense, net, savings, txs, byCategory, bySpendingType, topDay,
    savingsRate: income > 0 ? net / income : 0,
    count: txs.length,
    dailyAvg: elapsed > 0 ? Math.round(expense / elapsed) : 0,
    days: total,
  };
}

export function lastMonths(currentKey: string, n: number) {
  return Array.from({ length: n }, (_, i) => addMonths(currentKey, i - n + 1));
}

/** Belirli bir tarihe kadar birikmiş toplam birikim. */
export function totalSavingsUntil(s: Snapshot, endISO?: string) {
  return sum(savingsMovements(s).filter((m) => !endISO || m.date <= endISO).map((m) => m.amount));
}

export function goalProgress(s: Snapshot, g: SavingsGoal) {
  const saved = sum(s.savings_contributions.filter((c) => c.goal_id === g.id).map((c) => c.amount));
  return { saved, ratio: g.target_amount > 0 ? saved / g.target_amount : 0, remaining: Math.max(0, g.target_amount - saved) };
}

export function change(cur: number, prev: number) {
  if (prev === 0) return cur === 0 ? 0 : null;
  return (cur - prev) / Math.abs(prev);
}

export function monthlySubscriptionTotal(s: Snapshot) {
  return sum(s.subscriptions.filter((x) => x.active).map((x) => FREQUENCIES[x.frequency].perMonth(subscriptionAmountAt(x, x.next_payment_date))));
}

export function yearlyTotals(s: Snapshot) {
  const map = new Map<number, { income: number; expense: number; savings: number }>();
  const get = (y: number) => map.get(y) ?? map.set(y, { income: 0, expense: 0, savings: 0 }).get(y)!;
  for (const t of s.transactions) {
    const y = Number(t.date.slice(0, 4));
    get(y)[t.type] += t.amount;
  }
  for (const m of savingsMovements(s)) get(Number(m.date.slice(0, 4))).savings += m.amount;
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([year, v]) => ({ year, ...v }));
}

/** Veri girilen ilk aydan bu aya (ya da ileri tarihli son kayda) kadar olan aylar. */
export function trackedMonths(s: Snapshot) {
  const sd = s.settings.month_start_day;
  const dates = [...s.transactions.map((t) => t.date), ...s.savings_contributions.map((c) => c.date)];
  const now = periodOf(todayISO(), sd);
  if (!dates.length) return [now];
  let first = periodOf(dates.reduce((a, b) => (a < b ? a : b)), sd);
  const lastData = periodOf(dates.reduce((a, b) => (a > b ? a : b)), sd);
  const last = lastData > now ? lastData : now;
  if (first > last) first = last;
  const out: string[] = [];
  for (let k = first; k <= last && out.length < 240; k = addMonths(k, 1)) out.push(k);
  return out;
}

export function currentKey(s: Snapshot) {
  return periodOf(todayISO(), s.settings.month_start_day);
}
