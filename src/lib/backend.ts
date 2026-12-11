import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { buildDefaultCategories, DEFAULT_SETTINGS } from './defaults';
import type { Category, MonthlyBudget, RowOf, Snapshot, TableName, UserSettings } from './types';
import { isArtifact, isPages } from './runtime';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null = !isArtifact && !isPages && url && key ? createClient(url, key) : null;
export const isDemoMode = !supabase && !isArtifact && !isPages;

export const newId = () => crypto.randomUUID();

/** Supabase/PostgREST hatalarını kullanıcıya uygun Türkçe mesaja çevirir. */
export class BackendError extends Error {
  constructor(message: string, public code?: string) { super(message); }
}
function wrap(e: { message: string; code?: string } | null): never | void {
  if (!e) return;
  if (e.code === '23505') throw new BackendError('Bu kayıt zaten mevcut.', e.code);
  if (e.code === '42501') throw new BackendError('Bu işlem için yetkin yok.', e.code);
  if (e.message?.includes('Failed to fetch')) throw new BackendError('Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.');
  throw new BackendError(e.message || 'Beklenmeyen bir hata oluştu.', e.code);
}

export interface Backend {
  load(): Promise<Snapshot>;
  insert<T extends TableName>(table: T, rows: RowOf<T>[]): Promise<RowOf<T>[]>;
  /** Benzersizlik ihlalinde sessizce atlar (tekrarlayan işlemler için). Eklenebilenleri döner. */
  insertIgnoreDuplicates<T extends TableName>(table: T, rows: RowOf<T>[]): Promise<RowOf<T>[]>;
  update<T extends TableName>(table: T, id: string, patch: Partial<RowOf<T>>): Promise<RowOf<T>>;
  remove(table: TableName, ids: string[]): Promise<void>;
  upsertBudget(b: MonthlyBudget): Promise<MonthlyBudget>;
  saveSettings(s: UserSettings): Promise<UserSettings>;
  wipe(): Promise<void>;
}

/** Silme işlemlerinin veritabanındaki ON DELETE kurallarını bellekteki veriye uygular. */
export function applyDelete(s: Snapshot, table: TableName, ids: string[]): Snapshot {
  const set = new Set(ids);
  const next: Snapshot = { ...s, [table]: (s[table] as Array<{ id: string }>).filter((r) => !set.has(r.id)) };
  if (table === 'categories') {
    next.transactions = next.transactions.map((t) => (t.category_id && set.has(t.category_id) ? { ...t, category_id: null } : t));
    next.subscriptions = next.subscriptions.map((t) => (t.category_id && set.has(t.category_id) ? { ...t, category_id: null } : t));
    next.monthly_budgets = next.monthly_budgets.map((b) => ({
      ...b, category_limits: Object.fromEntries(Object.entries(b.category_limits).filter(([k]) => !set.has(k))),
    }));
  }
  if (table === 'transactions') {
    next.savings_contributions = next.savings_contributions.filter((c) => !(c.transaction_id && set.has(c.transaction_id)));
    next.transactions = next.transactions.map((t) => (t.recurrence_source_id && set.has(t.recurrence_source_id) ? { ...t, recurrence_source_id: null } : t));
  }
  if (table === 'savings_goals') {
    next.savings_contributions = next.savings_contributions.filter((c) => !set.has(c.goal_id));
  }
  if (table === 'subscriptions') {
    next.transactions = next.transactions.map((t) => (t.subscription_id && set.has(t.subscription_id) ? { ...t, subscription_id: null } : t));
  }
  return next;
}

/* ─────────────────────────────── Supabase ─────────────────────────────── */

const TABLE_ORDER: TableName[] = ['categories', 'subscriptions', 'savings_goals', 'transactions', 'savings_contributions', 'monthly_budgets'];

export class SupabaseBackend implements Backend {
  constructor(private sb: SupabaseClient, private userId: string, private defaultName: string) {}

  private strip<T extends object>(row: T) {
    const { created_at: _c, updated_at: _u, ...rest } = row as T & { created_at?: string; updated_at?: string };
    return { ...rest, user_id: this.userId };
  }

  async load(): Promise<Snapshot> {
    const { data: settingsRow, error: se } = await this.sb.from('user_settings').select('*').eq('user_id', this.userId).maybeSingle();
    wrap(se);
    let settings: UserSettings;
    if (!settingsRow) {
      settings = { ...DEFAULT_SETTINGS, display_name: this.defaultName, user_id: this.userId };
      const { error } = await this.sb.from('user_settings').upsert(settings, { onConflict: 'user_id' });
      wrap(error);
      const defaults = buildDefaultCategories(newId).map((c) => this.strip(c));
      const { error: ce } = await this.sb.from('categories').upsert(defaults, { onConflict: 'user_id,kind,name', ignoreDuplicates: true });
      wrap(ce);
    } else {
      settings = { ...DEFAULT_SETTINGS, ...settingsRow, notifications: { ...DEFAULT_SETTINGS.notifications, ...(settingsRow.notifications ?? {}) } };
    }

    const fetchAll = async <T,>(table: TableName, order: string, asc = true): Promise<T[]> => {
      const out: T[] = [];
      const page = 1000;
      for (let from = 0; ; from += page) {
        const { data, error } = await this.sb.from(table).select('*').order(order, { ascending: asc }).range(from, from + page - 1);
        wrap(error);
        out.push(...((data ?? []) as T[]));
        if (!data || data.length < page) break;
      }
      return out;
    };
    const [categories, transactions, monthly_budgets, savings_goals, savings_contributions, subscriptions] = await Promise.all([
      fetchAll<Category>('categories', 'sort_order'),
      fetchAll<Snapshot['transactions'][number]>('transactions', 'date', false),
      fetchAll<MonthlyBudget>('monthly_budgets', 'month'),
      fetchAll<Snapshot['savings_goals'][number]>('savings_goals', 'created_at'),
      fetchAll<Snapshot['savings_contributions'][number]>('savings_contributions', 'date'),
      fetchAll<Snapshot['subscriptions'][number]>('subscriptions', 'next_payment_date'),
    ]);
    // bigint kolonları güvenli tam sayı olarak gelir (kuruş, 2^53'ün çok altında)
    return {
      settings, categories, monthly_budgets, savings_goals, subscriptions,
      transactions: transactions.map((t) => ({ ...t, amount: Number(t.amount) })),
      savings_contributions: savings_contributions.map((c) => ({ ...c, amount: Number(c.amount) })),
    };
  }

  async insert<T extends TableName>(table: T, rows: RowOf<T>[]) {
    if (!rows.length) return [];
    const { data, error } = await this.sb.from(table).insert(rows.map((r) => this.strip(r))).select();
    wrap(error);
    return data as RowOf<T>[];
  }

  async insertIgnoreDuplicates<T extends TableName>(table: T, rows: RowOf<T>[]) {
    const ok: RowOf<T>[] = [];
    for (const r of rows) {
      const { data, error } = await this.sb.from(table).insert(this.strip(r)).select().maybeSingle();
      if (error?.code === '23505') continue;
      wrap(error);
      if (data) ok.push(data as RowOf<T>);
    }
    return ok;
  }

  async update<T extends TableName>(table: T, id: string, patch: Partial<RowOf<T>>) {
    const { user_id: _u, id: _i, ...rest } = patch as Record<string, unknown>;
    const { data, error } = await this.sb.from(table).update(rest).eq('id', id).select().single();
    wrap(error);
    return data as RowOf<T>;
  }

  async remove(table: TableName, ids: string[]) {
    if (!ids.length) return;
    const { error } = await this.sb.from(table).delete().in('id', ids);
    wrap(error);
  }

  async upsertBudget(b: MonthlyBudget) {
    const { data, error } = await this.sb.from('monthly_budgets').upsert(this.strip(b), { onConflict: 'user_id,month' }).select().single();
    wrap(error);
    return data as MonthlyBudget;
  }

  async saveSettings(s: UserSettings) {
    const { data, error } = await this.sb.from('user_settings').upsert({ ...s, user_id: this.userId }, { onConflict: 'user_id' }).select().single();
    wrap(error);
    return data as UserSettings;
  }

  async wipe() {
    for (const t of [...TABLE_ORDER].reverse()) {
      if (t === 'categories') continue;
      const { error } = await this.sb.from(t).delete().eq('user_id', this.userId);
      wrap(error);
    }
  }
}

/* ─────────────────────────────── Demo (tarayıcı) ─────────────────────────────── */

const LS_KEY = 'mlf-demo-v1';

export class LocalBackend implements Backend {
  private data: Snapshot;
  constructor(seed: () => Snapshot, private key = LS_KEY) {
    const raw = localStorage.getItem(key);
    this.data = raw ? (JSON.parse(raw) as Snapshot) : seed();
    this.persist();
  }
  private persist() {
    try { localStorage.setItem(this.key, JSON.stringify(this.data)); } catch {
      throw new BackendError('Tarayıcı depolama alanı doldu. Büyük görselleri kaldırmayı ya da yedek alıp eski kayıtları silmeyi deneyebilirsin.');
    }
  }
  private delay() { return new Promise((r) => setTimeout(r, 60)); }

  async load() { await this.delay(); return structuredClone(this.data); }

  async insert<T extends TableName>(table: T, rows: RowOf<T>[]) {
    (this.data[table] as RowOf<T>[]).push(...structuredClone(rows));
    this.persist();
    return rows;
  }
  async insertIgnoreDuplicates<T extends TableName>(table: T, rows: RowOf<T>[]) {
    const ok: RowOf<T>[] = [];
    for (const r of rows) {
      const tx = r as unknown as { recurrence_source_id?: string | null; occurrence_month?: string | null; subscription_id?: string | null; date?: string };
      const dup = table === 'transactions' && (
        (tx.recurrence_source_id && this.data.transactions.some((t) => t.recurrence_source_id === tx.recurrence_source_id && t.occurrence_month === tx.occurrence_month)) ||
        (tx.subscription_id && this.data.transactions.some((t) => t.subscription_id === tx.subscription_id && t.date === tx.date)));
      if (!dup) ok.push(r);
    }
    return this.insert(table, ok);
  }
  async update<T extends TableName>(table: T, id: string, patch: Partial<RowOf<T>>) {
    const list = this.data[table] as Array<RowOf<T> & { id: string }>;
    const i = list.findIndex((r) => r.id === id);
    if (i < 0) throw new BackendError('Kayıt bulunamadı.');
    list[i] = { ...list[i], ...patch };
    this.persist();
    return structuredClone(list[i]);
  }
  async remove(table: TableName, ids: string[]) {
    this.data = applyDelete(this.data, table, ids);
    this.persist();
  }
  async upsertBudget(b: MonthlyBudget) {
    const i = this.data.monthly_budgets.findIndex((x) => x.month === b.month);
    if (i >= 0) this.data.monthly_budgets[i] = { ...b, id: this.data.monthly_budgets[i].id };
    else this.data.monthly_budgets.push(b);
    this.persist();
    return structuredClone(this.data.monthly_budgets[i >= 0 ? i : this.data.monthly_budgets.length - 1]);
  }
  async saveSettings(s: UserSettings) { this.data.settings = s; this.persist(); return s; }
  async wipe() {
    this.data = { ...this.data, transactions: [], monthly_budgets: [], savings_goals: [], savings_contributions: [], subscriptions: [] };
    this.persist();
  }
  static reset() { localStorage.removeItem(LS_KEY); }
}

export { TABLE_ORDER };
