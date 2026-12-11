import { useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, Repeat, Heart } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { cardsOf, PAYMENT_METHODS, paymentValue, SPENDING_TYPES } from '../lib/defaults';
import { todayISO } from '../lib/dates';
import type { PaymentMethod, SpendingType, Transaction, TxType } from '../lib/types';
import { CategoryIcon, cx, Field, Modal, MoneyInput, Toggle } from './ui';
import { CategoryFormModal } from './CategoryForm';

interface Props {
  open: boolean;
  onClose(): void;
  type: TxType;
  editing?: Transaction | null;
  defaultDate?: string;
}

export function TransactionFormModal({ open, onClose, type: initialType, editing, defaultDate }: Props) {
  const { data, addTransaction, updateTransaction } = useFinance();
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

  useEffect(() => {
    if (!open) return;
    const t = editing;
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
    setGoalId(t ? data.savings_contributions.find((c) => c.transaction_id === t.id)?.goal_id ?? '' : '');
    setErrors({});
  }, [open, editing, initialType, defaultDate, data.savings_contributions]);

  const cards = cardsOf(data.settings);
  const categories = useMemo(() => data.categories.filter((c) => c.kind === type).sort((a, b) => a.sort_order - b.sort_order), [data.categories, type]);
  const isGenerated = !!editing?.recurrence_source_id;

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
      if (editing) await updateTransaction(editing.id, payload, link);
      else await addTransaction({ ...payload, recurring_last_month: null, recurrence_source_id: null, occurrence_month: null, subscription_id: null }, link);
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
                  <button key={t} type="button" onClick={() => { setType(t); setCategoryId(null); }}
                    className={cx('rounded-lg px-4 py-1.5 text-sm font-semibold transition', type === t ? 'bg-surface text-burgundy shadow-sm' : 'text-muted')}>
                    {t === 'income' ? 'Gelir' : 'Gider'}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Field label={type === 'income' ? 'Gelir adı' : 'Harcama adı'} error={errors.title}>
            <input className="input" value={title} maxLength={120} autoFocus
              placeholder={type === 'income' ? 'ör. Aralık maaşı' : 'ör. Yeni elbise'} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Tutar" error={errors.amount}>
            <MoneyInput value={amount} onChange={setAmount} currency={data.settings.currency} />
          </Field>

          <div className="sm:col-span-2">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="label mb-0">Kategori</span>
              <button type="button" className="text-xs font-semibold text-burgundy hover:underline" onClick={() => setCatModal(true)}>
                <Plus className="mr-0.5 inline h-3 w-3" />Yeni kategori
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {categories.map((c) => (
                <button type="button" key={c.id} onClick={() => setCategoryId(c.id)}
                  className={cx('flex flex-col items-center gap-1.5 rounded-xl border px-2 py-2.5 text-center text-[11px] font-medium leading-tight transition',
                    categoryId === c.id ? 'border-burgundy bg-blush text-burgundy' : 'border-line text-ink hover:border-burgundy/30 hover:bg-cream')}>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: c.color + '1f', color: c.color }}>
                    <CategoryIcon name={c.icon} />
                  </span>
                  {c.name}
                </button>
              ))}
            </div>
            {errors.category && <span data-error className="mt-1 block text-xs text-danger">{errors.category}</span>}
          </div>

          <Field label="Tarih" error={errors.date}>
            <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Ödeme yöntemi">
            <select className="input" value={payment} onChange={(e) => setPayment(e.target.value)}>
              {cards.length > 0 && (
                <optgroup label="Kartlarım">
                  {cards.map((c) => <option key={c.id} value={`card:${c.id}`}>{c.name}</option>)}
                </optgroup>
              )}
              <optgroup label="Diğer yöntemler">
                {Object.entries(PAYMENT_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </optgroup>
            </select>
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

          {type === 'expense' && spendingType === 'savings' && (
            <Field label="Birikim hedefine ekle (isteğe bağlı)" className="sm:col-span-2"
              hint="Bir hedef seçersen bu tutar hedefinin ilerlemesine eklenir; toplam birikimde bir kez sayılır.">
              <select className="input" value={goalId} onChange={(e) => setGoalId(e.target.value)}>
                <option value="">Hedefe bağlama</option>
                {activeGoals.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </Field>
          )}

          <Field label="Açıklama" className="sm:col-span-2">
            <input className="input" value={description} maxLength={300} placeholder="Kısa bir açıklama" onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <Field label="Günlük notu (isteğe bağlı)" className="sm:col-span-2" hint="Finans günlüğüne düşmek istediğin küçük bir not ♡">
            <textarea className="input min-h-[72px] resize-y" value={note} maxLength={500}
              placeholder="Bugün kendime çok istediğim elbiseyi aldım. ♡" onChange={(e) => setNote(e.target.value)} />
          </Field>

          {!isGenerated ? (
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
      <CategoryFormModal open={catModal} kind={type} onClose={() => setCatModal(false)} onCreated={(c) => setCategoryId(c.id)} />
    </>
  );
}
