import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ExternalLink, Gift, Heart, ImagePlus, Pencil, Plus, RotateCcw, Target, Trash2, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { goalProgress } from '../lib/analytics';
import { formatDate, todayISO } from '../lib/dates';
import { useMoney } from '../components/hooks';
import { ConfirmDialog, EmptyState, Field, Modal, MoneyInput, PageHeader, Progress, Segmented, cx, resizeImage } from '../components/ui';
import { TransactionFormModal } from '../components/TransactionForm';
import { useToast } from '../components/Toast';
import type { Transaction, WishItem } from '../lib/types';

const PRIORITY: Record<WishItem['priority'], string> = { 1: 'Çok istiyorum', 2: 'İstiyorum', 3: 'Belki bir gün' };

export default function WishlistPage() {
  const { data, updateWish, deleteWish, wishToGoal } = useFinance();
  const money = useMoney();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'want' | 'bought'>('want');
  const [editing, setEditing] = useState<WishItem | 'new' | null>(null);
  const [removing, setRemoving] = useState<WishItem | null>(null);
  const [buying, setBuying] = useState<Partial<Transaction> | null>(null);

  const want = data.wishlist.filter((w) => !w.purchased_at).sort((a, b) => a.priority - b.priority || (b.created_at ?? '').localeCompare(a.created_at ?? ''));
  const bought = data.wishlist.filter((w) => w.purchased_at).sort((a, b) => b.purchased_at!.localeCompare(a.purchased_at!));
  const total = want.reduce((a, w) => a + (w.price ?? 0), 0);
  const list = tab === 'want' ? want : bought;

  return (
    <div>
      <PageHeader title="Dilek Listem" subtitle="Gözüne kestirdiklerin burada beklesin; hazır olduğunda hedefe çevir ✨"
        actions={<button className="btn-primary" onClick={() => setEditing('new')}><Plus className="h-4 w-4" />Dilek ekle</button>} />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={tab} onChange={setTab} options={[{ value: 'want', label: `İstediklerim (${want.length})` }, { value: 'bought', label: `Aldıklarım (${bought.length})` }]} />
        {tab === 'want' && want.length > 0 && <p className="text-sm text-muted">Listendekilerin toplamı <b className="text-ink">{money(total)}</b></p>}
      </div>

      {list.length === 0 ? (
        <EmptyState icon={<Gift className="h-5 w-5" />}
          title={tab === 'want' ? 'Dilek listen boş' : 'Henüz listeden bir şey almadın'}
          text={tab === 'want' ? 'Almak istediğin bir şeyi fiyatıyla ekle. Acele etmeden düşünmek için güzel bir yer ♡' : 'Aldığın dilekleri “Aldım” olarak işaretlediğinde burada görünür.'}
          action={tab === 'want' ? <button className="btn-primary" onClick={() => setEditing('new')}>İlk dileğini ekle</button> : undefined} />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((w) => {
            const goal = w.goal_id ? data.savings_goals.find((g) => g.id === w.goal_id) : null;
            const gp = goal ? goalProgress(data, goal) : null;
            return (
              <div key={w.id} className="card group overflow-hidden p-0">
                <div className="relative h-36 bg-gradient-to-br from-blush via-soft to-cream">
                  {w.image_url
                    ? <img src={w.image_url} alt="" className="h-full w-full object-cover" />
                    : <Gift className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 text-burgundy/25" />}
                  <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-surface/90 px-2 py-0.5 text-[11px] font-semibold text-burgundy backdrop-blur">
                    {Array.from({ length: 4 - w.priority }, (_, i) => <Heart key={i} className="h-3 w-3" fill="currentColor" />)}
                    <span className="ml-0.5">{PRIORITY[w.priority]}</span>
                  </span>
                  {w.purchased_at && <span className="absolute right-3 top-3 rounded-full bg-income px-2 py-0.5 text-[11px] font-semibold text-white">Alındı ♡</span>}
                </div>
                <div className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{w.name}</p>
                      <p className="text-xs text-muted">{w.purchased_at ? `${formatDate(w.purchased_at)} tarihinde aldın` : w.note || `Eklendi: ${formatDate((w.created_at ?? todayISO()).slice(0, 10))}`}</p>
                    </div>
                    <p className="shrink-0 font-display text-lg font-bold tabular-nums text-burgundy">{w.price != null ? money(w.price) : '—'}</p>
                  </div>
                  {goal && gp && !w.purchased_at && (
                    <button className="block w-full text-left" onClick={() => navigate('/hedefler')}>
                      <div className="mb-1 flex justify-between text-xs"><span className="text-muted">Birikim hedefi</span><span className="font-semibold">%{Math.round(Math.min(1, gp.ratio) * 100)}</span></div>
                      <Progress ratio={gp.ratio} color={goal.color} height="h-2" />
                    </button>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {!w.purchased_at && (
                      <button className="btn-soft px-2.5 py-1.5 text-xs" onClick={async () => {
                        await updateWish(w.id, { purchased_at: todayISO() }).catch(() => undefined);
                        setBuying({ type: 'expense', title: w.name, amount: w.price ?? undefined, spending_type: 'discretionary', date: todayISO() });
                      }}><Check className="h-3.5 w-3.5" />Aldım</button>
                    )}
                    {!w.purchased_at && !goal && w.price ? (
                      <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => wishToGoal(w.id).catch(() => undefined)}><Target className="h-3.5 w-3.5" />Hedefe çevir</button>
                    ) : null}
                    {w.purchased_at && <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => updateWish(w.id, { purchased_at: null }).catch(() => undefined)}><RotateCcw className="h-3.5 w-3.5" />Listeye geri al</button>}
                    <span className="ml-auto flex gap-1">
                      {w.url && <a className="icon-btn h-8 w-8" href={w.url} target="_blank" rel="noreferrer noopener" aria-label="Ürün bağlantısı"><ExternalLink className="h-3.5 w-3.5" /></a>}
                      <button className="icon-btn h-8 w-8" onClick={() => setEditing(w)} aria-label="Düzenle"><Pencil className="h-3.5 w-3.5" /></button>
                      <button className="icon-btn h-8 w-8 hover:text-danger" onClick={() => setRemoving(w)} aria-label="Sil"><Trash2 className="h-3.5 w-3.5" /></button>
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <WishModal value={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog open={!!removing} title="Dileği sil" message={<>“{removing?.name}” listeden silinecek.{removing?.goal_id ? ' Bağlı birikim hedefin olduğu gibi kalır.' : ''}</>}
        onClose={() => setRemoving(null)} onConfirm={() => deleteWish(removing!.id)} />
      <TransactionFormModal open={!!buying} type="expense" prefill={buying} onClose={() => setBuying(null)} />
    </div>
  );
}

function WishModal({ value, onClose }: { value: WishItem | 'new' | null; onClose(): void }) {
  const { data, addWish, updateWish } = useFinance();
  const toast = useToast();
  const editing = value && value !== 'new' ? value : null;
  const [name, setName] = useState('');
  const [price, setPrice] = useState<number | null>(null);
  const [url, setUrl] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [priority, setPriority] = useState<'1' | '2' | '3'>('2');
  const [note, setNote] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!value) return;
    setName(editing?.name ?? ''); setPrice(editing?.price ?? null); setUrl(editing?.url ?? ''); setImage(editing?.image_url ?? null);
    setPriority(String(editing?.priority ?? 2) as '1' | '2' | '3'); setNote(editing?.note ?? ''); setErr('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setErr('Dileğine bir isim ver.'); return; }
    const cleanUrl = url.trim() ? (/^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`) : null;
    const row = { name: name.trim(), price, url: cleanUrl, image_url: image, priority: Number(priority) as WishItem['priority'], note: note.trim() || null };
    setBusy(true);
    try {
      if (editing) await updateWish(editing.id, row);
      else await addWish({ ...row, goal_id: null, purchased_at: null, created_at: new Date().toISOString() });
      onClose();
    } catch { /* bildirildi */ } finally { setBusy(false); }
  };
  return (
    <Modal open={!!value} onClose={onClose} title={editing ? 'Dileği düzenle' : 'Yeni dilek ✨'}
      footer={<><button className="btn-ghost" onClick={onClose}>Vazgeç</button><button className="btn-primary" form="wish-form" disabled={busy}>Kaydet</button></>}>
      <form id="wish-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Ne istiyorsun?" error={err} className="sm:col-span-2"><input className="input" value={name} maxLength={100} autoFocus placeholder="ör. Kremrengi trençkot" onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Fiyatı (isteğe bağlı)"><MoneyInput value={price} onChange={setPrice} currency={data.settings.currency} /></Field>
        <Field label="Ne kadar istiyorsun?">
          <Segmented size="sm" value={priority} onChange={setPriority} options={[{ value: '1', label: 'Çok' }, { value: '2', label: 'İstiyorum' }, { value: '3', label: 'Belki' }]} />
        </Field>
        <Field label="Ürün bağlantısı (isteğe bağlı)" className="sm:col-span-2"><input className="input" value={url} maxLength={500} inputMode="url" placeholder="https://…" onChange={(e) => setUrl(e.target.value)} /></Field>
        <Field label="Not" className="sm:col-span-2"><input className="input" value={note} maxLength={200} placeholder="ör. Bahar indiriminde bakarım" onChange={(e) => setNote(e.target.value)} /></Field>
        <div className="sm:col-span-2">
          <span className="label">Görsel (isteğe bağlı)</span>
          {image ? (
            <div className="relative h-32 overflow-hidden rounded-xl">
              <img src={image} alt="" className="h-full w-full object-cover" />
              <button type="button" className="icon-btn absolute right-2 top-2 bg-surface/90" onClick={() => setImage(null)} aria-label="Görseli kaldır"><X className="h-4 w-4" /></button>
            </div>
          ) : (
            <label className={cx('flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-burgundy/25 bg-cream/60 px-4 py-3 text-sm text-muted transition hover:bg-blush/50')}>
              <ImagePlus className="h-4 w-4 text-burgundy" />Görsel seç
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                const f = e.target.files?.[0]; e.target.value = '';
                if (f) try { setImage(await resizeImage(f, 640, 0.75)); } catch (er) { toast.show((er as Error).message, 'error'); }
              }} />
            </label>
          )}
        </div>
      </form>
    </Modal>
  );
}
