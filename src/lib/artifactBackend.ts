import { applyDelete, BackendError, type Backend } from './backend';
import { buildDefaultCategories, DEFAULT_SETTINGS } from './defaults';
import type { Db, DbDoc } from './runtime';
import type { MonthlyBudget, RowOf, Snapshot, TableName, UserSettings } from './types';

const TABLES: TableName[] = ['categories', 'transactions', 'monthly_budgets', 'savings_goals', 'savings_contributions', 'subscriptions'];
const PAGE = 1000;

function toError(e: unknown): BackendError {
  const code = (e as { code?: string })?.code;
  if (code === 'quota_exceeded') return new BackendError('Depolama alanı doldu. Eski kayıtların bir kısmını silmen gerekebilir.', code);
  if (code === 'invalid_argument') return new BackendError('Bu kayıt kaydedilemedi (çok büyük olabilir, ör. görsel).', code);
  if (code === 'revoked' || code === 'not_granted') return new BackendError('Verilerine erişim izni kalmadı. Sayfayı yenile.', code);
  if (code === 'resource_exhausted') return new BackendError('Çok hızlı işlem yapıldı, birkaç saniye sonra tekrar dene.', code);
  return new BackendError('Kaydedilemedi, bağlantını kontrol edip tekrar dener misin?', code);
}

const clean = (o: object) => JSON.parse(JSON.stringify(o)) as Record<string, unknown>;

/**
 * Verileri Claude'un artifact veritabanında, yalnızca bu kişinin görebildiği
 * `data/users/<id>/` alanında saklar. Her kayıt ayrı bir belgedir:
 *   data/users/<id>/settings
 *   data/users/<id>/<tablo>/rows/<kayıt id>
 */
export class ArtifactBackend implements Backend {
  private cache!: Snapshot;
  constructor(private db: Db, private uid: string, private defaultName: string) {}

  private get base() { return `data/users/${this.uid}`; }
  private row(table: TableName, id: string): DbDoc { return this.db.doc(`${this.base}/${table}/rows/${id}`); }
  private settingsDoc(): DbDoc { return this.db.doc(`${this.base}/settings`); }

  private async readAll(table: TableName) {
    const out: Array<Record<string, unknown>> = [];
    let last = '';
    for (;;) {
      let q = this.db.collection(`${this.base}/${table}/rows`).orderBy('id').limit(PAGE);
      if (last) q = q.where('id', '>', last);
      const snap = await q.get();
      if (snap.metadata.fromCache) throw new BackendError('Verilerine şu an ulaşılamıyor. Birazdan tekrar dene.');
      for (const d of snap.docs) out.push({ ...(d.data() ?? {}) });
      if (snap.size < PAGE) break;
      last = String(out[out.length - 1].id);
    }
    return out;
  }

  /** Belleğe göre değişen belgeleri yazar, kaldırılanları siler. */
  private async commit(next: Snapshot) {
    const jobs: Array<() => Promise<void>> = [];
    for (const t of TABLES) {
      const prev = new Map((this.cache[t] as Array<{ id: string }>).map((r) => [r.id, JSON.stringify(r)]));
      const nextIds = new Set<string>();
      for (const r of next[t] as Array<{ id: string }>) {
        nextIds.add(r.id);
        const json = JSON.stringify(r);
        if (prev.get(r.id) !== json) jobs.push(() => this.row(t, r.id).set(clean(r)));
      }
      for (const id of prev.keys()) if (!nextIds.has(id)) jobs.push(() => this.row(t, id).delete());
    }
    try {
      for (let i = 0; i < jobs.length; i += 8) await Promise.all(jobs.slice(i, i + 8).map((j) => j()));
    } catch (e) {
      throw toError(e);
    }
    this.cache = next;
  }

  async load(): Promise<Snapshot> {
    try {
      const s = await this.settingsDoc().get();
      if (!s.exists && s.metadata.fromCache) throw new BackendError('Verilerine şu an ulaşılamıyor. Birazdan tekrar dene.');
      const tables = Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, await this.readAll(t)] as const))) as unknown as Omit<Snapshot, 'settings'>;
      let settings: UserSettings;
      this.cache = { settings: DEFAULT_SETTINGS, ...tables } as Snapshot;
      if (!s.exists) {
        // İlk giriş: varsayılan kategoriler, sonra ayarlar (ayar belgesi "kurulum tamam" işaretidir)
        if (!tables.categories.length) {
          await this.commit({ ...this.cache, categories: buildDefaultCategories(() => crypto.randomUUID()) });
        }
        settings = { ...DEFAULT_SETTINGS, display_name: this.defaultName };
        await this.settingsDoc().set(clean(settings));
      } else {
        const raw = s.data() as Partial<UserSettings>;
        settings = { ...DEFAULT_SETTINGS, ...raw, notifications: { ...DEFAULT_SETTINGS.notifications, ...(raw.notifications ?? {}) } };
      }
      this.cache = { ...this.cache, settings };
      return structuredClone(this.cache);
    } catch (e) {
      throw e instanceof BackendError ? e : toError(e);
    }
  }

  async insert<T extends TableName>(table: T, rows: RowOf<T>[]) {
    if (!rows.length) return [];
    await this.commit({ ...this.cache, [table]: [...this.cache[table], ...rows] });
    return rows;
  }

  async insertIgnoreDuplicates<T extends TableName>(table: T, rows: RowOf<T>[]) {
    const ok = rows.filter((r) => {
      if (table !== 'transactions') return true;
      const t = r as unknown as { recurrence_source_id: string | null; occurrence_month: string | null; subscription_id: string | null; date: string };
      return !this.cache.transactions.some((x) =>
        (t.recurrence_source_id && x.recurrence_source_id === t.recurrence_source_id && x.occurrence_month === t.occurrence_month) ||
        (t.subscription_id && x.subscription_id === t.subscription_id && x.date === t.date));
    });
    return this.insert(table, ok);
  }

  async update<T extends TableName>(table: T, id: string, patch: Partial<RowOf<T>>) {
    const list = this.cache[table] as Array<RowOf<T> & { id: string }>;
    const cur = list.find((r) => r.id === id);
    if (!cur) throw new BackendError('Kayıt bulunamadı.');
    const merged = { ...cur, ...patch };
    await this.commit({ ...this.cache, [table]: list.map((r) => (r.id === id ? merged : r)) });
    return structuredClone(merged);
  }

  async remove(table: TableName, ids: string[]) {
    await this.commit(applyDelete(this.cache, table, ids));
  }

  async upsertBudget(b: MonthlyBudget) {
    const existing = this.cache.monthly_budgets.find((x) => x.month === b.month);
    const row = { ...b, id: existing?.id ?? b.id };
    await this.commit({ ...this.cache, monthly_budgets: [...this.cache.monthly_budgets.filter((x) => x.month !== b.month), row] });
    return row;
  }

  async saveSettings(s: UserSettings) {
    try { await this.settingsDoc().set(clean(s)); } catch (e) { throw toError(e); }
    this.cache = { ...this.cache, settings: s };
    return s;
  }

  async wipe() {
    await this.commit({ ...this.cache, transactions: [], monthly_budgets: [], savings_goals: [], savings_contributions: [], subscriptions: [] });
  }
}
