import type { Category, NotificationPrefs, PaymentMethod, SpendingType, TxType, UserSettings, Frequency } from './types';

export const DEFAULT_EXPENSE_CATEGORIES: Array<[string, string, string]> = [
  ['Giyim & Alışveriş', 'Shirt', '#800F35'],
  ['Kozmetik & Bakım', 'Sparkles', '#C2577A'],
  ['Yeme & İçme', 'UtensilsCrossed', '#E9B68D'],
  ['Kahve', 'Coffee', '#9C6B53'],
  ['Market', 'ShoppingCart', '#91A995'],
  ['Ulaşım', 'Bus', '#6F8FAF'],
  ['Sağlık', 'HeartPulse', '#D9798F'],
  ['Eğitim', 'GraduationCap', '#7C6AA6'],
  ['Teknoloji', 'Laptop', '#5B102A'],
  ['Eğlence', 'Clapperboard', '#E48FA8'],
  ['Abonelikler', 'Repeat', '#A3476A'],
  ['Ev & Yaşam', 'House', '#B79B7E'],
  ['Hediyeler', 'Gift', '#D46A8A'],
  ['Kişisel Bakım', 'Flower2', '#C99BB0'],
  ['Diğer', 'CircleEllipsis', '#96868C'],
];

export const DEFAULT_INCOME_CATEGORIES: Array<[string, string, string]> = [
  ['Maaş', 'Wallet', '#800F35'],
  ['Prim', 'Award', '#A3476A'],
  ['Ek İş', 'Briefcase', '#91A995'],
  ['Freelance', 'PenTool', '#C2577A'],
  ['Hediye', 'Gift', '#E9B68D'],
  ['Aile Desteği', 'Users', '#D9798F'],
  ['Yatırım Getirisi', 'TrendingUp', '#5B102A'],
  ['Diğer', 'CircleEllipsis', '#96868C'],
];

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

export const PALETTE = ['#800F35', '#5B102A', '#A3476A', '#C2577A', '#D46A8A', '#E48FA8', '#C99BB0', '#E9B68D', '#B79B7E', '#9C6B53', '#91A995', '#6F8FAF', '#7C6AA6', '#96868C'];

export const ICON_CHOICES = [
  'Shirt', 'Sparkles', 'UtensilsCrossed', 'Coffee', 'ShoppingCart', 'ShoppingBag', 'Bus', 'Car', 'Fuel', 'Plane',
  'HeartPulse', 'GraduationCap', 'Book', 'Laptop', 'Smartphone', 'Clapperboard', 'Music', 'Gamepad2', 'Repeat', 'House',
  'Gift', 'Flower2', 'Scissors', 'Dumbbell', 'PawPrint', 'Baby', 'Palette', 'Heart', 'Star', 'Gem',
  'Wallet', 'Award', 'Briefcase', 'PenTool', 'Users', 'TrendingUp', 'PiggyBank', 'Coins', 'Banknote', 'Landmark',
  'Receipt', 'Tag', 'CircleEllipsis',
];
