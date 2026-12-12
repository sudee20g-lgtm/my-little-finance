import { useEffect, useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Check, HandHeart, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { diffDays, formatDate, todayISO } from '../lib/dates';
import { useMoney } from '../components/hooks';
import { ConfirmDialog, EmptyState, Field, Modal, MoneyInput, PageHeader, Segmented, cx } from '../components/ui';
import { DateInput } from '../components/pickers';
import type { Debt } from '../lib/types';

type Filter = 'open' | 'lent' | 'borrowed' | 'settled';

export default function DebtsPage() {
  const { data, updateDebt, deleteDebt } = useFinance();
  const money = useMoney();
  const [filter, setFilter] = useState<Filter>('open');
  const [editing, setEditing] = useState<Debt | 'lent' | 'borrowed' | null>(null);
  const [removing, setRemoving] = useState<Debt | null>(null);

  const open = data.debts.filter((d) => !d.settled_at);
  const lent = open.filter((d) => d.direction === 'lent').reduce((a, d) => a + d.amount, 0);
  const borrowed = open.filter((d) => d.direction === 'borrowed').reduce((a, d) => a + d.amount, 0);

  // Kişi bazında net durum
  const people = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of open) m.set(d.person, (m.get(d.person) ?? 0) + (d.direction === 'lent' ? d.amount : -d.amount));
    return [...m.entries()].filter(([, v]) => v !== 0).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  }, [open]);

  const list = data.debts
    .filter((d) => filter === 'settled' ? !!d.settled_at : !d.settled_at && (filter === 'open' || d.direction === filter))
    .sort((a, b) => (a.due_date ?? '9999').localeCompare(b.due_date ?? '9999') || b.date.localeCompare(a.date));

  return (
    <div>
      <PageHeader title="Borç & Alacak" subtitle="Kime ne verdin, kimden ne aldın; aklında tutmana gerek yok ♡"
        actions={<>
          <button className="btn-outline" onClick={() => setEditing('borrowed')}><ArrowDownLeft className="h-4 w-4" />Borç aldım</button>
          <button className="btn-primary" onClick={() => setEditing('lent')}><ArrowUpRight className="h-4 w-4" />Borç verdim</button>
        </>} />

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Alacağım</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-income">{money(lent)}</p>
          <p className="text-xs text-muted">{open.filter((d) => d.direction === 'lent').length} kişiden</p>
        </div>
        <div className="card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Borcum</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-expense">{money(borrowed)}</p>
          <p className="text-xs text-muted">{open.filter((d) => d.direction === 'borrowed').length} kişiye</p>
        </div>
        <div className="card p-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Net durum</p>
          <p className={cx('mt-1 font-display text-2xl font-bold tabular-nums', lent - borrowed >= 0 ? 'text-income' : 'text-expense')}>{money(lent - borrowed, { sign: true })}</p>
          <p className="text-xs text-muted">{lent - borrowed >= 0 ? 'Alacağın borcundan fazla' : 'Borcun alacağından fazla'}</p>
        </div>
      </div>

      {people.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {people.map(([p, v]) => (
            <span key={p} className={cx('chip', v > 0 ? 'bg-income/10 text-income' : 'bg-expense/10 text-expense')}>
              {p}: {v > 0 ? 'sana ' : 'senden '}{money(Math.abs(v))}
            </span>
          ))}
        </div>
      )}

      <div className="mb-3 mt-6 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={filter} onChange={setFilter} options={[
          { value: 'open', label: 'Açık' }, { value: 'lent', label: 'Alacaklar' }, { value: 'borrowed', label: 'Borçlar' }, { value: 'settled', label: 'Kapananlar' },
        ]} />
        <p className="text-xs text-muted">Bu kayıtlar gelir-gider bakiyeni etkilemez; yalnızca not defteridir.</p>
      </div>

      {list.length === 0 ? (
        <EmptyState icon={<HandHeart className="h-5 w-5" />} title={filter === 'settled' ? 'Henüz kapanan kayıt yok' : 'Açık bir borç ya da alacak yok'}
          text="Bir arkadaşına borç verdiğinde ya da birinden aldığında buraya not et, ödenince tek dokunuşla kapat."
          action={filter !== 'settled' ? <button className="btn-primary" onClick={() => setEditing('lent')}><Plus className="h-4 w-4" />Kayıt ekle</button> : undefined} />
      ) : (
        <div className="card divide-y divide-line/70 p-0">
          {list.map((d) => {
            const days = d.due_date ? diffDays(d.due_date, todayISO()) : null;
            const lentRow = d.direction === 'lent';
            return (
              <div key={d.id} className="flex items-center gap-3 px-4 py-3.5">
                <span className={cx('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', lentRow ? 'bg-income/10 text-income' : 'bg-expense/10 text-expense')}>
                  {lentRow ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownLeft className="h-4 w-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{d.person}</p>
                  <p className="truncate text-xs text-muted">
                    {lentRow ? 'Ona verdin' : 'Ondan aldın'} · {formatDate(d.date)}
                    {d.settled_at ? ` · ${formatDate(d.settled_at)} kapandı` : days != null ? ` · ${days < 0 ? `vadesi ${-days} gün geçti` : days === 0 ? 'vadesi bugün' : `vadeye ${days} gün`}` : ''}
                    {d.note ? ` · ${d.note}` : ''}
                  </p>
                </div>
                <p className={cx('font-semibold tabular-nums', lentRow ? 'text-income' : 'text-expense')}>{money(d.amount)}</p>
                <div className="flex gap-1">
                  {d.settled_at
                    ? <button className="icon-btn h-8 w-8" title="Yeniden aç" aria-label="Yeniden aç" onClick={() => updateDebt(d.id, { settled_at: null }).catch(() => undefined)}><RotateCcw className="h-3.5 w-3.5" /></button>
                    : <button className="btn-soft px-2.5 py-1.5 text-xs" onClick={() => updateDebt(d.id, { settled_at: todayISO() }).catch(() => undefined)}><Check className="h-3.5 w-3.5" />{lentRow ? 'Ödendi' : 'Ödedim'}</button>}
                  <button className="icon-btn h-8 w-8" aria-label="Düzenle" onClick={() => setEditing(d)}><Pencil className="h-3.5 w-3.5" /></button>
                  <button className="icon-btn h-8 w-8 hover:text-danger" aria-label="Sil" onClick={() => setRemoving(d)}><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <DebtModal value={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog open={!!removing} title="Kaydı sil" message={<>“{removing?.person}” kaydı silinecek.</>} onClose={() => setRemoving(null)}
        onConfirm={() => deleteDebt(removing!.id)} />
    </div>
  );
}

function DebtModal({ value, onClose }: { value: Debt | 'lent' | 'borrowed' | null; onClose(): void }) {
  const { data, addDebt, updateDebt } = useFinance();
  const editing = value && typeof value === 'object' ? value : null;
  const [direction, setDirection] = useState<Debt['direction']>('lent');
  const [person, setPerson] = useState('');
  const [amount, setAmount] = useState<number | null>(null);
  const [date, setDate] = useState(todayISO());
  const [due, setDue] = useState('');
  const [note, setNote] = useState('');
  const [err, setErr] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!value) return;
    setDirection(editing?.direction ?? (value as Debt['direction']));
    setPerson(editing?.person ?? ''); setAmount(editing?.amount ?? null); setDate(editing?.date ?? todayISO());
    setDue(editing?.due_date ?? ''); setNote(editing?.note ?? ''); setErr({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const names = [...new Set(data.debts.map((d) => d.person))];
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!person.trim()) er.person = 'Kişinin adını yaz.';
    if (!amount || amount <= 0) er.amount = 'Geçerli bir tutar gir.';
    setErr(er);
    if (Object.keys(er).length) return;
    const row = { direction, person: person.trim(), amount: amount!, date, due_date: due || null, note: note.trim() || null };
    setBusy(true);
    try {
      if (editing) await updateDebt(editing.id, row);
      else await addDebt({ ...row, settled_at: null });
      onClose();
    } catch { /* bildirildi */ } finally { setBusy(false); }
  };
  return (
    <Modal open={!!value} onClose={onClose} title={editing ? 'Kaydı düzenle' : direction === 'lent' ? 'Borç verdim' : 'Borç aldım'}
      footer={<><button className="btn-ghost" onClick={onClose}>Vazgeç</button><button className="btn-primary" form="debt-form" disabled={busy}>Kaydet</button></>}>
      <form id="debt-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Segmented value={direction} onChange={setDirection} options={[{ value: 'lent', label: 'Ben verdim (alacağım)' }, { value: 'borrowed', label: 'Ben aldım (borcum)' }]} />
        </div>
        <Field label="Kişi" error={err.person}>
          <input className="input" list="debt-people" value={person} maxLength={60} autoFocus placeholder="ör. Ayşe" onChange={(e) => setPerson(e.target.value)} />
          <datalist id="debt-people">{names.map((n) => <option key={n} value={n} />)}</datalist>
        </Field>
        <Field label="Tutar" error={err.amount}><MoneyInput value={amount} onChange={setAmount} currency={data.settings.currency} /></Field>
        <Field label="Tarih"><DateInput value={date} onChange={setDate} /></Field>
        <Field label="Vade (isteğe bağlı)"><DateInput value={due} onChange={setDue} min={date} clearable placeholder="Vade yok" /></Field>
        <Field label="Not" className="sm:col-span-2"><input className="input" value={note} maxLength={200} placeholder="ör. Konser bileti için" onChange={(e) => setNote(e.target.value)} /></Field>
      </form>
    </Modal>
  );
}
