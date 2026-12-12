export type TxType = 'income' | 'expense';
export type PaymentMethod = 'cash' | 'credit_card' | 'debit_card' | 'transfer' | 'other';
export type SpendingType = 'essential' | 'discretionary' | 'savings';
export type Frequency = 'weekly' | 'monthly' | 'quarterly' | 'yearly';
export type Currency = 'TRY' | 'USD' | 'EUR' | 'GBP';
export type Theme = 'light' | 'dark';

/** Tüm tutarlar kuruş (tam sayı) cinsindendir. */
export interface Category {
  id: string;
  user_id?: string;
  kind: TxType;
  name: string;
  icon: string;
  color: string;
  is_default: boolean;
  sort_order: number;
}

export interface Transaction {
  id: string;
  user_id?: string;
  type: TxType;
  title: string;
  amount: number;
  category_id: string | null;
  date: string; // YYYY-MM-DD
  payment_method: PaymentMethod | null;
  spending_type: SpendingType | null;
  description: string | null;
  note: string | null;
  is_recurring: boolean;
  recurring_last_month: string | null;
  recurrence_source_id: string | null;
  occurrence_month: string | null;
  subscription_id: string | null;
  /** Kartla ödendiyse hangi kart (Ayarlar → Kartlarım) */
  card_id?: string | null;
  /** Taksitli alışverişten üretildiyse: taksit planı ve kaçıncı taksit */
  installment_id?: string | null;
  installment_no?: number | null;
  /** Fiş / fatura fotoğrafı (küçültülmüş data URL) */
  receipt_url?: string | null;
  created_at?: string;
}

/** Taksitli alışveriş: her ay bir taksit giderlere kendiliğinden eklenir. */
export interface Installment {
  id: string;
  user_id?: string;
  title: string;
  total_amount: number;
  count: number;
  /** İlk taksitin tarihi; sonrakiler her ay aynı gün */
  first_date: string;
  category_id: string | null;
  payment_method: PaymentMethod | null;
  card_id?: string | null;
  spending_type: SpendingType | null;
  note: string | null;
  /** Giderlere eklenmiş son taksit numarası (silinen taksit yeniden oluşmaz) */
  paid_count?: number | null;
  created_at?: string;
}

/** Borç / alacak defteri. lent = ben verdim (alacağım), borrowed = ben aldım (borcum). */
export interface Debt {
  id: string;
  user_id?: string;
  person: string;
  amount: number;
  direction: 'lent' | 'borrowed';
  date: string;
  due_date: string | null;
  note: string | null;
  settled_at: string | null;
  created_at?: string;
}

export interface WishItem {
  id: string;
  user_id?: string;
  name: string;
  price: number | null;
  url: string | null;
  image_url: string | null;
  /** 1 = çok istiyorum, 2 = istiyorum, 3 = belki */
  priority: 1 | 2 | 3;
  note: string | null;
  goal_id: string | null;
  purchased_at: string | null;
  created_at?: string;
}

export interface MonthlyBudget {
  id: string;
  user_id?: string;
  month: string; // YYYY-MM
  income_plan: number;
  planned_expense: number;
  savings_target: number;
  category_limits: Record<string, number>;
}

export interface SavingsGoal {
  id: string;
  user_id?: string;
  name: string;
  target_amount: number;
  target_date: string | null;
  description: string | null;
  image_url: string | null;
  color: string;
  completed_at: string | null;
  created_at?: string;
}

export interface SavingsContribution {
  id: string;
  user_id?: string;
  goal_id: string;
  amount: number; // + ekleme, − çekme
  date: string;
  note: string | null;
  transaction_id: string | null;
}

export interface Subscription {
  id: string;
  user_id?: string;
  name: string;
  amount: number;
  frequency: Frequency;
  start_date: string;
  next_payment_date: string;
  active: boolean;
  category_id: string | null;
  payment_method: PaymentMethod | null;
  color: string;
  /** Kartla ödeniyorsa hangi kart */
  card_id?: string | null;
  /** Bu tarihe kadarki ödemeler giderlere otomatik eklendi */
  paid_until?: string | null;
  /** Zamlar / fiyat değişiklikleri: from tarihinden itibaren amount geçerli; prev önceki fiyat */
  price_changes?: PriceChange[] | null;
}

export interface PriceChange {
  from: string;
  amount: number;
  prev: number;
}

export interface NotificationPrefs {
  budget: boolean;
  subscriptions: boolean;
  goals: boolean;
  monthlySummary: boolean;
}

export interface UserSettings {
  user_id?: string;
  display_name: string;
  avatar_url: string | null;
  currency: Currency;
  theme: Theme;
  month_start_day: number;
  notifications: NotificationPrefs;
  cards?: PaymentCard[];
}

export interface PaymentCard {
  id: string;
  name: string;
  kind: 'credit_card' | 'debit_card';
  /** Kredi kartı: hesap kesim günü (1–28) */
  statement_day?: number | null;
  /** Kredi kartı: son ödeme günü (1–28) */
  due_day?: number | null;
  /** Kredi kartı limiti (kuruş) */
  limit?: number | null;
}

export interface Snapshot {
  settings: UserSettings;
  categories: Category[];
  transactions: Transaction[];
  monthly_budgets: MonthlyBudget[];
  savings_goals: SavingsGoal[];
  savings_contributions: SavingsContribution[];
  subscriptions: Subscription[];
  installments: Installment[];
  debts: Debt[];
  wishlist: WishItem[];
}

export type TableName = Exclude<keyof Snapshot, 'settings'>;
export type RowOf<T extends TableName> = Snapshot[T][number];
