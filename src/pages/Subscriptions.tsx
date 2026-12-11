import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Loader2, Pencil, Plus, Repeat, Trash2, TrendingUp } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { monthlySubscriptionTotal, subscriptionAmountAt } from '../lib/analytics';
import { diffDays, formatDate, todayISO } from '../lib/dates';
import { cardsOf, FREQUENCIES, PALETTE, PAYMENT_METHODS, paymentLabel, paymentValue } from '../lib/defaults';
import type { Frequency, PaymentMethod, Subscription } from '../lib/types';
import { useMoney } from '../components/hooks';
import { Card, ConfirmDialog, EmptyState, Field, Modal, MoneyInput, PageHeader, Toggle, cx } from '../components/ui';

function SubForm({ open, onClose, editing }: { open: boolean; onClose(): void; editing: Subscription | null }) {
  const { data, addSubscription, updateSubscription, changeSubscriptionPrice } = useFinance();
  const [priceFrom, setPriceFrom] = useState(todayISO());
  const [name, setName] = useState('');
  const [amount, setAmount] = useState<number | null>(null);
  const [frequency, setFrequency] = useState<Frequency>('monthly');
  const [start, setStart] = useState(todayISO());
  const [categoryId, setCategoryId] = useState<string>('');
  const [payment, setPayment] = useState<string>('credit_card');
  const cards = cardsOf(data.settings);
  const [color, setColor] = useState(PALETTE[0]);
  const [active, setActive] = useState(true);
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    const def = data.categories.find((c) => c.kind === 'expense' && c.name === 'Abonelikler')?.id ?? '';
    setName(editing?.name ?? ''); setAmount(editing?.amount ?? null); setFrequency(editing?.frequency ?? 'monthly');
    setStart(editing?.start_date ?? todayISO());
    setAmount(editing ? subscriptionAmountAt(editing, editing.next_payment_date) : null);
    setPriceFrom(editing?.next_payment_date ?? todayISO());
    setCategoryId(editing?.category_id ?? def); setPayment(editing ? paymentValue(editing) || 'credit_card' : 'credit_card');
    setColor(editing?.color ?? PALETTE[0]); setActive(editing?.active ?? true); setErr({});
  }, [open, editing, data.categories]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!name.trim()) er.name = 'Aboneliğe bir isim ver.';
    if (!amount) er.amount = 'Ücreti gir.';
    setErr(er);
    if (Object.keys(er).length) return;
    setBusy(true);
    try {
      const card = cards.find((c) => `card:${c.id}` === payment);
      const payload = { name: name.trim(), amount: amount!, frequency, start_date: start, next_payment_date: editing?.next_payment_date ?? start,
        category_id: categoryId || null, payment_method: card ? card.kind : (payment as PaymentMethod), card_id: card?.id ?? null, color, active };
      if (editing) {
        const oldPrice = subscriptionAmountAt(editing, editing.next_payment_date);
        const { amount: _a, ...rest } = payload;
        await updateSubscription(editing.id, rest);
        if (amount !== oldPrice) await changeSubscriptionPrice(editing.id, amount!, priceFrom < start ? start : priceFrom);
      } else await addSubscription(payload);
      onClose();
    } catch { /* toast */ } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Aboneliği düzenle' : 'Yeni abonelik'}
      footer={<><button className="btn-ghost" onClick={onClose}>Vazgeç</button>
        <button className="btn-primary" type="submit" form="sub-form" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Kaydet</button></>}>
      <form id="sub-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Abonelik adı" error={err.name}><input className="input" value={name} maxLength={80} autoFocus placeholder="ör. Spotify" onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Ücret" error={err.amount}><MoneyInput value={amount} onChange={setAmount} currency={data.settings.currency} /></Field>
        {editing && amount !== subscriptionAmountAt(editing, editing.next_payment_date) && amount != null && (
          <Field label="Yeni fiyat hangi ödemeden itibaren geçerli?" className="sm:col-span-2"
            hint="Bu tarihten önceki ödemeler eski fiyatta kalır; bu tarih ve sonrası yeni fiyatla kaydedilir.">
            <input type="date" className="input" value={priceFrom} min={start} onChange={(e) => setPriceFrom(e.target.value)} />
          </Field>
        )}
        <Field label="Ödeme sıklığı">
          <select className="input" value={frequency} onChange={(e) => setFrequency(e.target.value as Frequency)}>
            {Object.entries(FREQUENCIES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </Field>
        <Field label="Ödeme yöntemi">
          <select className="input" value={payment} onChange={(e) => setPayment(e.target.value)}>
            {cards.length > 0 && <optgroup label="Kartlarım">{cards.map((c) => <option key={c.id} value={`card:${c.id}`}>{c.name}</option>)}</optgroup>}
            <optgroup label="Diğer yöntemler">{Object.entries(PAYMENT_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</optgroup>
          </select>
        </Field>
        <Field label="İlk ödeme tarihi" className="sm:col-span-2"
          hint="Bu tarihten itibaren her ödeme günü, tutar giderlerine otomatik eklenir. Geçmiş tarih seçersen o günden bugüne kadarki ödemeler de eklenir.">
          <input type="date" className="input" value={start} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="Kategori">
          <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Kategorisiz</option>
            {data.categories.filter((c) => c.kind === 'expense').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <div className="flex items-end justify-between gap-3">
          <div>
            <span className="label">Renk</span>
            <div className="flex flex-wrap gap-1.5">
              {PALETTE.slice(0, 8).map((c) => <button type="button" key={c} onClick={() => setColor(c)} aria-label={c}
                className={cx('h-6 w-6 rounded-full ring-offset-2 ring-offset-surface', color === c && 'ring-2 ring-ink/40')} style={{ background: c }} />)}
            </div>
          </div>
        </div>
        <div className="flex items-center justify-between rounded-xl bg-cream px-4 py-3 sm:col-span-2">
          <span className="text-sm font-medium">Aktif abonelik</span>
          <Toggle checked={active} onChange={setActive} label="Aktif" />
        </div>
      </form>
    </Modal>
  );
}

export default function Subscriptions() {
  const { data, updateSubscription, deleteSubscription } = useFinance();
  const [raising, setRaising] = useState<Subscription | null>(null);
  const money = useMoney();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Subscription | null>(null);
  const [deleting, setDeleting] = useState<Subscription | null>(null);

  const subs = useMemo(() => [...data.subscriptions].sort((a, b) => Number(b.active) - Number(a.active) || a.next_payment_date.localeCompare(b.next_payment_date)), [data.subscriptions]);
  const monthly = monthlySubscriptionTotal(data);
  const today = todayISO();
  const paidCount = (id: string) => data.transactions.filter((t) => t.subscription_id === id).length;
  const paidTotal = (id: string) => data.transactions.filter((t) => t.subscription_id === id).reduce((a, t) => a + t.amount, 0);
  const upcoming = subs.filter((s) => s.active && diffDays(s.next_payment_date, today) <= 7);

  return (
    <div>
      <PageHeader title="Abonelikler" subtitle="Düzenli ödemelerini tek bakışta gör."
        actions={<button className="btn-primary" onClick={() => { setEditing(null); setFormOpen(true); }}><Plus className="h-4 w-4" />Abonelik ekle</button>} />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="card p-5"><p className="text-xs font-semibold uppercase tracking-wide text-muted">Aylık toplam</p><p className="mt-1 font-display text-2xl font-bold tabular-nums">{money(monthly)}</p><p className="text-xs text-muted">aktif aboneliklerin aylık karşılığı</p></div>
        <div className="card p-5"><p className="text-xs font-semibold uppercase tracking-wide text-muted">Yıllık karşılığı</p><p className="mt-1 font-display text-2xl font-bold tabular-nums">{money(monthly * 12)}</p><p className="text-xs text-muted">bu tempoda bir yıl</p></div>
        <div className="card p-5"><p className="text-xs font-semibold uppercase tracking-wide text-muted">Aktif / toplam</p><p className="mt-1 font-display text-2xl font-bold">{data.subscriptions.filter((s) => s.active).length} / {data.subscriptions.length}</p><p className="text-xs text-muted">{upcoming.length ? `${upcoming.length} ödeme 7 gün içinde` : 'Yakın tarihte ödeme yok'}</p></div>
      </div>

      <Card>
        {subs.length === 0 ? (
          <EmptyState icon={<Repeat className="h-5 w-5" />} title="Henüz abonelik eklemedin" text="Spotify, Netflix, iCloud… Düzenli ödemelerini ekleyerek aylık toplamını otomatik gör."
            action={<button className="btn-primary" onClick={() => setFormOpen(true)}>Abonelik ekle</button>} />
        ) : (
          <div className="-mx-2 divide-y divide-line/70">
            {subs.map((s) => {
              const d = diffDays(s.next_payment_date, today);
              return (
                <div key={s.id} className={cx('group flex flex-wrap items-center gap-3 px-2 py-3.5 xl:flex-nowrap', !s.active && 'opacity-60')}>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl font-display text-base font-bold text-white" style={{ background: s.color }}>
                    {s.name.charAt(0).toLocaleUpperCase('tr')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{s.name}</p>
                    {paidCount(s.id) > 0 && (
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-[#5d7a62]">
                        <CheckCircle2 className="h-3.5 w-3.5" />{paidCount(s.id)} ödeme giderlere eklendi · toplam {money(paidTotal(s.id))}
                      </p>
                    )}
                    {(() => { const c = s.price_changes?.[s.price_changes.length - 1]; return c && (
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-burgundy/80"><TrendingUp className="h-3.5 w-3.5" />Zam: {money(c.prev)} → {money(c.amount)} · {formatDate(c.from)} ödemesinden itibaren</p>
                    ); })()}
                    <p className="text-xs text-muted">
                      {FREQUENCIES[s.frequency].label} · {paymentLabel(s, cardsOf(data.settings))} · başlangıç {formatDate(s.start_date)}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-semibold tabular-nums">{money(subscriptionAmountAt(s, s.next_payment_date))}</p>
                    {s.frequency !== 'monthly' && <p className="text-[11px] text-muted">aylık ≈ {money(FREQUENCIES[s.frequency].perMonth(subscriptionAmountAt(s, s.next_payment_date)))}</p>}

                  </div>
                  <div className="w-full xl:w-44 xl:text-right">
                    {s.active ? (
                      <p className={cx('inline-flex items-center gap-1 text-xs', d < 0 ? 'text-[#a7683a]' : d <= 3 ? 'font-semibold text-burgundy' : 'text-muted')}>
                        <CalendarClock className="h-3.5 w-3.5" />sonraki: {formatDate(s.next_payment_date)} · {d <= 0 ? 'bugün' : `${d} gün sonra`}
                      </p>
                    ) : <span className="chip bg-blush text-muted">Pasif</span>}
                  </div>
                  <div className="flex items-center gap-1">
                    <button className="btn-soft px-2.5 py-1.5 text-xs" onClick={() => setRaising(s)} title="Fiyat değiştiyse yeni fiyatı ve başladığı tarihi gir">
                      <TrendingUp className="h-3.5 w-3.5" />Zam
                    </button>
                    <Toggle checked={s.active} onChange={(v) => updateSubscription(s.id, { active: v }).catch(() => undefined)} label="Aktif" />
                    <button className="icon-btn h-8 w-8" onClick={() => { setEditing(s); setFormOpen(true); }} aria-label="Düzenle"><Pencil className="h-3.5 w-3.5" /></button>
                    <button className="icon-btn h-8 w-8 hover:text-danger" onClick={() => setDeleting(s)} aria-label="Sil"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {subs.length > 0 && <p className="mt-4 text-xs text-muted">Her ödeme günü geldiğinde tutar giderlerine otomatik eklenir ve sonraki ödeme tarihi ilerler. Aynı ödeme iki kez kaydedilmez; bir ödemeyi giderlerden silersen geri eklenmez. Aboneliği pasif yaptığında ödeme eklenmez.</p>}
      </Card>

      <PriceModal sub={raising} onClose={() => setRaising(null)} />
      <SubForm open={formOpen} editing={editing} onClose={() => setFormOpen(false)} />
      <ConfirmDialog open={!!deleting} title="Aboneliği sil" onClose={() => setDeleting(null)}
        message={`“${deleting?.name}” aboneliğini silmek istediğine emin misin? Daha önce kaydedilmiş ödemeler giderlerinde kalır.`}
        onConfirm={() => deleteSubscription(deleting!.id)} />
    </div>
  );
}

/** Zam / fiyat değişikliği: eski ödemeler eski fiyatta kalır, seçilen tarihten itibaren yeni fiyat geçer. */
function PriceModal({ sub, onClose }: { sub: Subscription | null; onClose(): void }) {
  const { data, changeSubscriptionPrice } = useFinance();
  const money = useMoney();
  const [amount, setAmount] = useState<number | null>(null);
  const [from, setFrom] = useState(todayISO());
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!sub) return;
    setAmount(null);
    // Varsayılan: sıradaki ödeme; zam daha önce başladıysa tarih geriye alınabilir
    setFrom(sub.next_payment_date);
  }, [sub]);
  if (!sub) return null;
  const old = subscriptionAmountAt(sub, from);
  const affected = data.transactions.filter((t) => t.subscription_id === sub.id && t.date >= from).length;
  return (
    <Modal open={!!sub} onClose={onClose} title={<>{sub.name} · fiyat değişikliği</>}
      footer={<><button className="btn-ghost" onClick={onClose}>Vazgeç</button>
        <button className="btn-primary" type="submit" form="price-form" disabled={busy || !amount}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Kaydet</button></>}>
      <form id="price-form" className="grid gap-4" onSubmit={async (e) => {
        e.preventDefault(); if (!amount) return;
        setBusy(true);
        try { await changeSubscriptionPrice(sub.id, amount, from < sub.start_date ? sub.start_date : from); onClose(); } catch { /* toast */ } finally { setBusy(false); }
      }}>
        <p className="text-sm text-muted">O tarihteki fiyat: <b className="text-ink">{money(old)}</b></p>
        <Field label="Yeni fiyat"><MoneyInput value={amount} onChange={setAmount} currency={data.settings.currency} /></Field>
        <Field label="Hangi ödemeden itibaren geçerli?"
          hint={affected ? `Bu tarih ve sonrasındaki ${affected} kayıtlı ödeme yeni fiyata güncellenecek; öncekiler eski fiyatta kalır.` : 'Bu tarihten önceki ödemeler eski fiyatta kalır.'}>
          <input type="date" className="input" value={from} min={sub.start_date} onChange={(e) => setFrom(e.target.value)} />
        </Field>
      </form>
    </Modal>
  );
}
