/**
 * Claude artifact ortamı (claude.ai bağlantısı) için yardımcılar.
 * `npm run build:artifact` ile derlendiğinde uygulama, verileri Claude'un kalıcı
 * veritabanında (her kullanıcıya özel `data/users/<id>/` alanı) saklar.
 */
export const isArtifact = import.meta.env.VITE_TARGET === 'artifact';
/** GitHub Pages sürümü: sunucu yok, veriler bu tarayıcıda kalıcı olarak saklanır, boş başlar. */
export const isPages = import.meta.env.VITE_TARGET === 'pages';

type ClaudeGlobal = { use<T = unknown>(name: string): Promise<T | null> };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function useCapability<T>(name: string): Promise<T | null> {
  let c: ClaudeGlobal | undefined;
  for (let i = 0; i < 100; i++) {
    c = (window as unknown as { claude?: ClaudeGlobal }).claude;
    if (c?.use) break;
    await sleep(100);
  }
  if (!c?.use) return null;
  try {
    return (await c.use<T>(name)) ?? null;
  } catch {
    return null;
  }
}

/* Platformun db türlerinden kullandığımız kısım */
export interface DbSnap { id: string; exists: boolean; data(): Record<string, unknown> | undefined; metadata: { fromCache: boolean } }
export interface DbQuerySnap { docs: DbSnap[]; size: number; metadata: { fromCache: boolean } }
export interface DbDoc { get(): Promise<DbSnap>; set(d: Record<string, unknown>): Promise<void>; delete(): Promise<void> }
export interface DbQuery { where(f: string, op: string, v: unknown): DbQuery; orderBy(f: string, d?: 'asc' | 'desc'): DbQuery; limit(n: number): DbQuery; get(): Promise<DbQuerySnap> }
export interface DbCollection extends DbQuery { doc(id?: string): DbDoc }
export interface Db { doc(path: string): DbDoc; collection(path: string): DbCollection }

export interface UserCap {
  id(): Promise<string | null>;
  me(): Promise<{ name?: string } | null>;
}

export interface DownloadsCap { save(r: { filename: string; data: Blob | string | ArrayBuffer }): Promise<{ status: string }> }
