import { useEffect, useMemo, useState } from 'react';
import { Camera, CreditCard, Heart, Loader2, Plus, Repeat, Sparkles, Trash2, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { cardsOf, PAYMENT_METHODS, paymentValue, SPENDING_TYPES } from '../lib/defaults';
import { formatDate, todayISO } from '../lib/dates';
import { installmentAmount, installmentDueDate, suggestCategory } from '../lib/insights';
import { formatMoney } from '../lib/money';
import type { PaymentMethod, SpendingType, Transaction, TxType } from '../lib/types';
import { CategoryIcon, cx, Field, Modal, MoneyInput, Toggle, resizeImage } from './ui';
import { useToast } from './Toast';
import { CategoryFormModal } from './CategoryForm';
import { DateInput, Select } from './pickers';

interface Props {
  open: boolean;
  onClose(): void;
  type: TxType;
  editing?: Transaction | null;
  defaultDate?: string;
  /** Yeni kayıt için önceden doldurulacak alanlar (ör. dilek listesinden) */
  prefill?: Partial<Transaction> | null;
  /** Form taksitli alışveriş açık başlasın */
  installment?: boolean;
}

const INSTALLMENT_COUNTS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 18, 24, 36];

export function TransactionFormModal({ open, onClose, type: initialType, editing, defaultDate, prefill, installment }: Props) {
  const { data, addTransaction, updateTransaction, addInstallment } = useFinance();
  const toast = useToast();
  const [type, setType] = useState<TxType>(initialType);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [date, setDate] = useState(todayISO());
  const [payment, setPayment] = useState<string>('debit_card');
  const [spendingType, setSpendingType] = useState<SpendingType>('essential');
  const [description, setDescription] = useState('');
  const [note, setNote] = useState('');
  const [recurring, setRecurring] = useState(false);
  const [goalId, setGoalId] = useState<string>('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [catModal, setCatModal] = useState(false);
  const [isInstallment, setIsInstallment] = useState(false);
  const [instCount, setInstCount] = useState('3');
  const [receipt, setReceipt] = useState<string | null>(null);
  const [viewReceipt, setViewReceipt] = useState(false);
  // Kategori elle seçildiyse otomatik öneri artık dokunmaz
  const [catTouched, setCatTouched] = useState(false);
  const [payTouched, setPayTouched] = useState(false);
  const [suggested, setSuggested] = useState<'history' | 'keyword' | null>(null);

  useEffect(() => {
    if (!open) return;
    const t = editing ?? (prefill as Transaction | undefined);
    setType(t?.type ?? initialType);
    setTitle(t?.title ?? '');
    setAmount(t?.amount ?? null);
    setCategoryId(t?.category_id ?? null);
    setDate(t?.date ?? defaultDate ?? todayISO());
    setPayment(t ? paymentValue(t) || 'debit_card' : (initialType === 'income' ? 'transfer' : 'debit_card'));
    setSpendingType(t?.spending_type ?? 'essential');
    setDescription(t?.description ?? '');
    setNote(t?.note ?? '');
    setRecurring(t?.is_recurring ?? false);
    setGoalId(editing ? data.savings_contributions.find((c) => c.transaction_id === editing.id)?.goal_id ?? '' : '');
    setReceipt(t?.receipt_url ?? null);
    setIsInstallment(!!installment && !editing);
    setInstCount('3');
    setCatTouched(!!t?.category_id);
    setPayTouched(!!editing);
    setSuggested(null);
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, initialType, defaultDate, prefill]);

  const onTitle = (v: string) => {
    setTitle(v);
    if (catTouched || editing) return;
    const sug = suggestCategory(data, type, v);
    if (!sug) { if (suggested) { setCategoryId(null); setSuggested(null); } return; }
    setCategoryId(sug.categoryId);
    setSuggested(sug.reason);
    if (sug.from && !payTouched) {
      const pv = paymentValue(sug.from);
      if (pv) setPayment(pv);
      if (sug.from.spending_type) setSpendingType(sug.from.spending_type);
    }
  };

  const pickReceipt = async (file: File | undefined) => {
    if (!file) return;
    try { setReceipt(await resizeImage(file, 1100, 0.72)); } catch (e) { toast.show((e as Error).message, 'error'); }
  };

  const cards = cardsOf(data.settings);
  const categories = useMemo(() => data.categories.filter((c) => c.kind === type).sort((a, b) => a.sort_order - b.sort_order), [data.categories, type]);
  const isGenerated = !!editing?.recurrence_source_id;
  const instPlan = editing?.installment_id ? data.installments.find((i) => i.id === editing.installment_id) : null;
  const canInstallment = type === 'expense' && !editing;
  const count = Number(instCount);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!title.trim()) errs.title = type === 'income' ? 'Gelire bir isim ver.' : 'Harcamaya bir isim ver.';
    if (!amount || amount <= 0) errs.amount = 'Geçerli bir tutar gir (ör. 1.250,50).';
    if (!categoryId) errs.category = 'Bir kategori seç.';
    if (!date) errs.date = 'Tarih seç.';
    setErrors(errs);
    if (Object.keys(errs).length) {
      // Uyarı görünmeyen bir yerde kalmasın
      setTimeout(() => document.querySelector('#tx-form [data-error]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);
      return;
    }
    const card = payment.startsWith('card:') ? cards.find((c) => `card:${c.id}` === payment) : undefined;
    const payload = {
      type, title: title.trim(), amount: amount!, category_id: categoryId, date,
      payment_method: card ? card.kind : (payment as PaymentMethod),
      card_id: card ? card.id : null,
      spending_type: type === 'expense' ? spendingType : null,
      description: description.trim() || null,
      note: note.trim() || null,
      is_recurring: isGenerated ? false : recurring,
    };
    const link = type === 'expense' && spendingType === 'savings' ? goalId || null : null;
    setBusy(true);
    try {
      if (canInstallment && isInstallment) {
        await addInstallment({
          title: payload.title, total_amount: payload.amount, count, first_date: date, category_id: categoryId,
          payment_method: payload.payment_method, card_id: payload.card_id, spending_type: spendingType, note: payload.note,
        });
        onClose();
        return;
      }
      if (editing) await updateTransaction(editing.id, { ...payload, receipt_url: receipt }, link);
      else await addTransaction({ ...payload, receipt_url: receipt, recurring_last_month: null, recurrence_source_id: null, occurrence_month: null, subscription_id: null }, link);
      onClose();
    } catch { /* hata bildirimi gösterildi */ } finally { setBusy(false); }
  };

  const label = type === 'income' ? 'Gelir' : 'Harcama';
  const activeGoals = data.savings_goals;

  return (
    <>
      <Modal open={open} onClose={onClose} wide
        title={<>{editing ? `${label} düzenle` : `Yeni ${label.toLocaleLowerCase('tr')}`} <Heart className="h-4 w-4 text-burgundy/60" /></>}
        footer={<>
          <button type="button" className="btn-ghost" onClick={onClose}>Vazgeç</button>
          <button type="submit" form="tx-form" className="btn-primary" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />}{editing ? 'Kaydet' : 'Ekle'}
          </button>
        </>}>
        <form id="tx-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          {!editing && (
            <div className="sm:col-span-2">
              <div className="inline-flex rounded-xl bg-blush p-1">
                {(['expense', 'income'] as const).map((t) => (
                  <button key={t} type="button" onClick={() => { setType(t); setCategoryId(null); setCatTouched(false); setSuggested(null); if (t === 'income') setIsInstallment(false); }}
                    className={cx('rounded-lg px-4 py-1.5 text-sm font-semibold transition', type === t ? 'bg-surface text-burgundy shadow-sm' : 'text-muted')}>
                    {t === 'income' ? 'Gelir' : 'Gider'}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Field label={type === 'income' ? 'Gelir adı' : 'Harcama adı'} error={errors.title}>
            <input className="input" value={title} maxLength={120} autoFocus
              placeholder={type === 'income' ? 'ör. Aralık maaşı' : 'ör. Starbucks, Migros, Zara…'} onChange={(e) => onTitle(e.target.value)} />
          </Field>
          <Field label={canInstallment && isInstallment ? 'Toplam tutar' : 'Tutar'} error={errors.amount}>
            <MoneyInput value={amount} onChange={setAmount} currency={data.settings.currency} />
          </Field>

          <div className="sm:col-span-2">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="label mb-0 flex items-center gap-2">Kategori
                {suggested && categoryId && !catTouched && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-blush px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-burgundy">
                    <Sparkles className="h-3 w-3" />{suggested === 'history' ? 'Geçmişinden önerildi' : 'Otomatik seçildi'}
                  </span>
                )}
              </span>
              <button type="button" className="text-xs font-semibold text-burgundy hover:underline" onClick={() => setCatModal(true)}>
                <Plus className="mr-0.5 inline h-3 w-3" />Yeni kategori
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {categories.map((c) => (
                <button type="button" key={c.id} onClick={() => { setCategoryId(c.id); setCatTouched(true); }}
                  className={cx('flex flex-col items-center gap-1.5 rounded-xl border px-2 py-2.5 text-center text-xs font-semibold leading-snug transition',
                    categoryId === c.id ? 'border-burgundy bg-blush text-burgundy ring-2 ring-burgundy/15' : 'border-line bg-surface text-ink hover:border-burgundy/30 hover:bg-cream')}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl cat-ico" style={{ ['--cat' as string]: c.color }}>
                    <CategoryIcon name={c.icon} />
                  </span>
                  {c.name}
                </button>
              ))}
            </div>
            {errors.category && <span data-error className="mt-1 block text-xs text-danger">{errors.category}</span>}
          </div>

          <Field label={canInstallment && isInstallment ? 'İlk taksit tarihi' : 'Tarih'} error={errors.date}>
            <DateInput value={date} onChange={setDate} ariaLabel="Tarih" />
          </Field>
          <Field label="Ödeme yöntemi">
            <Select value={payment} onChange={(v) => { setPayment(v); setPayTouched(true); }} ariaLabel="Ödeme yöntemi" options={[
              ...cards.map((c) => ({ value: `card:${c.id}`, label: c.name, group: 'Kartlarım', hint: c.kind === 'credit_card' ? 'Kredi kartı' : 'Banka kartı' })),
              ...Object.entries(PAYMENT_METHODS).map(([k, v]) => ({ value: k, label: v, group: 'Diğer yöntemler' })),
            ]} />
          </Field>

          {type === 'expense' && (
            <div className="sm:col-span-2">
              <span className="label">Harcama türü</span>
              <div className="grid gap-2 sm:grid-cols-3">
                {(Object.keys(SPENDING_TYPES) as SpendingType[]).map((k) => (
                  <button type="button" key={k} onClick={() => setSpendingType(k)}
                    className={cx('rounded-xl border px-3 py-2.5 text-left transition',
                      spendingType === k ? 'border-burgundy bg-blush' : 'border-line hover:bg-cream')}>
                    <span className="flex items-center gap-2 text-sm font-semibold">
                      <span className="h-2 w-2 rounded-full" style={{ background: SPENDING_TYPES[k].color }} />{SPENDING_TYPES[k].label}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-muted">{SPENDING_TYPES[k].hint}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {canInstallment && (
            <div className={cx('rounded-xl border px-4 py-3 transition sm:col-span-2', isInstallment ? 'border-burgundy/30 bg-blush/60' : 'border-line bg-cream')}>
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <CreditCard className="h-4 w-4 text-burgundy" />
                  <div>
                    <p className="text-sm font-semibold">Taksitli alışveriş</p>
                    <p className="text-xs text-muted">Her ay bir taksit giderlerine kendiliğinden eklenir.</p>
                  </div>
                </div>
                <Toggle checked={isInstallment} onChange={(v) => { setIsInstallment(v); if (v) setRecurring(false); }} label="Taksitli" />
              </div>
              {isInstallment && (
                <div className="mt-3 grid gap-3 sm:grid-cols-[160px_1fr] sm:items-end">
                  <Field label="Taksit sayısı">
                    <Select value={instCount} onChange={setInstCount} ariaLabel="Taksit sayısı"
                      options={INSTALLMENT_COUNTS.map((n) => ({ value: String(n), label: `${n} taksit` }))} />
                  </Field>
                  <p className="rounded-xl bg-surface/80 px-3 py-2.5 text-xs leading-relaxed text-muted">
                    {amount ? <>
                      Aylık <b className="text-ink">{formatMoney(installmentAmount({ total_amount: amount, count }, 1), data.settings.currency)}</b>
                      {installmentAmount({ total_amount: amount, count }, 0) !== installmentAmount({ total_amount: amount, count }, 1) && <> (ilk taksit {formatMoney(installmentAmount({ total_amount: amount, count }, 0), data.settings.currency)})</>}
                      {' · '}son taksit <b className="text-ink">{formatDate(installmentDueDate({ first_date: date }, count - 1))}</b>
                    </> : 'Toplam tutarı yaz, aylık taksiti hesaplayayım ♡'}
                  </p>
                </div>
              )}
            </div>
          )}

          {type === 'expense' && spendingType === 'savings' && !(canInstallment && isInstallment) && (
            <Field label="Birikim hedefine ekle (isteğe bağlı)" className="sm:col-span-2"
              hint="Bir hedef seçersen bu tutar hedefinin ilerlemesine eklenir; toplam birikimde bir kez sayılır.">
              <Select value={goalId} onChange={setGoalId} ariaLabel="Birikim hedefi"
                options={[{ value: '', label: 'Hedefe bağlama' }, ...activeGoals.map((g) => ({ value: g.id, label: g.name }))]} />
            </Field>
          )}

          <Field label="Açıklama" className="sm:col-span-2">
            <input className="input" value={description} maxLength={300} placeholder="Kısa bir açıklama" onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <Field label="Günlük notu (isteğe bağlı)" className="sm:col-span-2" hint="Finans günlüğüne düşmek istediğin küçük bir not ♡">
            <textarea className="input min-h-[72px] resize-y" value={note} maxLength={500}
              placeholder="Bugün kendime çok istediğim elbiseyi aldım. ♡" onChange={(e) => setNote(e.target.value)} />
          </Field>

          {!(canInstallment && isInstallment) && (
            <div className="sm:col-span-2">
              <span className="label">Fiş / fatura fotoğrafı (isteğe bağlı)</span>
              {receipt ? (
                <div className="flex items-center gap-3 rounded-xl border border-line bg-cream p-2">
                  <button type="button" onClick={() => setViewReceipt(true)} className="overflow-hidden rounded-lg ring-1 ring-line" aria-label="Fişi büyüt">
                    <img src={receipt} alt="Fiş" className="h-16 w-16 object-cover" />
                  </button>
                  <div className="flex-1 text-xs text-muted">Fiş eklendi. Büyütmek için dokun.</div>
                  <button type="button" className="icon-btn h-8 w-8 hover:text-danger" onClick={() => setReceipt(null)} aria-label="Fişi kaldır"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              ) : (
                <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-burgundy/25 bg-cream/60 px-4 py-3 text-sm text-muted transition hover:border-burgundy/50 hover:bg-blush/50">
                  <Camera className="h-4 w-4 text-burgundy" />
                  <span>Fotoğraf çek ya da seç</span>
                  <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { pickReceipt(e.target.files?.[0]); e.target.value = ''; }} />
                </label>
              )}
            </div>
          )}

          {instPlan ? (
            <p className="rounded-xl bg-cream px-4 py-3 text-xs text-muted sm:col-span-2">
              Bu kayıt “{instPlan.title}” taksitli alışverişinin {editing?.installment_no}. taksiti. Planın tamamını Kartlarım sayfasından düzenleyebilirsin.
            </p>
          ) : canInstallment && isInstallment ? null : !isGenerated ? (
            <div className="flex items-center justify-between rounded-xl bg-cream px-4 py-3 sm:col-span-2">
              <div className="flex items-center gap-3">
                <Repeat className="h-4 w-4 text-burgundy" />
                <div>
                  <p className="text-sm font-semibold">Her ay tekrarla</p>
                  <p className="text-xs text-muted">Her ay aynı gün otomatik olarak kaydedilir; aynı ay için ikinci kez oluşturulmaz.</p>
                </div>
              </div>
              <Toggle checked={recurring} onChange={setRecurring} label="Tekrarlayan" />
            </div>
          ) : (
            <p className="rounded-xl bg-cream px-4 py-3 text-xs text-muted sm:col-span-2">
              Bu kayıt tekrarlayan bir işlemden otomatik oluşturuldu. Tekrarı durdurmak için ilk kaydı düzenleyebilirsin.
            </p>
          )}
        </form>
      </Modal>
      <CategoryFormModal open={catModal} kind={type} onClose={() => setCatModal(false)} onCreated={(c) => { setCategoryId(c.id); setCatTouched(true); }} />
      {viewReceipt && receipt && <ReceiptViewer src={receipt} onClose={() => setViewReceipt(false)} />}
    </>
  );
}

/** Fişi tam ekranda gösterir. */
export function ReceiptViewer({ src, onClose }: { src: string; onClose(): void }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', k, true);
    return () => window.removeEventListener('keydown', k, true);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#1c0f15]/80 p-4 backdrop-blur-sm" onClick={onClose}>
      <button className="icon-btn absolute right-4 top-4 bg-surface" onClick={onClose} aria-label="Kapat"><X className="h-5 w-5" /></button>
      <img src={src} alt="Fiş" className="max-h-[90vh] max-w-full rounded-2xl shadow-lift" onClick={(e) => e.stopPropagation()} />
    </div>
  );
}
