import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { applyDelete, BackendError, LocalBackend, newId, supabase, SupabaseBackend, type Backend } from '../lib/backend';
import { ArtifactBackend } from '../lib/artifactBackend';
import { isArtifact, isPages, useCapability, type Db } from '../lib/runtime';
import { addMonths, addMonthsToDate, monthKey, parseISO, todayISO, addDays } from '../lib/dates';
import { buildDefaultCategories, DEFAULT_SETTINGS, FREQUENCIES, refreshCategoryColors } from '../lib/defaults';
import { buildSampleData } from '../lib/seed';
import { goalProgress, subscriptionAmountAt } from '../lib/analytics';
import type {
  Category, MonthlyBudget, SavingsContribution, SavingsGoal, Snapshot, Subscription, TableName, Transaction, UserSettings,
} from '../lib/types';
import { useAuth } from './AuthContext';
import { useToast } from '../components/Toast';

interface FinanceCtx {
  data: Snapshot;
  addTransaction(t: Omit<Transaction, 'id'>, goalId?: string | null): Promise<Transaction>;
  updateTransaction(id: string, patch: Partial<Transaction>, goalId?: string | null): Promise<void>;
  deleteTransactions(ids: string[]): Promise<void>;
  addCategory(c: Omit<Category, 'id' | 'sort_order' | 'is_default'>): Promise<Category>;
  updateCategory(id: string, patch: Partial<Category>): Promise<void>;
  deleteCategory(id: string): Promise<void>;
  saveBudget(b: Omit<MonthlyBudget, 'id'>): Promise<void>;
  deleteBudget(id: string): Promise<void>;
  addGoal(g: Omit<SavingsGoal, 'id' | 'completed_at'>): Promise<SavingsGoal>;
  updateGoal(id: string, patch: Partial<SavingsGoal>): Promise<void>;
  deleteGoal(id: string): Promise<void>;
  addContribution(c: Omit<SavingsContribution, 'id' | 'transaction_id'>): Promise<void>;
  deleteContribution(id: string): Promise<void>;
  addSubscription(s: Omit<Subscription, 'id'>): Promise<void>;
  updateSubscription(id: string, patch: Partial<Subscription>): Promise<void>;
  deleteSubscription(id: string): Promise<void>;
  markSubscriptionPaid(id: string): Promise<void>;
  changeSubscriptionPrice(id: string, amount: number, from: string): Promise<void>;
  saveSettings(patch: Partial<UserSettings>): Promise<void>;
  loadSampleData(): Promise<void>;
  wipeAll(): Promise<void>;
  restoreBackup(b: Snapshot): Promise<number>;
  celebration: SavingsGoal | null;
  dismissCelebration(): void;
}

const Ctx = createContext<FinanceCtx | null>(null);

/** GitHub Pages sürümü: yalnızca varsayılan kategorilerle boş başlar. */
function personalSeed(): Snapshot {
  return {
    settings: { ...DEFAULT_SETTINGS, display_name: 'Sude Çinay' }, categories: buildDefaultCategories(newId),
    transactions: [], monthly_budgets: [], savings_goals: [], savings_contributions: [], subscriptions: [],
  };
}

function demoSeed(): Snapshot {
  const categories = buildDefaultCategories(newId);
  return { settings: { ...DEFAULT_SETTINGS, display_name: 'Misafir' }, categories, ...buildSampleData(categories, newId) };
}

/** Tekrarlayan işlemlerden, henüz oluşturulmamış ayların kayıtlarını üretir. */
function pendingRecurrences(s: Snapshot) {
  const today = todayISO();
  const now = new Date();
  const thisMonth = monthKey(now.getFullYear(), now.getMonth());
  const rows: Transaction[] = [];
  const sourceUpdates: Array<{ id: string; last: string }> = [];
  for (const src of s.transactions) {
    if (!src.is_recurring || src.recurrence_source_id) continue;
    const anchorDay = parseISO(src.date).getDate();
    let mk = src.recurring_last_month ?? src.date.slice(0, 7);
    let last = mk;
    while (mk < thisMonth) {
      mk = addMonths(mk, 1);
      const date = addMonthsToDate(`${mk}-01`, 0, anchorDay);
      if (date > today) break;
      rows.push({
        ...src, id: newId(), is_recurring: false, recurring_last_month: null, recurrence_source_id: src.id,
        occurrence_month: mk, date, created_at: undefined,
      });
      last = mk;
    }
    if (last !== (src.recurring_last_month ?? src.date.slice(0, 7))) sourceUpdates.push({ id: src.id, last });
  }
  return { rows, sourceUpdates };
}

/** Bir aboneliğin ödeme günleri: başlangıçtan itibaren sıklığa göre (ayın günü korunur). */
export function subscriptionDueDate(sub: Subscription, k: number) {
  const f = FREQUENCIES[sub.frequency];
  return f.days ? addDays(sub.start_date, f.days * k) : addMonthsToDate(sub.start_date, f.months! * k, parseISO(sub.start_date).getDate());
}

/**
 * Aktif aboneliklerin günü gelmiş ama henüz giderlere eklenmemiş ödemelerini üretir.
 * paid_until imleci sayesinde silinen bir ödeme tekrar oluşturulmaz; abonelik+tarih
 * benzersizliği de aynı ödemenin iki kez kaydedilmesini engeller.
 */
function pendingSubscriptionPayments(s: Snapshot) {
  const today = todayISO();
  const rows: Transaction[] = [];
  const updates: Array<{ id: string; patch: Partial<Subscription> }> = [];
  for (const sub of s.subscriptions) {
    let k = 0;
    let due = subscriptionDueDate(sub, 0);
    let last: string | null = null;
    for (; due <= today && k < 600; due = subscriptionDueDate(sub, ++k)) {
      last = due;
      if (!sub.active || (sub.paid_until && due <= sub.paid_until)) continue;
      if (s.transactions.some((t) => t.subscription_id === sub.id && t.date === due)) continue;
      rows.push({
        id: newId(), type: 'expense', title: sub.name, amount: subscriptionAmountAt(sub, due), category_id: sub.category_id,
        date: due, payment_method: sub.payment_method, card_id: sub.card_id ?? null, spending_type: 'essential',
        description: `${FREQUENCIES[sub.frequency].label} abonelik ödemesi`, note: null, is_recurring: false,
        recurring_last_month: null, recurrence_source_id: null, occurrence_month: null, subscription_id: sub.id,
      });
    }
    const patch: Partial<Subscription> = {};
    if (due !== sub.next_payment_date) patch.next_payment_date = due;
    if (sub.active && last && last !== sub.paid_until && (!sub.paid_until || last > sub.paid_until)) patch.paid_until = last;
    if (Object.keys(patch).length) updates.push({ id: sub.id, patch });
  }
  return { rows, updates };
}

async function syncSubscriptions(backend: Backend, snap: Snapshot): Promise<Snapshot> {
  const { rows, updates } = pendingSubscriptionPayments(snap);
  if (!rows.length && !updates.length) return snap;
  const inserted = rows.length ? await backend.insertIgnoreDuplicates('transactions', rows) : [];
  for (const u of updates) await backend.update('subscriptions', u.id, u.patch);
  return {
    ...snap,
    transactions: [...inserted, ...snap.transactions],
    subscriptions: snap.subscriptions.map((x) => ({ ...x, ...(updates.find((u) => u.id === x.id)?.patch ?? {}) })),
  };
}

export function FinanceProvider({ children, fallback }: { children: ReactNode; fallback: (state: { error?: string; retry(): void }) => ReactNode }) {
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string>();
  const [celebration, setCelebration] = useState<SavingsGoal | null>(null);
  const backendRef = useRef<Backend | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setData(null);
    setError(undefined);
    (async () => {
      try {
        let backend: Backend;
        if (isArtifact) {
          const db = await useCapability<Db>('db');
          if (!db) throw new BackendError('Kalıcı kayıt alanına ulaşılamadı. Claude hesabınla giriş yaptığından emin ol.');
          backend = new ArtifactBackend(db, user.id, user.name);
        } else if (isPages) {
          // Tarayıcının depolamayı kendiliğinden temizlememesini iste
          navigator.storage?.persist?.().catch(() => undefined);
          backend = new LocalBackend(personalSeed, 'mlf-personal-v1');
        } else {
          backend = supabase ? new SupabaseBackend(supabase, user.id, user.name) : new LocalBackend(demoSeed);
        }
        backendRef.current = backend;
        let snap = await backend.load();
        const { rows, sourceUpdates } = pendingRecurrences(snap);
        if (rows.length) {
          const inserted = await backend.insertIgnoreDuplicates('transactions', rows);
          for (const u of sourceUpdates) await backend.update('transactions', u.id, { recurring_last_month: u.last });
          snap = {
            ...snap,
            transactions: [...inserted, ...snap.transactions].map((t) => {
              const u = sourceUpdates.find((x) => x.id === t.id);
              return u ? { ...t, recurring_last_month: u.last } : t;
            }),
          };
        }
        snap = await syncSubscriptions(backend, snap);
        snap = { ...snap, categories: refreshCategoryColors(snap.categories) };
        if (!cancelled) setData(snap);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, reloadTick]);

  // Tema
  useEffect(() => {
    document.documentElement.dataset.theme = data?.settings.theme ?? 'light';
  }, [data?.settings.theme]);

  const run = useCallback(async <T,>(fn: (b: Backend) => Promise<T>, success?: string): Promise<T> => {
    try {
      const r = await fn(backendRef.current!);
      if (success) toast.show(success);
      return r;
    } catch (e) {
      toast.show((e as Error).message || 'Bir şeyler ters gitti, tekrar dener misin?', 'error');
      throw e;
    }
  }, [toast]);

  const set = useCallback((fn: (s: Snapshot) => Snapshot) => setData((s) => (s ? fn(s) : s)), []);
  const dataRef = useRef(data);
  dataRef.current = data;

  /** Hedef tamamlanma durumunu günceller ve kutlamayı tetikler. */
  const syncGoalCompletion = useCallback(async (goalId: string) => {
    const s = dataRef.current;
    const g = s?.savings_goals.find((x) => x.id === goalId);
    if (!s || !g) return;
    const { ratio } = goalProgress(s, g);
    if (ratio >= 1 && !g.completed_at) {
      const completed_at = new Date().toISOString();
      await backendRef.current!.update('savings_goals', g.id, { completed_at });
      set((d) => ({ ...d, savings_goals: d.savings_goals.map((x) => (x.id === g.id ? { ...x, completed_at } : x)) }));
      setCelebration({ ...g, completed_at });
    } else if (ratio < 1 && g.completed_at) {
      await backendRef.current!.update('savings_goals', g.id, { completed_at: null });
      set((d) => ({ ...d, savings_goals: d.savings_goals.map((x) => (x.id === g.id ? { ...x, completed_at: null } : x)) }));
    }
  }, [set]);

  // Kontribüsyon değişikliği sonrası state'in güncellenmesini bekleyip tamamlanmayı kontrol et
  const [pendingGoalCheck, setPendingGoalCheck] = useState<string[]>([]);
  useEffect(() => {
    if (!pendingGoalCheck.length) return;
    const ids = pendingGoalCheck;
    setPendingGoalCheck([]);
    ids.forEach((id) => syncGoalCompletion(id).catch(() => undefined));
  }, [pendingGoalCheck, syncGoalCompletion]);

  const api = useMemo<Omit<FinanceCtx, 'data' | 'celebration'>>(() => {
    const removeLocal = (table: TableName, ids: string[]) => set((s) => applyDelete(s, table, ids));

    const linkGoal = async (tx: Transaction, goalId: string | null | undefined) => {
      const s = dataRef.current!;
      const existing = s.savings_contributions.find((c) => c.transaction_id === tx.id);
      const wantLink = tx.type === 'expense' && tx.spending_type === 'savings' && goalId;
      const touched = new Set<string>();
      if (existing && (!wantLink || existing.goal_id !== goalId)) {
        await backendRef.current!.remove('savings_contributions', [existing.id]);
        removeLocal('savings_contributions', [existing.id]);
        touched.add(existing.goal_id);
      }
      if (wantLink) {
        if (existing && existing.goal_id === goalId) {
          const patch = { amount: tx.amount, date: tx.date, note: tx.title };
          await backendRef.current!.update('savings_contributions', existing.id, patch);
          set((d) => ({ ...d, savings_contributions: d.savings_contributions.map((c) => (c.id === existing.id ? { ...c, ...patch } : c)) }));
        } else {
          const c: SavingsContribution = { id: newId(), goal_id: goalId!, amount: tx.amount, date: tx.date, note: tx.title, transaction_id: tx.id };
          await backendRef.current!.insert('savings_contributions', [c]);
          set((d) => ({ ...d, savings_contributions: [...d.savings_contributions, c] }));
        }
        touched.add(goalId!);
      }
      if (touched.size) setPendingGoalCheck([...touched]);
    };

    return {
      addTransaction: (t, goalId) => run(async (b) => {
        const row: Transaction = { ...t, id: newId(), recurring_last_month: t.is_recurring ? t.date.slice(0, 7) : null };
        await b.insert('transactions', [row]);
        set((s) => ({ ...s, transactions: [row, ...s.transactions] }));
        if (goalId) await linkGoal(row, goalId);
        return row;
      }, t.type === 'income' ? 'Gelir kaydedildi ♡' : 'Harcama kaydedildi ♡'),

      updateTransaction: (id, patch, goalId) => run(async (b) => {
        const prev = dataRef.current!.transactions.find((t) => t.id === id)!;
        const full = { ...patch };
        if (patch.is_recurring && !prev.is_recurring) full.recurring_last_month = (patch.date ?? prev.date).slice(0, 7);
        await b.update('transactions', id, full);
        const next = { ...prev, ...full };
        set((s) => ({ ...s, transactions: s.transactions.map((t) => (t.id === id ? next : t)) }));
        if (goalId !== undefined) await linkGoal(next, goalId);
      }, 'Değişiklikler kaydedildi'),

      deleteTransactions: (ids) => run(async (b) => {
        const goals = dataRef.current!.savings_contributions.filter((c) => c.transaction_id && ids.includes(c.transaction_id)).map((c) => c.goal_id);
        await b.remove('transactions', ids);
        removeLocal('transactions', ids);
        if (goals.length) setPendingGoalCheck(goals);
      }, ids.length > 1 ? `${ids.length} işlem silindi` : 'İşlem silindi'),

      addCategory: (c) => run(async (b) => {
        const s = dataRef.current!;
        if (s.categories.some((x) => x.kind === c.kind && x.name.toLocaleLowerCase('tr') === c.name.toLocaleLowerCase('tr'))) {
          throw new Error('Bu isimde bir kategori zaten var.');
        }
        const row: Category = { ...c, id: newId(), is_default: false, sort_order: 100 + s.categories.length };
        await b.insert('categories', [row]);
        set((d) => ({ ...d, categories: [...d.categories, row] }));
        return row;
      }, 'Kategori eklendi'),

      updateCategory: (id, patch) => run(async (b) => {
        await b.update('categories', id, patch);
        set((s) => ({ ...s, categories: s.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
      }, 'Kategori güncellendi'),

      deleteCategory: (id) => run(async (b) => {
        const s = dataRef.current!;
        const budgets = s.monthly_budgets.filter((x) => id in x.category_limits);
        await b.remove('categories', [id]);
        for (const bud of budgets) {
          const { [id]: _, ...rest } = bud.category_limits;
          await b.update('monthly_budgets', bud.id, { category_limits: rest });
        }
        removeLocal('categories', [id]);
      }, 'Kategori silindi'),

      saveBudget: (bud) => run(async (b) => {
        const existing = dataRef.current!.monthly_budgets.find((x) => x.month === bud.month);
        const saved = await b.upsertBudget({ ...bud, id: existing?.id ?? newId() });
        const row = { ...bud, id: saved.id };
        set((s) => ({ ...s, monthly_budgets: [...s.monthly_budgets.filter((x) => x.month !== bud.month), row] }));
      }, 'Bütçen kaydedildi ♡'),

      deleteBudget: (id) => run(async (b) => {
        await b.remove('monthly_budgets', [id]);
        removeLocal('monthly_budgets', [id]);
      }, 'Bütçe silindi'),

      addGoal: (g) => run(async (b) => {
        const row: SavingsGoal = { ...g, id: newId(), completed_at: null };
        await b.insert('savings_goals', [row]);
        set((s) => ({ ...s, savings_goals: [...s.savings_goals, row] }));
        return row;
      }, 'Yeni hedefin oluşturuldu ✨'),

      updateGoal: (id, patch) => run(async (b) => {
        await b.update('savings_goals', id, patch);
        set((s) => ({ ...s, savings_goals: s.savings_goals.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));
        setPendingGoalCheck([id]);
      }, 'Hedef güncellendi'),

      deleteGoal: (id) => run(async (b) => {
        await b.remove('savings_goals', [id]);
        removeLocal('savings_goals', [id]);
      }, 'Hedef silindi'),

      addContribution: (c) => run(async (b) => {
        const row: SavingsContribution = { ...c, id: newId(), transaction_id: null };
        await b.insert('savings_contributions', [row]);
        set((s) => ({ ...s, savings_contributions: [...s.savings_contributions, row] }));
        setPendingGoalCheck([c.goal_id]);
      }, c.amount > 0 ? 'Hedefine biraz daha yaklaştın ♡' : 'Tutar hedeften çekildi'),

      deleteContribution: (id) => run(async (b) => {
        const c = dataRef.current!.savings_contributions.find((x) => x.id === id);
        await b.remove('savings_contributions', [id]);
        removeLocal('savings_contributions', [id]);
        if (c) setPendingGoalCheck([c.goal_id]);
      }, 'Hareket silindi'),

      addSubscription: (sub) => run(async (b) => {
        const row: Subscription = { ...sub, id: newId(), paid_until: null };
        await b.insert('subscriptions', [row]);
        const snap = await syncSubscriptions(b, { ...dataRef.current!, subscriptions: [...dataRef.current!.subscriptions, row] });
        set(() => snap);
      }, 'Abonelik eklendi'),

      updateSubscription: (id, patch) => run(async (b) => {
        const prev = dataRef.current!.subscriptions.find((x) => x.id === id)!;
        const full: Partial<Subscription> = { ...patch };
        // Takvim değiştiyse ödemeler yeni takvime göre yeniden taranır (aynı tarih iki kez eklenmez)
        if ((patch.start_date && patch.start_date !== prev.start_date) || (patch.frequency && patch.frequency !== prev.frequency)) full.paid_until = null;
        // Duraklatılıp yeniden açılan abonelikte aradaki dönem için ödeme üretilmez
        else if (patch.active && !prev.active) full.paid_until = todayISO();
        await b.update('subscriptions', id, full);
        const base = { ...dataRef.current!, subscriptions: dataRef.current!.subscriptions.map((x) => (x.id === id ? { ...x, ...full } : x)) };
        const snap = await syncSubscriptions(b, base);
        set(() => snap);
      }, 'Abonelik güncellendi'),

      deleteSubscription: (id) => run(async (b) => {
        await b.remove('subscriptions', [id]);
        removeLocal('subscriptions', [id]);
      }, 'Abonelik silindi'),

      changeSubscriptionPrice: (id, amount, from) => run(async (b) => {
        const cur = dataRef.current!;
        const sub = cur.subscriptions.find((x) => x.id === id)!;
        const prev = subscriptionAmountAt(sub, from);
        const changes = [...(sub.price_changes ?? []).filter((c) => c.from !== from), { from, amount, prev }]
          .sort((a, b) => a.from.localeCompare(b.from));
        const updated: Subscription = { ...sub, price_changes: changes };
        // Gösterilen fiyat: en son zam
        updated.amount = changes[changes.length - 1].amount;
        await b.update('subscriptions', id, { price_changes: changes, amount: updated.amount });
        // O tarihten sonra zaten eklenmiş ödemeleri yeni fiyata çek; öncekiler eski fiyatta kalır
        const fixes = cur.transactions.filter((t) => t.subscription_id === id && t.amount !== subscriptionAmountAt(updated, t.date));
        for (const t of fixes) await b.update('transactions', t.id, { amount: subscriptionAmountAt(updated, t.date) });
        set((s) => ({
          ...s,
          subscriptions: s.subscriptions.map((x) => (x.id === id ? { ...x, price_changes: changes, amount: updated.amount } : x)),
          transactions: s.transactions.map((t) => (fixes.some((f) => f.id === t.id) ? { ...t, amount: subscriptionAmountAt(updated, t.date) } : t)),
        }));
      }, 'Yeni fiyat kaydedildi'),

      markSubscriptionPaid: (id) => run(async (b) => {
        const sub = dataRef.current!.subscriptions.find((x) => x.id === id)!;
        const tx: Transaction = {
          id: newId(), type: 'expense', title: sub.name, amount: sub.amount, category_id: sub.category_id,
          date: sub.next_payment_date, payment_method: sub.payment_method, spending_type: 'essential',
          description: `${FREQUENCIES[sub.frequency].label} abonelik ödemesi`, note: null, is_recurring: false,
          recurring_last_month: null, recurrence_source_id: null, occurrence_month: null, subscription_id: sub.id,
        };
        const inserted = await b.insertIgnoreDuplicates('transactions', [tx]);
        if (!inserted.length && supabase) throw new Error('Bu ödeme zaten kaydedilmiş.');
        const f = FREQUENCIES[sub.frequency];
        const anchor = parseISO(sub.start_date).getDate();
        const next = f.days ? addDays(sub.next_payment_date, f.days) : addMonthsToDate(sub.next_payment_date, f.months!, anchor);
        await b.update('subscriptions', id, { next_payment_date: next });
        set((s) => ({
          ...s,
          transactions: [tx, ...s.transactions],
          subscriptions: s.subscriptions.map((x) => (x.id === id ? { ...x, next_payment_date: next } : x)),
        }));
      }, 'Ödeme giderlere eklendi'),

      saveSettings: (patch) => run(async (b) => {
        const next = { ...dataRef.current!.settings, ...patch };
        await b.saveSettings(next);
        set((s) => ({ ...s, settings: next }));
      }, 'Ayarların kaydedildi'),

      loadSampleData: () => run(async (b) => {
        const s = dataRef.current!;
        const sample = buildSampleData(s.categories, newId);
        await b.insert('subscriptions', sample.subscriptions);
        await b.insert('savings_goals', sample.savings_goals);
        await b.insert('transactions', sample.transactions);
        await b.insert('savings_contributions', sample.savings_contributions);
        for (const bud of sample.monthly_budgets) {
          if (!s.monthly_budgets.some((x) => x.month === bud.month)) await b.upsertBudget(bud);
        }
        setReloadTick((x) => x + 1);
      }, 'Örnek veriler yüklendi'),

      wipeAll: () => run(async (b) => {
        await b.wipe();
        set((s) => ({ ...s, transactions: [], monthly_budgets: [], savings_goals: [], savings_contributions: [], subscriptions: [] }));
      }, 'Tüm finansal verilerin silindi'),

      restoreBackup: (backup) => run(async (b) => {
        const s = dataRef.current!;
        const map = new Map<string, string>();
        const remap = (id: string | null | undefined) => (id ? (map.get(id) ?? null) : null);
        // Kategoriler: aynı isimli olanlarla birleştir
        const newCats: Category[] = [];
        for (const c of backup.categories ?? []) {
          const match = s.categories.find((x) => x.kind === c.kind && x.name.toLocaleLowerCase('tr') === c.name.toLocaleLowerCase('tr'));
          if (match) map.set(c.id, match.id);
          else { const id = newId(); map.set(c.id, id); newCats.push({ ...c, id, is_default: false }); }
        }
        for (const t of ['subscriptions', 'savings_goals', 'transactions', 'savings_contributions'] as const) {
          for (const r of backup[t] ?? []) map.set(r.id, newId());
        }
        const strip = <T extends object>(r: T) => { const { user_id: _u, created_at: _c, ...rest } = r as T & { user_id?: string; created_at?: string }; return rest; };
        const subs = (backup.subscriptions ?? []).map((x) => ({ ...strip(x), id: map.get(x.id)!, category_id: remap(x.category_id) }));
        const goals = (backup.savings_goals ?? []).map((x) => ({ ...strip(x), id: map.get(x.id)! }));
        const txs = (backup.transactions ?? []).map((x) => ({
          ...strip(x), id: map.get(x.id)!, category_id: remap(x.category_id), subscription_id: remap(x.subscription_id),
          recurrence_source_id: remap(x.recurrence_source_id),
        }));
        // Kaynak işlem önce eklensin
        txs.sort((a, c) => Number(!!a.recurrence_source_id) - Number(!!c.recurrence_source_id));
        const contribs = (backup.savings_contributions ?? []).map((x) => ({ ...strip(x), id: map.get(x.id)!, goal_id: map.get(x.goal_id)!, transaction_id: remap(x.transaction_id) }))
          .filter((x) => x.goal_id);
        await b.insert('categories', newCats);
        await b.insert('subscriptions', subs as Subscription[]);
        await b.insert('savings_goals', goals as SavingsGoal[]);
        await b.insert('transactions', txs as Transaction[]);
        await b.insert('savings_contributions', contribs as SavingsContribution[]);
        for (const bud of backup.monthly_budgets ?? []) {
          const limits = Object.fromEntries(Object.entries(bud.category_limits ?? {}).map(([k, v]) => [remap(k), v]).filter(([k]) => k));
          await b.upsertBudget({ ...strip(bud), id: newId(), category_limits: limits } as MonthlyBudget);
        }
        setReloadTick((x) => x + 1);
        return txs.length;
      }, 'Yedek başarıyla geri yüklendi'),

      dismissCelebration: () => setCelebration(null),
    };
  }, [run, set]);

  if (!data) return <>{fallback({ error, retry: () => setReloadTick((x) => x + 1) })}</>;
  return <Ctx.Provider value={{ data, celebration, ...api }}>{children}</Ctx.Provider>;
}

export function useFinance() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useFinance must be used inside FinanceProvider');
  return c;
}

