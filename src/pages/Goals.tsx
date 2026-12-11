import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, Camera, History, ImageOff, Loader2, Minus, Pencil, Plus, Sparkles, Target, Trash2, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { goalProgress, totalSavingsUntil } from '../lib/analytics';
import { diffDays, formatDate, todayISO } from '../lib/dates';
import { PALETTE } from '../lib/defaults';
import { formatPercent } from '../lib/money';
import type { SavingsGoal } from '../lib/types';
import { useMoney } from '../components/hooks';
import { Card, ConfirmDialog, EmptyState, Field, Modal, MoneyInput, PageHeader, Progress, Segmented, cx, resizeImage } from '../components/ui';
import { useToast } from '../components/Toast';

function GoalForm({ open, onClose, editing }: { open: boolean; onClose(): void; editing: SavingsGoal | null }) {
  const { data, addGoal, updateGoal, addContribution } = useFinance();
  const toast = useToast();
  const [name, setName] = useState('');
  const [target, setTarget] = useState<number | null>(null);
  const [date, setDate] = useState('');
  const [description, setDescription] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [color, setColor] = useState(PALETTE[0]);
  const [initial, setInitial] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setName(editing?.name ?? ''); setTarget(editing?.target_amount ?? null); setDate(editing?.target_date ?? '');
    setDescription(editing?.description ?? ''); setImage(editing?.image_url ?? null); setColor(editing?.color ?? PALETTE[0]);
    setInitial(null); setErr({});
  }, [open, editing]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!name.trim()) er.name = 'Hedefine bir isim ver.';
    if (!target || target <= 0) er.target = 'Hedef tutarını gir.';
    setErr(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const payload = { name: name.trim(), target_amount: target!, target_date: date || null, description: description.trim() || null, image_url: image, color };
      if (editing) await updateGoal(editing.id, payload);
      else {
        const g = await addGoal(payload);
        if (initial && initial > 0) await addContribution({ goal_id: g.id, amount: initial, date: todayISO(), note: 'Başlangıç birikimi' });
      }
      onClose();
    } catch { /* toast */ } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Hedefi düzenle' : 'Yeni birikim hedefi ✨'}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Vazgeç</button>
        <button className="btn-primary" type="submit" form="goal-form" disabled={busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}Kaydet
        </button>
      </>}>
      <form id="goal-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Hedef adı" error={err.name} className="sm:col-span-2">
          <input className="input" value={name} maxLength={80} autoFocus placeholder="ör. Hayalimdeki Laptop ♡" onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Hedef tutarı" error={err.target}><MoneyInput value={target} onChange={setTarget} currency={data.settings.currency} /></Field>
        <Field label="Hedef tarihi (isteğe bağlı)"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        {!editing && (
          <Field label="Mevcut birikim (isteğe bağlı)" className="sm:col-span-2" hint="Bu hedef için zaten biriktirdiğin bir tutar varsa ekleyebilirsin.">
            <MoneyInput value={initial} onChange={setInitial} currency={data.settings.currency} />
          </Field>
        )}
        <Field label="Açıklama" className="sm:col-span-2">
          <input className="input" value={description} maxLength={200} placeholder="Bu hedef senin için neden önemli?" onChange={(e) => setDescription(e.target.value)} />
        </Field>
        <div>
          <span className="label">Renk</span>
          <div className="flex flex-wrap gap-2">
            {PALETTE.slice(0, 10).map((c) => (
              <button type="button" key={c} onClick={() => setColor(c)} aria-label={c}
                className={cx('h-7 w-7 rounded-full ring-offset-2 ring-offset-surface', color === c && 'ring-2 ring-ink/40')} style={{ background: c }} />
            ))}
          </div>
        </div>
        <div>
          <span className="label">Görsel (isteğe bağlı)</span>
          <div className="flex items-center gap-3">
            {image ? (
              <div className="relative">
                <img src={image} alt="" className="h-14 w-20 rounded-xl object-cover" />
                <button type="button" className="absolute -right-2 -top-2 rounded-full bg-surface p-0.5 shadow" onClick={() => setImage(null)} aria-label="Görseli kaldır"><X className="h-3.5 w-3.5" /></button>
              </div>
            ) : <span className="flex h-14 w-20 items-center justify-center rounded-xl bg-blush text-muted"><ImageOff className="h-4 w-4" /></span>}
            <label className="btn-outline cursor-pointer px-3 py-2 text-xs">
              <Camera className="h-3.5 w-3.5" />Seç
              <input type="file" accept="image/*" className="hidden" onChange={async (e) => {
                const f = e.target.files?.[0]; e.target.value = '';
                if (!f) return;
                try { setImage(await resizeImage(f, 640, 0.75)); } catch (er) { toast.show((er as Error).message, 'error'); }
              }} />
            </label>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function MoveModal({ goal, onClose }: { goal: SavingsGoal | null; onClose(): void }) {
  const { data, addContribution } = useFinance();
  const money = useMoney();
  const [mode, setMode] = useState<'add' | 'withdraw'>('add');
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (goal) { setMode('add'); setAmount(null); setDate(todayISO()); setNote(''); setErr(''); } }, [goal]);
  if (!goal) return null;
  const p = goalProgress(data, goal);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || amount <= 0) return setErr('Bir tutar gir.');
    if (mode === 'withdraw' && amount > p.saved) return setErr(`Bu hedefte en fazla ${money(p.saved)} bulunuyor.`);
    setBusy(true);
    try {
      await addContribution({ goal_id: goal.id, amount: mode === 'add' ? amount : -amount, date, note: note.trim() || null });
      onClose();
    } catch { /* toast */ } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={onClose} title={goal.name}
      footer={<><button className="btn-ghost" onClick={onClose}>Vazgeç</button>
        <button className="btn-primary" type="submit" form="move-form" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{mode === 'add' ? 'Para ekle' : 'Para çek'}</button></>}>
      <form id="move-form" onSubmit={submit} className="space-y-4">
        <Segmented value={mode} onChange={setMode} options={[{ value: 'add', label: 'Para ekle' }, { value: 'withdraw', label: 'Para çek' }]} />
        <p className="text-sm text-muted">Şu an biriken: <span className="font-semibold text-ink">{money(p.saved)}</span> · Kalan: <span className="font-semibold text-ink">{money(p.remaining)}</span></p>
        <Field label="Tutar" error={err}><MoneyInput value={amount} onChange={setAmount} currency={data.settings.currency} autoFocus /></Field>
        <Field label="Tarih"><input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Not (isteğe bağlı)"><input className="input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={mode === 'add' ? 'ör. Prim geldi ♡' : 'ör. Acil bir ihtiyaç'} /></Field>
      </form>
    </Modal>
  );
}

function HistoryModal({ goal, onClose }: { goal: SavingsGoal | null; onClose(): void }) {
  const { data, deleteContribution } = useFinance();
  const money = useMoney();
  if (!goal) return null;
  const items = data.savings_contributions.filter((c) => c.goal_id === goal.id).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <Modal open onClose={onClose} title={`${goal.name} · hareketler`}>
      {items.length === 0 ? <EmptyState title="Henüz hareket yok" text="İlk adımı atmak için “Para ekle”yi kullanabilirsin." /> : (
        <div className="divide-y divide-line">
          {items.map((c) => (
            <div key={c.id} className="flex items-center gap-3 py-2.5">
              <span className={cx('flex h-8 w-8 items-center justify-center rounded-lg', c.amount > 0 ? 'bg-sage/15 text-[#5d7a62]' : 'bg-peach/20 text-[#a7683a]')}>
                {c.amount > 0 ? <Plus className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
              </span>
              <div className="flex-1">
                <p className="text-sm font-semibold tabular-nums">{money(c.amount, { sign: true })}</p>
                <p className="text-xs text-muted">{formatDate(c.date)}{c.note ? ` · ${c.note}` : ''}{c.transaction_id ? ' · gider kaydından' : ''}</p>
              </div>
              {!c.transaction_id && <button className="icon-btn h-8 w-8 hover:text-danger" onClick={() => deleteContribution(c.id)} aria-label="Sil"><Trash2 className="h-3.5 w-3.5" /></button>}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

export default function Goals() {
  const { data, deleteGoal } = useFinance();
  const money = useMoney();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<SavingsGoal | null>(null);
  const [moving, setMoving] = useState<SavingsGoal | null>(null);
  const [history, setHistory] = useState<SavingsGoal | null>(null);
  const [deleting, setDeleting] = useState<SavingsGoal | null>(null);

  const goals = useMemo(() => [...data.savings_goals].sort((a, b) => Number(!!a.completed_at) - Number(!!b.completed_at)), [data.savings_goals]);
  const totalTarget = data.savings_goals.reduce((a, g) => a + g.target_amount, 0);
  const totalSaved = data.savings_goals.reduce((a, g) => a + goalProgress(data, g).saved, 0);

  return (
    <div>
      <PageHeader title="Birikim Hedeflerim" subtitle="Hayallerine isim ver, adım adım yaklaş."
        actions={<button className="btn-primary" onClick={() => { setEditing(null); setFormOpen(true); }}><Plus className="h-4 w-4" />Yeni hedef</button>} />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="card p-5"><p className="text-xs font-semibold uppercase tracking-wide text-muted">Toplam birikim</p><p className="mt-1 font-display text-2xl font-bold tabular-nums">{money(totalSavingsUntil(data))}</p><p className="text-xs text-muted">hedefler + birikim türündeki giderler</p></div>
        <div className="card p-5"><p className="text-xs font-semibold uppercase tracking-wide text-muted">Hedeflerde biriken</p><p className="mt-1 font-display text-2xl font-bold tabular-nums">{money(totalSaved)}</p><p className="text-xs text-muted">{money(totalTarget)} hedefin {totalTarget ? formatPercent(totalSaved / totalTarget) : '%0'}'i</p></div>
        <div className="card p-5"><p className="text-xs font-semibold uppercase tracking-wide text-muted">Tamamlanan hedef</p><p className="mt-1 font-display text-2xl font-bold">{data.savings_goals.filter((g) => g.completed_at).length} / {data.savings_goals.length}</p><p className="text-xs text-muted">Her biri kendine verdiğin bir söz ♡</p></div>
      </div>

      {goals.length === 0 ? (
        <Card><EmptyState icon={<Target className="h-5 w-5" />} title="İlk hedefini oluştur" text="Yeni telefon, tatil, acil durum fonu… Küçük birikimler büyük hayallerin başlangıcıdır."
          action={<button className="btn-primary" onClick={() => setFormOpen(true)}>Hedef oluştur</button>} /></Card>
      ) : (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {goals.map((g) => {
            const p = goalProgress(data, g);
            const daysLeft = g.target_date ? diffDays(g.target_date, todayISO()) : null;
            const monthsLeft = daysLeft && daysLeft > 0 ? Math.max(1, Math.ceil(daysLeft / 30)) : null;
            return (
              <div key={g.id} className={cx('card card-hover overflow-hidden', g.completed_at && 'ring-2 ring-sage/40')}>
                <div className="relative h-32" style={{ background: g.image_url ? undefined : `linear-gradient(135deg, ${g.color}22, ${g.color}55)` }}>
                  {g.image_url && <img src={g.image_url} alt="" className="h-full w-full object-cover" />}
                  {!g.image_url && <Sparkles className="absolute bottom-4 right-5 h-8 w-8" style={{ color: g.color }} />}
                  {g.completed_at && <span className="chip absolute left-4 top-4 bg-surface text-[#5d7a62] shadow"><Sparkles className="h-3 w-3" />Tamamlandı</span>}
                  <div className="absolute right-3 top-3 flex gap-1">
                    <button className="icon-btn h-8 w-8 bg-surface/90" onClick={() => { setEditing(g); setFormOpen(true); }} aria-label="Düzenle"><Pencil className="h-3.5 w-3.5" /></button>
                    <button className="icon-btn h-8 w-8 bg-surface/90 hover:text-danger" onClick={() => setDeleting(g)} aria-label="Sil"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
                <div className="p-5">
                  <h3 className="truncate text-lg font-bold">{g.name}</h3>
                  {g.description && <p className="mt-0.5 line-clamp-2 text-xs text-muted">{g.description}</p>}
                  <div className="mt-4 flex items-baseline justify-between">
                    <span className="font-display text-xl font-bold tabular-nums">{money(p.saved)}</span>
                    <span className="text-sm text-muted">/ {money(g.target_amount)}</span>
                  </div>
                  <div className="mt-2"><Progress ratio={p.ratio} color={g.color} height="h-3" /></div>
                  <div className="mt-2 flex justify-between text-xs">
                    <span className="font-semibold" style={{ color: g.color }}>İlerleme: %{Math.floor(Math.min(1, p.ratio) * 100)}</span>
                    {g.target_date && (
                      <span className="flex items-center gap-1 text-muted"><CalendarDays className="h-3 w-3" />{formatDate(g.target_date)}{daysLeft != null && daysLeft >= 0 && !g.completed_at ? ` · ${daysLeft} gün` : ''}</span>
                    )}
                  </div>
                  {!g.completed_at && monthsLeft && p.remaining > 0 && (
                    <p className="mt-3 rounded-xl bg-cream px-3 py-2 text-xs text-muted">
                      Hedef tarihine ulaşmak için ayda yaklaşık <span className="font-semibold text-ink">{money(Math.ceil(p.remaining / monthsLeft / 100) * 100)}</span> ayırman yeterli.
                    </p>
                  )}
                  <div className="mt-4 flex gap-2">
                    <button className="btn-primary flex-1 py-2" onClick={() => setMoving(g)}><Plus className="h-4 w-4" />Para ekle / çek</button>
                    <button className="btn-outline px-3 py-2" onClick={() => setHistory(g)} aria-label="Hareketler"><History className="h-4 w-4" /></button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <GoalForm open={formOpen} editing={editing} onClose={() => setFormOpen(false)} />
      <MoveModal goal={moving} onClose={() => setMoving(null)} />
      <HistoryModal goal={history} onClose={() => setHistory(null)} />
      <ConfirmDialog open={!!deleting} title="Hedefi sil" onClose={() => setDeleting(null)}
        message={`“${deleting?.name}” hedefini ve tüm birikim hareketlerini silmek istediğine emin misin? Bu işlem geri alınamaz.`}
        onConfirm={() => deleteGoal(deleting!.id)} />
    </div>
  );
}
