import { addDays, addMonths, addMonthsToDate, monthKey, periodOf, todayISO, toISODate } from './dates';
import type { Category, MonthlyBudget, SavingsContribution, SavingsGoal, Snapshot, Subscription, Transaction } from './types';

/**
 * Yalnızca ilk görünümü göstermek için örnek veri üretir (son 6 ay).
 * Rastgelelik sabit tohumlu olduğundan her seferinde aynı veri oluşur.
 */
export function buildSampleData(categories: Category[], newId: () => string): Omit<Snapshot, 'settings' | 'categories'> {
  let seed = 42;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];
  const cat = (kind: 'income' | 'expense', name: string) => categories.find((c) => c.kind === kind && c.name === name)?.id ?? null;

  const today = todayISO();
  const now = new Date();
  const transactions: Transaction[] = [];
  const base = (p: Partial<Transaction>): Transaction => ({
    id: newId(), type: 'expense', title: '', amount: 0, category_id: null, date: today, payment_method: 'debit_card',
    spending_type: 'essential', description: null, note: null, is_recurring: false, recurring_last_month: null,
    recurrence_source_id: null, occurrence_month: null, subscription_id: null, ...p,
  });

  const firstMonth = monthKey(now.getFullYear(), now.getMonth() - 5);
  const salaryId = newId();
  const salaryByMonth = [30000, 30000, 30000, 30000, 30000, 35000];

  for (let i = 0; i < 6; i++) {
    const mk = addMonths(firstMonth, i);
    const [y, m] = mk.split('-').map(Number);
    const dim = new Date(y, m, 0).getDate();
    const lastDay = i === 5 ? now.getDate() : dim;
    const d = (day: number) => toISODate(new Date(y, m - 1, Math.min(day, lastDay)));

    // Maaş — tekrarlayan gelir: ilk ay kaynak, sonraki aylar kaynaktan üretilmiş kayıtlar
    transactions.push(base({
      id: i === 0 ? salaryId : newId(), type: 'income', title: 'Maaş', amount: salaryByMonth[i] * 100,
      category_id: cat('income', 'Maaş'), date: d(1), payment_method: 'transfer', spending_type: null,
      is_recurring: i === 0, recurring_last_month: i === 0 ? periodOf(today, 1) : null,
      recurrence_source_id: i === 0 ? null : salaryId, occurrence_month: i === 0 ? null : mk,
    }));
    if (i % 2 === 1 && lastDay >= 18) {
      transactions.push(base({ type: 'income', title: pick(['Logo tasarımı', 'Web sitesi metni', 'Sosyal medya görselleri']), amount: Math.round(2000 + rnd() * 3000) * 100,
        category_id: cat('income', 'Freelance'), date: d(18), payment_method: 'transfer', spending_type: null }));
    }

    const lines: Array<[string, string, number, number, 'essential' | 'discretionary' | 'savings', string?]> = [
      ['Kira payı', 'Ev & Yaşam', 5, 6500, 'essential'],
      ['Elektrik & internet', 'Ev & Yaşam', 12, 950 + Math.round(rnd() * 200), 'essential'],
      ['Haftalık market', 'Market', 3, 1100 + Math.round(rnd() * 400), 'essential'],
      ['Haftalık market', 'Market', 10, 900 + Math.round(rnd() * 400), 'essential'],
      ['Haftalık market', 'Market', 17, 1000 + Math.round(rnd() * 400), 'essential'],
      ['Haftalık market', 'Market', 24, 950 + Math.round(rnd() * 400), 'essential'],
      ['İstanbulkart dolum', 'Ulaşım', 2, 600, 'essential'],
      ['İstanbulkart dolum', 'Ulaşım', 16, 600, 'essential'],
      ['Sabah kahvesi', 'Kahve', 6, 145, 'discretionary'],
      ['Arkadaşlarla kahve', 'Kahve', 13, 260, 'discretionary', 'Uzun zamandır görüşemediğimiz arkadaşlarla buluştuk ♡'],
      ['Sabah kahvesi', 'Kahve', 20, 150, 'discretionary'],
      ['Akşam yemeği', 'Yeme & İçme', 8, 850 + Math.round(rnd() * 500), 'discretionary'],
      ['Öğle yemeği', 'Yeme & İçme', 15, 320 + Math.round(rnd() * 120), 'essential'],
      ['Brunch', 'Yeme & İçme', 22, 640, 'discretionary'],
      [pick(['Yeni elbise', 'Kazak', 'Çanta', 'Ayakkabı']), 'Giyim & Alışveriş', 9, 1200 + Math.round(rnd() * 1400), 'discretionary', 'Bugün kendime çok istediğim elbiseyi aldım. ♡'],
      [pick(['Cilt bakım serumu', 'Ruj & far', 'Parfüm']), 'Kozmetik & Bakım', 11, 500 + Math.round(rnd() * 900), 'discretionary'],
      ['Kuaför', 'Kişisel Bakım', 19, 750, 'discretionary'],
      ['Sinema', 'Eğlence', 21, 380, 'discretionary'],
      ['Eczane', 'Sağlık', 14, 220 + Math.round(rnd() * 200), 'essential'],
      ['Acil durum fonuna aktarım', 'Diğer', 2, 2000, 'savings'],
    ];
    if (i === 2) lines.push(['Online tasarım kursu', 'Eğitim', 7, 1800, 'discretionary']);
    if (i === 4) lines.push(['Doğum günü hediyesi', 'Hediyeler', 23, 1450, 'discretionary', 'Annem için küçük bir sürpriz ♡']);
    if (i === 3) lines.push(['Kulaklık', 'Teknoloji', 25, 2400, 'discretionary']);

    for (const [title, catName, day, amount, st, note] of lines) {
      if (day > lastDay) continue;
      transactions.push(base({
        title, amount: amount * 100, category_id: cat('expense', catName), date: d(day), spending_type: st,
        payment_method: st === 'essential' && catName === 'Ev & Yaşam' ? 'transfer' : pick(['credit_card', 'debit_card', 'credit_card', 'cash']),
        note: note ?? null,
      }));
    }
  }

  // Abonelikler
  const subs: Subscription[] = [
    ['Spotify', 99, 'monthly', 4, '#91A995'],
    ['Netflix', 229, 'monthly', 12, '#800F35'],
    ['iCloud', 40, 'monthly', 20, '#6F8FAF'],
    ['YouTube Premium', 80, 'monthly', 27, '#C2577A'],
    ['Spor salonu', 4800, 'yearly', 15, '#E9B68D'],
  ].map(([name, amount, frequency, day, color]) => {
    const start = toISODate(new Date(now.getFullYear(), now.getMonth() - 5, day as number));
    let next = start;
    const step = frequency === 'yearly' ? 12 : 1;
    while (next < today) next = addMonthsToDate(next, step, day as number);
    return {
      id: newId(), name: name as string, amount: (amount as number) * 100, frequency: frequency as Subscription['frequency'],
      start_date: start, next_payment_date: next, active: true, category_id: cat('expense', 'Abonelikler'),
      payment_method: 'credit_card', color: color as string,
    };
  });

  // Birikim hedefleri ve hareketleri
  const goals: SavingsGoal[] = [];
  const contributions: SavingsContribution[] = [];
  const addGoal = (name: string, target: number, monthsAhead: number, color: string, description: string | null, deposits: number[]) => {
    const g: SavingsGoal = {
      id: newId(), name, target_amount: target * 100, target_date: addMonthsToDate(today, monthsAhead), description,
      image_url: null, color, completed_at: null,
    };
    goals.push(g);
    deposits.forEach((amt, i) => contributions.push({
      id: newId(), goal_id: g.id, amount: amt * 100, date: addDays(addMonthsToDate(firstMonth + '-01', i), 4), note: null, transaction_id: null,
    }));
  };
  addGoal('Hayalimdeki Laptop ♡', 50000, 8, '#800F35', 'Tasarım işleri için güçlü bir bilgisayar', [4000, 3000, 3500, 2500, 3000, 2000]);
  addGoal('Yaz tatili', 25000, 6, '#E9B68D', 'Ege kıyılarında bir hafta', [2500, 2000, 3000, 1500]);
  addGoal('Yeni telefon', 30000, 10, '#C2577A', null, [1500, 1500, 1000]);

  // Acil durum fonu: "Birikim / yatırım" olarak girilen giderleri hedefe bağla (çift sayım olmaz)
  const emergency: SavingsGoal = {
    id: newId(), name: 'Acil durum fonu', target_amount: 60000 * 100, target_date: null,
    description: 'Gönül rahatlığı için 3 aylık gider kadar', image_url: null, color: '#91A995', completed_at: null,
  };
  goals.push(emergency);
  for (const t of transactions) {
    if (t.spending_type === 'savings') {
      contributions.push({ id: newId(), goal_id: emergency.id, amount: t.amount, date: t.date, note: null, transaction_id: t.id });
    }
  }

  // Bütçeler: bu ay ve geçen ay
  const cur = periodOf(today, 1);
  const limits = (names: Array<[string, number]>) =>
    Object.fromEntries(names.map(([n, a]) => [cat('expense', n), a * 100]).filter(([id]) => id)) as Record<string, number>;
  const budgetLimits = limits([
    ['Giyim & Alışveriş', 3000], ['Kozmetik & Bakım', 1500], ['Yeme & İçme', 2000], ['Ulaşım', 1500],
    ['Market', 4500], ['Kahve', 600], ['Eğlence', 800], ['Diğer', 2000],
  ]);
  const budgets: MonthlyBudget[] = [
    { id: newId(), month: cur, income_plan: 35000_00, planned_expense: 20000_00, savings_target: 10000_00, category_limits: budgetLimits },
    { id: newId(), month: addMonths(cur, -1), income_plan: 30000_00, planned_expense: 20000_00, savings_target: 8000_00, category_limits: budgetLimits },
  ];

  return { transactions, subscriptions: subs, savings_goals: goals, savings_contributions: contributions, monthly_budgets: budgets, installments: [], debts: [], wishlist: [] };
}
