import { useMemo } from 'react';
import { CalendarDays, PiggyBank, Repeat, Target, type LucideIcon } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { addMonths, diffDays, formatDate, monthLabel, periodRange, todayISO } from '../lib/dates';
import { currentKey, goalProgress, monthStats } from '../lib/analytics';
import { formatMoney } from '../lib/money';

export interface Notice { id: string; text: string; to: string; icon: LucideIcon }

/** Kullanıcının bildirim tercihlerine göre nazik hatırlatmalar üretir. */
export function useNotifications(): Notice[] {
  const { data } = useFinance();
  return useMemo(() => {
    const out: Notice[] = [];
    const prefs = data.settings.notifications;
    const today = todayISO();
    const cur = data.settings.currency;

    if (prefs.subscriptions) {
      for (const s of data.subscriptions) {
        if (!s.active) continue;
        const d = diffDays(s.next_payment_date, today);
        if (d < 0) out.push({ id: 'sub-late-' + s.id, icon: Repeat, to: '/abonelikler', text: `${s.name} ödemesi ${formatDate(s.next_payment_date)} tarihindeydi. Ödendi olarak işaretleyebilirsin.` });
        else if (d <= 3) out.push({ id: 'sub-' + s.id, icon: Repeat, to: '/abonelikler', text: `${s.name} ödemesi ${d === 0 ? 'bugün' : `${d} gün sonra`}: ${formatMoney(s.amount, cur)}` });
      }
    }

    const key = currentKey(data);
    if (prefs.budget) {
      const budget = data.monthly_budgets.find((b) => b.month === key);
      if (budget) {
        const stats = monthStats(data, key);
        for (const [catId, limit] of Object.entries(budget.category_limits)) {
          if (!limit) continue;
          const spent = stats.byCategory.find((c) => c.id === catId)?.amount ?? 0;
          const cat = data.categories.find((c) => c.id === catId);
          if (!cat) continue;
          if (spent > limit) out.push({ id: 'bud-over-' + catId, icon: PiggyBank, to: '/butcem', text: `${cat.name} için planladığından biraz fazlasını kullandın. Bütçeni birlikte düzenleyebiliriz ♡` });
          else if (spent >= limit * 0.85) out.push({ id: 'bud-' + catId, icon: PiggyBank, to: '/butcem', text: `${cat.name} bütçenin %${Math.round((spent / limit) * 100)}'ini kullandın.` });
        }
      }
    }

    if (prefs.goals) {
      for (const g of data.savings_goals) {
        if (g.completed_at || !g.target_date) continue;
        const days = diffDays(g.target_date, today);
        const { ratio } = goalProgress(data, g);
        if (days >= 0 && days <= 30 && ratio < 1) out.push({ id: 'goal-' + g.id, icon: Target, to: '/hedefler', text: `“${g.name}” hedef tarihine ${days} gün kaldı. Hedefine biraz daha yaklaşmak ister misin?` });
      }
    }

    if (prefs.monthlySummary) {
      const { start } = periodRange(key, data.settings.month_start_day);
      if (diffDays(today, start) <= 4) {
        const prev = addMonths(key, -1);
        if (monthStats(data, prev).count > 0) out.push({ id: 'summary-' + prev, icon: CalendarDays, to: `/raporlar?ay=${prev}`, text: `${monthLabel(prev)} finansal özetin hazır ♡` });
      }
    }
    return out;
  }, [data]);
}
