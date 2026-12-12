import { addDays, addMonthsToDate, diffDays, monthKey, parseISO, todayISO, toISODate } from './dates';
import { sum } from './money';
import { goalProgress, savingsMovements } from './analytics';
import type { Category, Installment, PaymentCard, Snapshot, Transaction, TxType } from './types';

/* ───────────────────────────── Taksitler ───────────────────────────── */

/** k. taksitin (0'dan başlar) tutarı: kuruş artığı ilk taksite eklenir, toplam birebir tutar. */
export function installmentAmount(ins: Pick<Installment, 'total_amount' | 'count'>, k: number) {
  const base = Math.floor(ins.total_amount / ins.count);
  return k === 0 ? ins.total_amount - base * (ins.count - 1) : base;
}

export function installmentDueDate(ins: Pick<Installment, 'first_date'>, k: number) {
  return addMonthsToDate(ins.first_date, k, parseISO(ins.first_date).getDate());
}

export function installmentStatus(_s: Snapshot, ins: Installment) {
  const paid = Math.min(ins.count, ins.paid_count ?? 0);
  const paidAmount = sum(Array.from({ length: paid }, (_, k) => installmentAmount(ins, k)));
  const next = paid < ins.count ? { no: paid + 1, date: installmentDueDate(ins, paid), amount: installmentAmount(ins, paid) } : null;
  return { paid, remainingCount: ins.count - paid, paidAmount, remaining: ins.total_amount - paidAmount, next, done: paid >= ins.count };
}

/* ───────────────────────────── Kartlar ───────────────────────────── */

/** Ayın belirli günü (kısa aylarda son güne çekilir). */
function dayOfMonth(y: number, m0: number, day: number) {
  const last = new Date(y, m0 + 1, 0).getDate();
  return toISODate(new Date(y, m0, Math.min(day, last)));
}

/** Bugünden sonraki (bugün dahil) ilk "day" günü. */
export function nextDay(day: number, from = todayISO()) {
  const d = parseISO(from);
  const thisMonth = dayOfMonth(d.getFullYear(), d.getMonth(), day);
  return thisMonth >= from ? thisMonth : dayOfMonth(d.getFullYear(), d.getMonth() + 1, day);
}

/** Verilen tarihten önceki (dahil değil) son "day" günü. */
function prevDay(day: number, before: string) {
  const d = parseISO(before);
  const thisMonth = dayOfMonth(d.getFullYear(), d.getMonth(), day);
  return thisMonth < before ? thisMonth : dayOfMonth(d.getFullYear(), d.getMonth() - 1, day);
}

export interface CardSummary {
  card: PaymentCard;
  monthSpend: number;
  monthCount: number;
  txs: Transaction[];
  /** Kredi kartı ve kesim günü girilmişse */
  statement?: {
    periodStart: string; nextCut: string; periodSpend: number;
    lastCut: string; lastStatement: number; dueDate: string | null; daysToDue: number | null;
  };
  /** Kalan (henüz giderlere düşmemiş) taksitlerin toplamı */
  futureInstallments: number;
  activeInstallments: Installment[];
  /** Limit doluluğu: dönem içi + ödenmemiş ekstre + gelecek taksitler */
  used?: number;
}

export function cardSummary(s: Snapshot, card: PaymentCard): CardSummary {
  const today = todayISO();
  const txs = s.transactions.filter((t) => t.card_id === card.id && t.type === 'expense').sort((a, b) => b.date.localeCompare(a.date));
  const ym = today.slice(0, 7);
  const month = txs.filter((t) => t.date.startsWith(ym));
  const activeInstallments = s.installments.filter((i) => i.card_id === card.id && (i.paid_count ?? 0) < i.count);
  const futureInstallments = sum(activeInstallments.map((i) => installmentStatus(s, i).remaining));
  const out: CardSummary = { card, monthSpend: sum(month.map((t) => t.amount)), monthCount: month.length, txs, futureInstallments, activeInstallments };

  if (card.kind === 'credit_card' && card.statement_day) {
    const nextCut = nextDay(card.statement_day, today);
    const lastCut = prevDay(card.statement_day, nextCut);
    const prevCut = prevDay(card.statement_day, lastCut);
    const between = (a: string, b: string) => sum(txs.filter((t) => t.date > a && t.date <= b).map((t) => t.amount));
    const periodSpend = between(lastCut, nextCut);
    const lastStatement = between(prevCut, lastCut);
    let dueDate: string | null = null;
    if (card.due_day) {
      dueDate = nextDay(card.due_day, addDays(lastCut, 1));
    }
    const daysToDue = dueDate ? diffDays(dueDate, today) : null;
    out.statement = { periodStart: addDays(lastCut, 1), nextCut, periodSpend, lastCut, lastStatement, dueDate, daysToDue };
    const unpaidStatement = daysToDue != null && daysToDue >= 0 ? lastStatement : 0;
    out.used = periodSpend + unpaidStatement + futureInstallments;
  }
  return out;
}

/* ─────────────────────── Harcamasız günler ve seriler ─────────────────────── */

/** Kayıt tutmaya başladığın günden bugüne, hiç gider olmayan günler. */
export function noSpendDays(s: Snapshot, from?: string, to = todayISO()) {
  const first = s.transactions.reduce<string | null>((a, t) => (!a || t.date < a ? t.date : a), null);
  if (!first) return [] as string[];
  const start = from && from > first ? from : first;
  const end = to > todayISO() ? todayISO() : to;
  const spent = new Set(s.transactions.filter((t) => t.type === 'expense').map((t) => t.date));
  const out: string[] = [];
  for (let d = start; d <= end && out.length < 4000; d = addDays(d, 1)) if (!spent.has(d)) out.push(d);
  return out;
}

/** Bir işlemin girildiği gün (yoksa işlem tarihi). */
const enteredOn = (t: Transaction) => (t.created_at ? toISODate(new Date(t.created_at)) : t.date);

/** Kayıt serisi: bugün (ya da dün) dahil üst üste kayıt girilen gün sayısı. */
export function loggingStreak(s: Snapshot) {
  const days = new Set(s.transactions.filter((t) => !t.subscription_id && !t.recurrence_source_id && !t.installment_id).flatMap((t) => [enteredOn(t), t.date]));
  const today = todayISO();
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d) && n < 4000) { n++; d = addDays(d, -1); }
  return { current: n, today: days.has(today) };
}

/** En uzun harcamasız gün serisi ve şu anki seri. */
export function noSpendStreaks(s: Snapshot) {
  const days = noSpendDays(s);
  let best = 0, run = 0, prev: string | null = null;
  for (const d of days) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  const today = todayISO();
  const set = new Set(days);
  let cur = 0;
  for (let d = set.has(today) ? today : addDays(today, -1); set.has(d); d = addDays(d, -1)) cur++;
  return { best, current: cur, total: days.length };
}

/* ───────────────────────────── Rozetler ───────────────────────────── */

export interface Badge {
  id: string;
  icon: string; // lucide ikon adı (Badges sayfası eşler)
  title: string;
  text: string;
  done: boolean;
  /** 0–1 arası ilerleme (kilitli rozetlerde) */
  progress: number;
  hint: string;
}

export function computeBadges(s: Snapshot): Badge[] {
  const manual = s.transactions.filter((t) => !t.subscription_id && !t.recurrence_source_id && !t.installment_id);
  const n = manual.length;
  const months = new Set(s.transactions.map((t) => t.date.slice(0, 7))).size;
  const streak = loggingStreak(s).current;
  const ns = noSpendStreaks(s);
  const ym = todayISO().slice(0, 7);
  const nsThisMonth = noSpendDays(s, `${ym}-01`).length;
  const savings = sum(savingsMovements(s).map((m) => m.amount));
  const goalsDone = s.savings_goals.filter((g) => g.completed_at || goalProgress(s, g).ratio >= 1).length;
  const budgetKept = s.monthly_budgets.filter((b) => {
    if (b.month >= ym || !b.planned_expense) return false;
    const exp = sum(s.transactions.filter((t) => t.type === 'expense' && t.date.startsWith(b.month)).map((t) => t.amount));
    return exp <= b.planned_expense;
  }).length;
  const notes = manual.filter((t) => t.note).length;
  const receipts = s.transactions.filter((t) => t.receipt_url).length;
  const settled = s.debts.filter((d) => d.settled_at).length;
  const bought = s.wishlist.filter((w) => w.purchased_at).length;
  const cards = (s.settings.cards ?? []).length;

  const b = (id: string, icon: string, title: string, text: string, value: number, target: number, hint: string): Badge =>
    ({ id, icon, title, text, done: value >= target, progress: Math.min(1, target ? value / target : 1), hint });

  return [
    b('first', 'Sparkles', 'İlk adım', 'İlk kaydını girdin. Her yolculuk tek adımla başlar ♡', n, 1, 'İlk gelirini ya da harcamanı ekle'),
    b('tx10', 'NotebookPen', 'Düzenli kalem', '10 kayıt girdin.', n, 10, `${n}/10 kayıt`),
    b('tx50', 'BookHeart', 'Finans günlükçüsü', '50 kayıt girdin.', n, 50, `${n}/50 kayıt`),
    b('tx200', 'Crown', 'Kayıt kraliçesi', '200 kayıt girdin.', n, 200, `${n}/200 kayıt`),
    b('streak3', 'Flame', '3 günlük seri', 'Üç gün üst üste kayıt girdin.', streak, 3, `Şu anki seri: ${streak} gün`),
    b('streak7', 'Flame', 'Bir haftalık seri', 'Yedi gün üst üste kayıt girdin.', streak, 7, `Şu anki seri: ${streak} gün`),
    b('nospend1', 'Leaf', 'Sakin bir gün', 'Hiç harcama yapmadığın bir gün oldu.', ns.total, 1, 'Harcamasız bir gün geçir'),
    b('nospend5', 'Leaf', 'Sakin ay', 'Bu ay 5 harcamasız gün.', nsThisMonth, 5, `Bu ay ${nsThisMonth}/5 gün`),
    b('nospendrun', 'Moon', 'Üç sakin gün', 'Üst üste 3 gün harcama yapmadın.', ns.best, 3, `En uzun seri: ${ns.best} gün`),
    b('months3', 'CalendarHeart', 'Üç aylık yolculuk', '3 ayı kayıt altına aldın.', months, 3, `${months}/3 ay`),
    b('months6', 'CalendarHeart', 'Yarım yıl', '6 ayı kayıt altına aldın.', months, 6, `${months}/6 ay`),
    b('budget', 'PiggyBank', 'Planlı', 'İlk aylık bütçeni oluşturdun.', s.monthly_budgets.length, 1, 'Bütçem sayfasından bir plan yap'),
    b('budgetkept', 'ShieldCheck', 'Plana sadık', 'Bir ayı planladığın gider içinde kapattın.', budgetKept, 1, 'Bir ayı bütçen içinde tamamla'),
    b('goal', 'Target', 'Hayalini adlandırdın', 'İlk birikim hedefini oluşturdun.', s.savings_goals.length, 1, 'Bir birikim hedefi oluştur'),
    b('goaldone', 'Trophy', 'Başardın!', 'Bir birikim hedefini tamamladın.', goalsDone, 1, 'Bir hedefini tamamla'),
    b('save10k', 'Gem', 'İlk 10.000 ₺', 'Toplam birikimin 10.000 ₺’ye ulaştı.', savings, 1_000_000, `${Math.floor(savings / 100).toLocaleString('tr-TR')} / 10.000 ₺`),
    b('notes', 'Heart', 'Kalpten notlar', '5 harcamana günlük notu düştün.', notes, 5, `${notes}/5 not`),
    b('receipt', 'Receipt', 'Fiş arşivi', 'Bir harcamana fiş fotoğrafı ekledin.', receipts, 1, 'Bir harcamaya fiş ekle'),
    b('cards', 'CreditCard', 'Kartlar hazır', 'Kartlarını ekledin.', cards, 1, 'Kartlarım sayfasından kart ekle'),
    b('debt', 'HandHeart', 'Hesap kapandı', 'Bir borç ya da alacağı kapattın.', settled, 1, 'Borç / alacak defterinde bir kaydı kapat'),
    b('wish', 'Gift', 'Dilek gerçek oldu', 'Dilek listendeki bir şeyi aldın.', bought, 1, 'Dilek listendeki bir şeyi “Aldım” olarak işaretle'),
  ];
}

/* ───────────────────────────── Yılın özeti ───────────────────────────── */

export function dataYears(s: Snapshot) {
  return [...new Set(s.transactions.map((t) => Number(t.date.slice(0, 4))))].sort((a, b) => b - a);
}

export function yearSummary(s: Snapshot, year: number) {
  const y = String(year);
  const txs = s.transactions.filter((t) => t.date.startsWith(y));
  const exp = txs.filter((t) => t.type === 'expense');
  const income = sum(txs.filter((t) => t.type === 'income').map((t) => t.amount));
  const expense = sum(exp.map((t) => t.amount));
  const catTotals = new Map<string, number>();
  for (const t of exp) catTotals.set(t.category_id ?? '', (catTotals.get(t.category_id ?? '') ?? 0) + t.amount);
  const cats = [...catTotals.entries()].sort((a, b) => b[1] - a[1])
    .map(([id, amount]) => ({ category: s.categories.find((c) => c.id === id) ?? null, amount }));
  const months = Array.from({ length: 12 }, (_, m) => {
    const k = monthKey(year, m);
    const list = txs.filter((t) => t.date.startsWith(k));
    return { key: k, m, count: list.length, expense: sum(list.filter((t) => t.type === 'expense').map((t) => t.amount)), income: sum(list.filter((t) => t.type === 'income').map((t) => t.amount)) };
  });
  const active = months.filter((m) => m.count > 0);
  const calmest = [...active].sort((a, b) => a.expense - b.expense)[0] ?? null;
  const busiest = [...active].sort((a, b) => b.expense - a.expense)[0] ?? null;
  const biggest = [...exp].sort((a, b) => b.amount - a.amount)[0] ?? null;
  const saved = sum(savingsMovements(s).filter((m) => m.date.startsWith(y)).map((m) => m.amount));
  const goalsDone = s.savings_goals.filter((g) => g.completed_at?.startsWith(y)).length;
  const end = year === new Date().getFullYear() ? todayISO() : `${y}-12-31`;
  const calm = noSpendDays(s, `${y}-01-01`, end).length;
  const cardUse = new Map<string, number>();
  for (const t of exp) if (t.card_id) cardUse.set(t.card_id, (cardUse.get(t.card_id) ?? 0) + 1);
  const favCardId = [...cardUse.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
  const favCard = (s.settings.cards ?? []).find((c) => c.id === favCardId) ?? null;
  const weekday = Array.from({ length: 7 }, () => 0);
  for (const t of exp) weekday[(parseISO(t.date).getDay() + 6) % 7] += t.amount;
  const topWeekday = expense ? weekday.indexOf(Math.max(...weekday)) : null;
  const notes = txs.filter((t) => t.note).slice(0, 3).map((t) => t.note!);
  return {
    year, income, expense, net: income - expense, count: txs.length, cats, months, activeMonths: active.length,
    calmest, busiest, biggest, saved, goalsDone, calm, favCard, favCardCount: favCardId ? cardUse.get(favCardId)! : 0, topWeekday, notes,
  };
}

/* ─────────────────────── Otomatik kategori önerisi ─────────────────────── */

const norm = (x: string) => x.toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Anahtar kelime → varsayılan kategori adı */
const KEYWORDS: Array<[TxType, string, string[]]> = [
  ['expense', 'Kahve', ['kahve', 'starbucks', 'espresso', 'latte', 'cappuccino', 'mocha', 'gloria jean', 'kahve dunyasi', 'caribou', 'coffee', 'cafe', 'kafe', 'tchibo', 'nero', 'filtre']],
  ['expense', 'Market', ['market', 'migros', 'a101', 'bim', 'sok', 'carrefour', 'macro', 'file', 'hakmar', 'metro', 'manav', 'bakkal', 'kasap', 'firin', 'ekmek', 'getir buyuk', 'istegelsin']],
  ['expense', 'Yeme & İçme', ['yemek', 'restoran', 'restaurant', 'yemeksepeti', 'trendyol yemek', 'getir yemek', 'burger', 'pizza', 'doner', 'kebap', 'lahmacun', 'sushi', 'tatli', 'pastane', 'dondurma', 'kahvalti', 'ogle', 'aksam yemegi', 'cig kofte', 'mcdonald', 'kfc', 'dominos', 'simit']],
  ['expense', 'Ulaşım', ['uber', 'taksi', 'taxi', 'bitaksi', 'metro', 'metrobus', 'otobus', 'istanbulkart', 'akbil', 'marmaray', 'vapur', 'benzin', 'akaryakit', 'mazot', 'shell', 'opet', 'bp', 'petrol ofisi', 'otopark', 'kopru', 'hgs', 'ogs', 'thy', 'pegasus', 'ucak', 'bilet', 'martı', 'marti']],
  ['expense', 'Abonelikler', ['netflix', 'spotify', 'youtube', 'icloud', 'disney', 'amazon prime', 'prime video', 'exxen', 'blutv', 'gain', 'apple music', 'chatgpt', 'claude', 'abonelik', 'uyelik']],
  ['expense', 'Giyim & Alışveriş', ['zara', 'h m', 'hm', 'mango', 'lcw', 'lc waikiki', 'koton', 'defacto', 'bershka', 'pull bear', 'stradivarius', 'trendyol', 'hepsiburada', 'elbise', 'pantolon', 'ayakkabi', 'canta', 'mont', 'kazak', 'gomlek', 'etek', 'giyim', 'boyner', 'beymen']],
  ['expense', 'Kozmetik & Bakım', ['sephora', 'gratis', 'watsons', 'rossmann', 'flormar', 'mac', 'ruj', 'maskara', 'fondoten', 'parfum', 'krem', 'serum', 'kozmetik', 'makyaj', 'oje']],
  ['expense', 'Kişisel Bakım', ['kuafor', 'berber', 'manikur', 'pedikur', 'tirnak', 'agda', 'lazer', 'spa', 'masaj', 'sac', 'cilt bakimi']],
  ['expense', 'Sağlık', ['eczane', 'ilac', 'hastane', 'doktor', 'muayene', 'dis', 'dentist', 'tahlil', 'vitamin', 'gozluk', 'lens', 'psikolog', 'terapi']],
  ['expense', 'Eğitim', ['kurs', 'kitap', 'udemy', 'egitim', 'okul', 'universite', 'harc', 'kirtasiye', 'ders', 'sertifika', 'dershane']],
  ['expense', 'Teknoloji', ['telefon', 'iphone', 'samsung', 'laptop', 'bilgisayar', 'kulaklik', 'airpods', 'apple', 'mediamarkt', 'teknosa', 'vatan', 'sarj', 'tablet', 'ipad', 'monitor']],
  ['expense', 'Eğlence', ['sinema', 'konser', 'tiyatro', 'biletix', 'passo', 'oyun', 'steam', 'playstation', 'bowling', 'muze', 'festival', 'eglence', 'bar', 'pub']],
  ['expense', 'Ev & Yaşam', ['kira', 'aidat', 'elektrik', 'su faturasi', 'dogalgaz', 'igdas', 'internet', 'turknet', 'superonline', 'ttnet', 'fatura', 'ikea', 'koctas', 'bauhaus', 'english home', 'madame coco', 'temizlik', 'deterjan', 'mobilya']],
  ['expense', 'Hediyeler', ['hediye', 'dogum gunu', 'cicek', 'yildonumu']],
  ['income', 'Maaş', ['maas', 'salary', 'bordro']],
  ['income', 'Prim', ['prim', 'ikramiye', 'bonus']],
  ['income', 'Freelance', ['freelance', 'proje', 'fatura kesildi', 'danismanlik']],
  ['income', 'Ek İş', ['ek is', 'part time', 'yan is']],
  ['income', 'Hediye', ['hediye', 'harclik']],
  ['income', 'Aile Desteği', ['annem', 'babam', 'aile', 'ailem']],
  ['income', 'Yatırım Getirisi', ['faiz', 'temettu', 'kar payi', 'borsa', 'fon', 'getiri', 'kripto', 'altin']],
];

export interface Suggestion {
  categoryId: string;
  /** Geçmişten öğrenildiyse aynı işlemin ödeme ve tür bilgileri */
  from?: Transaction;
  reason: 'history' | 'keyword';
}

/** İşlem adına göre kategori önerir: önce kendi geçmişin, sonra anahtar kelimeler. */
export function suggestCategory(s: Snapshot, type: TxType, title: string): Suggestion | null {
  const q = norm(title);
  if (q.length < 3) return null;
  const cats = s.categories.filter((c) => c.kind === type);
  const valid = (id: string | null): id is string => !!id && cats.some((c) => c.id === id);
  const past = s.transactions
    .filter((t) => t.type === type && valid(t.category_id) && !t.subscription_id && !t.installment_id)
    .sort((a, b) => b.date.localeCompare(a.date));
  // 1) Aynı ad  2) Aynı ilk kelime (ör. "Starbucks Kadıköy" → "Starbucks")
  const exact = past.find((t) => norm(t.title) === q);
  if (exact) return { categoryId: exact.category_id!, from: exact, reason: 'history' };
  const first = q.split(' ')[0];
  if (first.length >= 4) {
    const counts = new Map<string, { n: number; t: Transaction }>();
    for (const t of past) if (norm(t.title).split(' ')[0] === first) {
      const c = counts.get(t.category_id!) ?? { n: 0, t };
      counts.set(t.category_id!, { n: c.n + 1, t: c.t });
    }
    const best = [...counts.entries()].sort((a, b) => b[1].n - a[1].n)[0];
    if (best) return { categoryId: best[0], from: best[1].t, reason: 'history' };
  }
  const words = ` ${q} `;
  for (const [kind, name, keys] of KEYWORDS) {
    if (kind !== type) continue;
    if (keys.some((k) => words.includes(` ${k} `) || (k.length >= 5 && q.includes(k)))) {
      const cat = cats.find((c: Category) => c.name === name);
      if (cat) return { categoryId: cat.id, reason: 'keyword' };
    }
  }
  return null;
}
