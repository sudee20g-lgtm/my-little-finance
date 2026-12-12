import { useEffect, useMemo, useState } from 'react';
import { CalendarClock, CreditCard, Layers, Pencil, Plus, Trash2, Wifi } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { cardSummary, installmentStatus, installmentAmount, installmentDueDate, type CardSummary } from '../lib/insights';
import { cardsOf, PAYMENT_METHODS, paymentValue } from '../lib/defaults';
import { formatDate } from '../lib/dates';
import { useCategory, useMoney } from '../components/hooks';
import { CategoryBadge, ConfirmDialog, EmptyState, Field, Modal, MoneyInput, PageHeader, Progress, Toggle, cx } from '../components/ui';
import { DateInput, Select } from '../components/pickers';
import { TransactionFormModal } from '../components/TransactionForm';
import { useToast } from '../components/Toast';
import type { Installment, PaymentCard, PaymentMethod } from '../lib/types';

const DAYS = Array.from({ length: 28 }, (_, i) => ({ value: String(i + 1), label: `Her ayın ${i + 1}’i` }));

export default function CardsPage() {
  const { data, saveSettings, deleteInstallment } = useFinance();
  const money = useMoney();
  const toast = useToast();
  const cards = cardsOf(data.settings);
  const summaries = useMemo(() => cards.map((c) => cardSummary(data, c)), [data, cards]);
  const [editCard, setEditCard] = useState<PaymentCard | 'new' | null>(null);
  const [removeCard, setRemoveCard] = useState<PaymentCard | null>(null);
  const [newInst, setNewInst] = useState(false);
  const [editInst, setEditInst] = useState<Installment | null>(null);
  const [removeInst, setRemoveInst] = useState<Installment | null>(null);
  const [alsoPayments, setAlsoPayments] = useState(false);

  const installments = [...data.installments].sort((a, b) => Number(installmentStatus(data, a).done) - Number(installmentStatus(data, b).done) || b.first_date.localeCompare(a.first_date));
  const activeInst = installments.filter((i) => !installmentStatus(data, i).done);
  const monthlyInst = activeInst.reduce((a, i) => a + (installmentStatus(data, i).next?.amount ?? 0), 0);
  const remainingInst = activeInst.reduce((a, i) => a + installmentStatus(data, i).remaining, 0);

  const saveCards = async (next: PaymentCard[]) => {
    try { await saveSettings({ cards: next }); } catch (e) { toast.show((e as Error).message, 'error'); throw e; }
  };

  return (
    <div>
      <PageHeader title="Kartlarım" subtitle="Kartlarının bu ayki durumu, ekstre tarihleri ve taksitlerin tek yerde."
        actions={<>
          <button className="btn-outline" onClick={() => setNewInst(true)}><Layers className="h-4 w-4" />Taksitli alışveriş</button>
          <button className="btn-primary" onClick={() => setEditCard('new')}><Plus className="h-4 w-4" />Kart ekle</button>
        </>} />

      {cards.length === 0 ? (
        <EmptyState icon={<CreditCard className="h-5 w-5" />} title="Henüz kart eklemedin" text="Kartlarını eklersen harcama eklerken seçebilir, her kartın durumunu burada görebilirsin."
          action={<button className="btn-primary" onClick={() => setEditCard('new')}>İlk kartını ekle</button>} />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
          {summaries.map((s) => <CardTile key={s.card.id} s={s} onEdit={() => setEditCard(s.card)} onRemove={() => setRemoveCard(s.card)} />)}
        </div>
      )}

      <section className="mt-8">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold">Taksitlerim</h2>
            <p className="text-xs text-muted">
              {activeInst.length ? <>Devam eden {activeInst.length} taksit · bu ay <b className="text-ink">{money(monthlyInst)}</b> · kalan toplam <b className="text-ink">{money(remainingInst)}</b></> : 'Taksitler her ay kendiliğinden giderlerine eklenir.'}
            </p>
          </div>
          <button className="btn-soft" onClick={() => setNewInst(true)}><Plus className="h-4 w-4" />Taksit ekle</button>
        </div>
        {installments.length === 0 ? (
          <EmptyState icon={<Layers className="h-5 w-5" />} title="Taksitli alışverişin yok" text="Harcama eklerken “Taksitli alışveriş”i açman yeterli; her ay bir taksit kendiliğinden düşer." />
        ) : (
          <div className="grid gap-3 lg:grid-cols-2">
            {installments.map((i) => <InstallmentRow key={i.id} ins={i} onEdit={() => setEditInst(i)} onRemove={() => { setAlsoPayments(false); setRemoveInst(i); }} />)}
          </div>
        )}
      </section>

      <CardModal card={editCard} onClose={() => setEditCard(null)}
        onSave={async (c) => {
          const exists = cards.some((x) => x.id === c.id);
          await saveCards(exists ? cards.map((x) => (x.id === c.id ? c : x)) : [...cards, c]);
          setEditCard(null);
        }} />
      <ConfirmDialog open={!!removeCard} title="Kartı kaldır" confirmLabel="Kaldır" onClose={() => setRemoveCard(null)}
        message={<>“{removeCard?.name}” listeden kalkacak. Bu kartla girdiğin işlemler silinmez, yalnızca kart adı yerine ödeme türü görünür.</>}
        onConfirm={() => saveCards(cards.filter((x) => x.id !== removeCard!.id))} />
      <TransactionFormModal open={newInst} type="expense" installment onClose={() => setNewInst(false)} />
      <InstallmentModal ins={editInst} onClose={() => setEditInst(null)} />
      <ConfirmDialog open={!!removeInst} title="Taksit planını sil" onClose={() => setRemoveInst(null)}
        message={<div className="space-y-3">
          <p>“{removeInst?.title}” için yeni taksit eklenmeyecek.</p>
          <label className="flex items-center justify-between gap-3 rounded-xl bg-cream px-3 py-2.5 text-sm">
            Giderlere eklenmiş taksitleri de sil
            <Toggle checked={alsoPayments} onChange={setAlsoPayments} label="Taksitleri de sil" />
          </label>
        </div>}
        onConfirm={() => deleteInstallment(removeInst!.id, alsoPayments)} />
    </div>
  );
}

function CardTile({ s, onEdit, onRemove }: { s: CardSummary; onEdit(): void; onRemove(): void }) {
  const money = useMoney();
  const cat = useCategory();
  const credit = s.card.kind === 'credit_card';
  const st = s.statement;
  const limit = s.card.limit ?? 0;
  const ratio = limit && s.used != null ? s.used / limit : 0;
  return (
    <div className="card overflow-hidden p-0">
      {/* Kartın kendisi */}
      <div className={cx('relative m-4 overflow-hidden rounded-2xl p-5 text-white shadow-lift',
        credit ? 'bg-gradient-to-br from-[#5B102A] via-[#800F35] to-[#C2577A]' : 'bg-gradient-to-br from-[#C2577A] via-[#E48FA8] to-[#E9B68D]')}>
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white/10" />
        <div className="absolute -bottom-16 right-10 h-40 w-40 rounded-full bg-white/10" />
        <div className="relative flex items-start justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-widest text-white/70">{credit ? 'Kredi kartı' : 'Banka kartı'}</p>
            <p className="mt-1 font-display text-lg font-semibold">{s.card.name}</p>
          </div>
          <Wifi className="h-5 w-5 rotate-90 text-white/70" />
        </div>
        <div className="relative mt-6 flex items-end justify-between">
          <div>
            <p className="text-[11px] text-white/70">Bu ay</p>
            <p className="font-display text-2xl font-bold tabular-nums">{money(s.monthSpend)}</p>
          </div>
          <span className="flex">
            <span className="h-7 w-7 rounded-full bg-white/40" />
            <span className="-ml-3 h-7 w-7 rounded-full bg-white/25" />
          </span>
        </div>
      </div>

      <div className="space-y-3 px-5 pb-5">
        {credit && st ? (
          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl bg-cream px-3 py-2">
              <p className="text-[11px] text-muted">Dönem içi harcama</p>
              <p className="font-semibold tabular-nums">{money(st.periodSpend)}</p>
              <p className="text-[11px] text-muted">kesim {formatDate(st.nextCut)}</p>
            </div>
            <div className={cx('rounded-xl px-3 py-2', st.daysToDue != null && st.daysToDue >= 0 && st.daysToDue <= 3 && st.lastStatement ? 'bg-peach/25' : 'bg-cream')}>
              <p className="text-[11px] text-muted">Son ekstre</p>
              <p className="font-semibold tabular-nums">{money(st.lastStatement)}</p>
              <p className="text-[11px] text-muted">
                {st.dueDate ? (st.daysToDue! < 0 ? `son ödeme ${formatDate(st.dueDate)} geçti` : st.daysToDue === 0 ? 'son ödeme bugün' : `son ödeme ${formatDate(st.dueDate)} · ${st.daysToDue} gün`) : 'son ödeme günü girilmedi'}
              </p>
            </div>
          </div>
        ) : credit ? (
          <button className="w-full rounded-xl border border-dashed border-burgundy/25 px-3 py-2.5 text-left text-xs text-muted hover:bg-blush/50" onClick={onEdit}>
            <CalendarClock className="mr-1.5 inline h-3.5 w-3.5 text-burgundy" />Hesap kesim ve son ödeme gününü ekle, ekstreni hesaplayayım.
          </button>
        ) : null}

        {credit && limit > 0 && s.used != null && (
          <div>
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-muted">Limit kullanımı</span>
              <span className="tabular-nums"><b>{money(s.used)}</b> / {money(limit)}</span>
            </div>
            <Progress ratio={ratio} color={ratio > 0.9 ? '#E9B68D' : '#800F35'} />
            <p className="mt-1 text-[11px] text-muted">Kullanılabilir {money(Math.max(0, limit - s.used))}{s.futureInstallments ? ` · ${money(s.futureInstallments)} gelecek taksit dahil` : ''}</p>
          </div>
        )}

        {s.activeInstallments.length > 0 && (
          <p className="text-xs text-muted"><Layers className="mr-1 inline h-3.5 w-3.5 text-burgundy" />{s.activeInstallments.length} devam eden taksit · kalan {money(s.futureInstallments)}</p>
        )}

        <div>
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">Son harcamalar</p>
          {s.txs.length === 0 ? <p className="text-xs text-muted">Bu kartla henüz harcama girmedin.</p> : (
            <ul className="space-y-1.5">
              {s.txs.slice(0, 3).map((t) => (
                <li key={t.id} className="flex items-center gap-2 text-sm">
                  <CategoryBadge category={cat(t.category_id)} size="sm" />
                  <span className="min-w-0 flex-1 truncate">{t.title}</span>
                  <span className="text-xs text-muted">{formatDate(t.date).slice(0, 5)}</span>
                  <span className="font-semibold tabular-nums text-expense">−{money(t.amount, { compact: true })}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex justify-end gap-1 border-t border-line pt-3">
          <button className="btn-ghost px-3 py-1.5 text-xs" onClick={onEdit}><Pencil className="h-3.5 w-3.5" />Düzenle</button>
          <button className="btn-ghost px-3 py-1.5 text-xs hover:text-danger" onClick={onRemove}><Trash2 className="h-3.5 w-3.5" />Kaldır</button>
        </div>
      </div>
    </div>
  );
}

function InstallmentRow({ ins, onEdit, onRemove }: { ins: Installment; onEdit(): void; onRemove(): void }) {
  const { data } = useFinance();
  const money = useMoney();
  const cat = useCategory();
  const st = installmentStatus(data, ins);
  const card = cardsOf(data.settings).find((c) => c.id === ins.card_id);
  return (
    <div className={cx('card flex items-start gap-3 p-4', st.done && 'opacity-70')}>
      <CategoryBadge category={cat(ins.category_id)} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-semibold">{ins.title}</p>
            <p className="text-xs text-muted">{card?.name ?? (ins.payment_method ? PAYMENT_METHODS[ins.payment_method] : 'Ödeme yöntemi yok')} · {ins.count} × {money(installmentAmount(ins, 1))}</p>
          </div>
          <p className="shrink-0 text-right font-semibold tabular-nums">{money(ins.total_amount)}</p>
        </div>
        <div className="mt-2.5">
          <Progress ratio={st.paid / ins.count} height="h-2" />
          <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-xs text-muted">
            <span><b className="text-ink">{st.paid}/{ins.count}</b> taksit ödendi{st.remaining ? ` · kalan ${money(st.remaining)}` : ''}</span>
            <span>{st.next ? `Sıradaki: ${formatDate(st.next.date)}` : 'Tamamlandı ♡'}</span>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <button className="icon-btn h-8 w-8" onClick={onEdit} aria-label="Düzenle"><Pencil className="h-3.5 w-3.5" /></button>
        <button className="icon-btn h-8 w-8 hover:text-danger" onClick={onRemove} aria-label="Sil"><Trash2 className="h-3.5 w-3.5" /></button>
      </div>
    </div>
  );
}

function CardModal({ card, onClose, onSave }: { card: PaymentCard | 'new' | null; onClose(): void; onSave(c: PaymentCard): Promise<void> }) {
  const { data } = useFinance();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<PaymentCard['kind']>('credit_card');
  const [cut, setCut] = useState('');
  const [due, setDue] = useState('');
  const [limit, setLimit] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const editing = card && card !== 'new' ? card : null;
  useEffect(() => {
    if (!card) return;
    setName(editing?.name ?? ''); setKind(editing?.kind ?? 'credit_card');
    setCut(editing?.statement_day ? String(editing.statement_day) : ''); setDue(editing?.due_day ? String(editing.due_day) : '');
    setLimit(editing?.limit ?? null); setErr('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setErr('Karta bir isim ver.'); return; }
    setBusy(true);
    try {
      await onSave({
        id: editing?.id ?? 'card-' + Date.now().toString(36), name: name.trim(), kind,
        statement_day: kind === 'credit_card' && cut ? Number(cut) : null,
        due_day: kind === 'credit_card' && due ? Number(due) : null,
        limit: kind === 'credit_card' ? limit : null,
      });
    } catch { /* bildirildi */ } finally { setBusy(false); }
  };
  return (
    <Modal open={!!card} onClose={onClose} title={editing ? 'Kartı düzenle' : 'Yeni kart'}
      footer={<><button className="btn-ghost" onClick={onClose}>Vazgeç</button><button className="btn-primary" form="card-form" disabled={busy}>Kaydet</button></>}>
      <form id="card-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Kart adı" error={err} className="sm:col-span-2"><input className="input" value={name} maxLength={40} autoFocus placeholder="ör. İş Bankası Kredi Kartı" onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Türü" className="sm:col-span-2">
          <Select value={kind} onChange={(v) => setKind(v as PaymentCard['kind'])} ariaLabel="Kart türü"
            options={[{ value: 'credit_card', label: 'Kredi kartı' }, { value: 'debit_card', label: 'Banka kartı' }]} />
        </Field>
        {kind === 'credit_card' && <>
          <Field label="Hesap kesim günü"><Select value={cut} onChange={setCut} ariaLabel="Hesap kesim günü" options={[{ value: '', label: 'Bilmiyorum / boş' }, ...DAYS]} /></Field>
          <Field label="Son ödeme günü"><Select value={due} onChange={setDue} ariaLabel="Son ödeme günü" options={[{ value: '', label: 'Bilmiyorum / boş' }, ...DAYS]} /></Field>
          <Field label="Kart limiti (isteğe bağlı)" className="sm:col-span-2" hint="Limit doluluğunu hesaplarken dönem içi harcama, ödenmemiş ekstre ve gelecek taksitler sayılır.">
            <MoneyInput value={limit} onChange={setLimit} currency={data.settings.currency} />
          </Field>
        </>}
      </form>
    </Modal>
  );
}

function InstallmentModal({ ins, onClose }: { ins: Installment | null; onClose(): void }) {
  const { data, updateInstallment } = useFinance();
  const money = useMoney();
  const [title, setTitle] = useState('');
  const [total, setTotal] = useState<number | null>(null);
  const [count, setCount] = useState('3');
  const [first, setFirst] = useState('');
  const [payment, setPayment] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!ins) return;
    setTitle(ins.title); setTotal(ins.total_amount); setCount(String(ins.count)); setFirst(ins.first_date);
    setPayment(paymentValue({ payment_method: ins.payment_method, card_id: ins.card_id ?? null }) || 'credit_card'); setCategoryId(ins.category_id ?? '');
  }, [ins]);
  const cards = cardsOf(data.settings);
  const n = Number(count);
  const paid = ins?.paid_count ?? 0;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ins || !title.trim() || !total) return;
    const card = payment.startsWith('card:') ? cards.find((c) => `card:${c.id}` === payment) : undefined;
    setBusy(true);
    try {
      await updateInstallment(ins.id, {
        title: title.trim(), total_amount: total, count: Math.max(n, paid), first_date: first,
        payment_method: card ? card.kind : (payment as PaymentMethod), card_id: card?.id ?? null, category_id: categoryId || null,
      });
      onClose();
    } catch { /* bildirildi */ } finally { setBusy(false); }
  };
  const counts = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 18, 24, 36].filter((x) => x >= Math.max(2, paid));
  return (
    <Modal open={!!ins} onClose={onClose} title="Taksit planını düzenle"
      footer={<><button className="btn-ghost" onClick={onClose}>Vazgeç</button><button className="btn-primary" form="inst-form" disabled={busy}>Kaydet</button></>}>
      <form id="inst-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Alışveriş adı" className="sm:col-span-2"><input className="input" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Toplam tutar"><MoneyInput value={total} onChange={setTotal} currency={data.settings.currency} /></Field>
        <Field label="Taksit sayısı"><Select value={count} onChange={setCount} ariaLabel="Taksit sayısı" options={counts.map((x) => ({ value: String(x), label: `${x} taksit` }))} /></Field>
        <Field label="İlk taksit tarihi"><DateInput value={first} onChange={setFirst} /></Field>
        <Field label="Ödeme yöntemi">
          <Select value={payment} onChange={setPayment} ariaLabel="Ödeme yöntemi" options={[
            ...cards.map((c) => ({ value: `card:${c.id}`, label: c.name, group: 'Kartlarım' })),
            ...Object.entries(PAYMENT_METHODS).map(([k, v]) => ({ value: k, label: v, group: 'Diğer yöntemler' })),
          ]} />
        </Field>
        <Field label="Kategori" className="sm:col-span-2">
          <Select value={categoryId} onChange={setCategoryId} ariaLabel="Kategori"
            options={[{ value: '', label: 'Kategorisiz' }, ...data.categories.filter((c) => c.kind === 'expense').map((c) => ({ value: c.id, label: c.name }))]} />
        </Field>
        {total ? (
          <p className="rounded-xl bg-cream px-4 py-3 text-xs text-muted sm:col-span-2">
            Aylık {money(installmentAmount({ total_amount: total, count: n }, 1))} · son taksit {formatDate(installmentDueDate({ first_date: first || todayFallback() }, n - 1))}.
            {paid > 0 && ' Giderlere eklenmiş taksitler de yeni plana göre güncellenir.'}
          </p>
        ) : null}
      </form>
    </Modal>
  );
}

const todayFallback = () => new Date().toISOString().slice(0, 10);
