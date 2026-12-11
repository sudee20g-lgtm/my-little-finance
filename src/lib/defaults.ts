import type { Category, NotificationPrefs, PaymentMethod, SpendingType, TxType, UserSettings, Frequency } from './types';

export const DEFAULT_EXPENSE_CATEGORIES: Array<[string, string, string]> = [
  ['Giyim & Alışveriş', 'Shirt', '#E0457B'],
  ['Kozmetik & Bakım', 'Sparkles', '#C25BD6'],
  ['Yeme & İçme', 'UtensilsCrossed', '#F07F45'],
  ['Kahve', 'Coffee', '#B9774E'],
  ['Market', 'ShoppingCart', '#3FAE72'],
  ['Ulaşım', 'Bus', '#3D8FE0'],
  ['Sağlık', 'HeartPulse', '#E8505F'],
  ['Eğitim', 'GraduationCap', '#7E63E6'],
  ['Teknoloji', 'Laptop', '#21A6B8'],
  ['Eğlence', 'Clapperboard', '#EDA82F'],
  ['Abonelikler', 'Repeat', '#D9408D'],
  ['Ev & Yaşam', 'House', '#C99A3E'],
  ['Hediyeler', 'Gift', '#F0679A'],
  ['Kişisel Bakım', 'Flower2', '#A863C9'],
  ['Diğer', 'CircleEllipsis', '#9A8A92'],
];

export const DEFAULT_INCOME_CATEGORIES: Array<[string, string, string]> = [
  ['Maaş', 'Wallet', '#3FAE72'],
  ['Prim', 'Award', '#EDA82F'],
  ['Ek İş', 'Briefcase', '#3D8FE0'],
  ['Freelance', 'PenTool', '#7E63E6'],
  ['Hediye', 'Gift', '#F0679A'],
  ['Aile Desteği', 'Users', '#E8505F'],
  ['Yatırım Getirisi', 'TrendingUp', '#21A6B8'],
  ['Diğer', 'CircleEllipsis', '#9A8A92'],
];

/** Eski soluk varsayılan renkler → yeni canlı renkler (kullanıcı rengini değiştirmediyse). */
const LEGACY_COLORS: Record<string, string> = {
  'expense|Giyim & Alışveriş|#800F35': '#E0457B',
  'expense|Kozmetik & Bakım|#C2577A': '#C25BD6',
  'expense|Yeme & İçme|#E9B68D': '#F07F45',
  'expense|Kahve|#9C6B53': '#B9774E',
  'expense|Market|#91A995': '#3FAE72',
  'expense|Ulaşım|#6F8FAF': '#3D8FE0',
  'expense|Sağlık|#D9798F': '#E8505F',
  'expense|Eğitim|#7C6AA6': '#7E63E6',
  'expense|Teknoloji|#5B102A': '#21A6B8',
  'expense|Eğlence|#E48FA8': '#EDA82F',
  'expense|Abonelikler|#A3476A': '#D9408D',
  'expense|Ev & Yaşam|#B79B7E': '#C99A3E',
  'expense|Hediyeler|#D46A8A': '#F0679A',
  'expense|Kişisel Bakım|#C99BB0': '#A863C9',
  'expense|Diğer|#96868C': '#9A8A92',
  'income|Maaş|#800F35': '#3FAE72',
  'income|Prim|#A3476A': '#EDA82F',
  'income|Ek İş|#91A995': '#3D8FE0',
  'income|Freelance|#C2577A': '#7E63E6',
  'income|Hediye|#E9B68D': '#F0679A',
  'income|Aile Desteği|#D9798F': '#E8505F',
  'income|Yatırım Getirisi|#5B102A': '#21A6B8',
  'income|Diğer|#96868C': '#9A8A92',
};

export function refreshCategoryColors(cats: Category[]): Category[] {
  return cats.map((c) => {
    const nc = LEGACY_COLORS[`${c.kind}|${c.name}|${c.color.toUpperCase()}`];
    return nc ? { ...c, color: nc } : c;
  });
}

export function buildDefaultCategories(newId: () => string): Category[] {
  const make = (kind: TxType) => ([name, icon, color]: [string, string, string], i: number): Category => ({
    id: newId(), kind, name, icon, color, is_default: true, sort_order: i,
  });
  return [...DEFAULT_INCOME_CATEGORIES.map(make('income')), ...DEFAULT_EXPENSE_CATEGORIES.map(make('expense'))];
}

export const DEFAULT_NOTIFICATIONS: NotificationPrefs = { budget: true, subscriptions: true, goals: true, monthlySummary: true };

export const DEFAULT_SETTINGS: UserSettings = {
  display_name: '',
  avatar_url: null,
  currency: 'TRY',
  theme: 'light',
  month_start_day: 1,
  notifications: DEFAULT_NOTIFICATIONS,
};

import type { PaymentCard } from './types';

/** Kayıtlı kart listesi; kullanıcı hiç düzenlemediyse başlangıç kartları. */
export const DEFAULT_CARDS: PaymentCard[] = [
  { id: 'card-ziraat', name: 'Ziraat Bankası Kartı', kind: 'debit_card' },
  { id: 'card-isbank-kredi', name: 'İş Bankası Kredi Kartı', kind: 'credit_card' },
  { id: 'card-isbank-banka', name: 'İş Bankası Banka Kartı', kind: 'debit_card' },
];
export const cardsOf = (s: { cards?: PaymentCard[] }) => s.cards ?? DEFAULT_CARDS;

/** Ödeme seçimi: genel yöntem ya da "card:<id>" */
export function paymentValue(t: { payment_method: string | null; card_id?: string | null }) {
  return t.card_id ? `card:${t.card_id}` : t.payment_method ?? '';
}
export function paymentLabel(t: { payment_method: PaymentMethod | null; card_id?: string | null }, cards: PaymentCard[]) {
  const c = t.card_id ? cards.find((x) => x.id === t.card_id) : null;
  if (c) return c.name;
  return t.payment_method ? PAYMENT_METHODS[t.payment_method] : '';
}

export const PAYMENT_METHODS: Record<PaymentMethod, string> = {
  cash: 'Nakit',
  credit_card: 'Kredi kartı',
  debit_card: 'Banka kartı',
  transfer: 'Havale / EFT',
  other: 'Diğer',
};

export const SPENDING_TYPES: Record<SpendingType, { label: string; hint: string; color: string }> = {
  essential: { label: 'Zorunlu', hint: 'Kira, fatura, market gibi temel ihtiyaçlar', color: '#800F35' },
  discretionary: { label: 'İsteğe bağlı', hint: 'Kendine ve keyfine ayırdıkların', color: '#E48FA8' },
  savings: { label: 'Birikim / yatırım', hint: 'Geleceğin için ayırdıkların', color: '#91A995' },
};

export const FREQUENCIES: Record<Frequency, { label: string; perMonth: (amount: number) => number; months: number | null; days?: number }> = {
  weekly: { label: 'Haftalık', perMonth: (a) => Math.round((a * 52) / 12), months: null, days: 7 },
  monthly: { label: 'Aylık', perMonth: (a) => a, months: 1 },
  quarterly: { label: '3 aylık', perMonth: (a) => Math.round(a / 3), months: 3 },
  yearly: { label: 'Yıllık', perMonth: (a) => Math.round(a / 12), months: 12 },
};

export const MOTIVATION = [
  'Küçük birikimler büyük hayallerin başlangıcıdır.',
  'Bugün de finansal kontrol sende!',
  'Kendine yatırım yapmayı unutma.',
  'Her kuruşun bir hikâyesi var.',
  'Birikim yapmak kendinden kısmak değil, geleceğine alan açmaktır.',
  'Finansal özgürlüğün kendi kararlarınla başlar.',
  'Birikim yolculuğunda küçük adımlar da önemlidir.',
  'Harcamaların seni tanımlamaz. Önemli olan paranı nasıl yönettiğindir.',
];

export const PALETTE = ['#800F35', '#E0457B', '#F0679A', '#D9408D', '#C25BD6', '#7E63E6', '#3D8FE0', '#21A6B8', '#3FAE72', '#EDA82F', '#F07F45', '#E8505F', '#B9774E', '#9A8A92'];

export const ICON_CHOICES = [
  'Shirt', 'Sparkles', 'UtensilsCrossed', 'Coffee', 'ShoppingCart', 'ShoppingBag', 'Bus', 'Car', 'Fuel', 'Plane',
  'HeartPulse', 'GraduationCap', 'Book', 'Laptop', 'Smartphone', 'Clapperboard', 'Music', 'Gamepad2', 'Repeat', 'House',
  'Gift', 'Flower2', 'Scissors', 'Dumbbell', 'PawPrint', 'Baby', 'Palette', 'Heart', 'Star', 'Gem',
  'Wallet', 'Award', 'Briefcase', 'PenTool', 'Users', 'TrendingUp', 'PiggyBank', 'Coins', 'Banknote', 'Landmark',
  'Receipt', 'Tag', 'CircleEllipsis',
];
