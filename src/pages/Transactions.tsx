import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowUpDown, Download, FileSpreadsheet, FileText, Filter, Loader2, Plus, Search, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { cardsOf, PAYMENT_METHODS, paymentValue, SPENDING_TYPES } from '../lib/defaults';
import { exportCSV, exportPDF, exportXLSX } from '../lib/export';
import { useMoney } from '../components/hooks';
import { Card, EmptyState, Field, MoneyInput, PageHeader, cx } from '../components/ui';
import { TransactionList } from '../components/TransactionList';
import { TransactionFormModal } from '../components/TransactionForm';
import { TransactionsDoc } from '../components/PdfDocuments';
import { useToast } from '../components/Toast';
import type { SpendingType, TxType } from '../lib/types';
import { formatDate, todayISO } from '../lib/dates';

type Sort = 'date-desc' | 'date-asc' | 'amount-desc' | 'amount-asc' | 'title';

export default function Transactions() {
  const { data } = useFinance();
  const money = useMoney();
  const toast = useToast();
  const [params] = useSearchParams();
  const [q, setQ] = useState('');
  const [type, setType] = useState<'' | TxType>((params.get('tur') as TxType) || '');
  const [category, setCategory] = useState(params.get('kategori') ?? '');
  const [from, setFrom] = useState(params.get('baslangic') ?? '');
  const [to, setTo] = useState(params.get('bitis') ?? '');
  const [min, setMin] = useState<number | null>(null);
  const [max, setMax] = useState<number | null>(null);
  const [payment, setPayment] = useState<string>('');
  const [spending, setSpending] = useState<'' | SpendingType>('');
  const [sort, setSort] = useState<Sort>('date-desc');
  const [showFilters, setShowFilters] = useState(!!(params.get('kategori') || params.get('baslangic')));
  const [adding, setAdding] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const needle = q.trim().toLocaleLowerCase('tr');
    const list = data.transactions.filter((t) =>
      (!needle || t.title.toLocaleLowerCase('tr').includes(needle) || (t.description ?? '').toLocaleLowerCase('tr').includes(needle) || (t.note ?? '').toLocaleLowerCase('tr').includes(needle)) &&
      (!type || t.type === type) &&
      (!category || t.category_id === category) &&
      (!from || t.date >= from) && (!to || t.date <= to) &&
      (min == null || t.amount >= min) && (max == null || t.amount <= max) &&
      (!payment || paymentValue(t) === payment || (!t.card_id && t.payment_method === payment)) &&
      (!spending || t.spending_type === spending));
    const cmp: Record<Sort, (a: typeof list[0], b: typeof list[0]) => number> = {
      'date-desc': (a, b) => b.date.localeCompare(a.date),
      'date-asc': (a, b) => a.date.localeCompare(b.date),
      'amount-desc': (a, b) => b.amount - a.amount,
      'amount-asc': (a, b) => a.amount - b.amount,
      title: (a, b) => a.title.localeCompare(b.title, 'tr'),
    };
    return [...list].sort(cmp[sort]);
  }, [data.transactions, q, type, category, from, to, min, max, payment, spending, sort]);

  const activeCount = [type, category, from, to, min != null, max != null, payment, spending].filter(Boolean).length;
  const reset = () => { setType(''); setCategory(''); setFrom(''); setTo(''); setMin(null); setMax(null); setPayment(''); setSpending(''); };
  const income = filtered.filter((t) => t.type === 'income').reduce((a, t) => a + t.amount, 0);
  const expense = filtered.filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
  const cats = data.categories.filter((c) => !type || c.kind === type);

  const doExport = async (kind: 'csv' | 'xlsx' | 'pdf') => {
    if (!filtered.length) return toast.show('Dışa aktarılacak işlem yok.', 'info');
    setExporting(kind);
    try {
      const stamp = todayISO();
      if (kind === 'csv') await exportCSV(filtered, data.categories, `islemler-${stamp}.csv`, cardsOf(data.settings));
      if (kind === 'xlsx') await exportXLSX(data, filtered, `islemler-${stamp}.xlsx`);
      if (kind === 'pdf') {
        const sub = from || to ? `${from ? formatDate(from) : '…'} – ${to ? formatDate(to) : '…'}` : 'Tüm tarihler';
        await exportPDF(<TransactionsDoc txs={filtered} currency={data.settings.currency} categories={data.categories} subtitle={`${sub} · ${filtered.length} işlem`} />, `islemler-${stamp}.pdf`);
      }
      toast.show('Dosyan hazırlandı ♡');
    } catch (e) {
      toast.show('Dışa aktarma sırasında bir sorun oldu: ' + (e as Error).message, 'error');
    } finally { setExporting(null); }
  };

  return (
    <div>
      <PageHeader title="Tüm işlemler" subtitle="Gelir ve giderlerini ara, filtrele, düzenle."
        actions={<>
          <div className="flex rounded-xl border border-line bg-surface p-1">
            {([['csv', 'CSV', FileText], ['xlsx', 'Excel', FileSpreadsheet], ['pdf', 'PDF', Download]] as const).map(([k, l, I]) => (
              <button key={k} className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => doExport(k)} disabled={!!exporting}>
                {exporting === k ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <I className="h-3.5 w-3.5" />}{l}
              </button>
            ))}
          </div>
          <button className="btn-primary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />İşlem ekle</button>
        </>} />

      <Card className="mb-6 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input className="input pl-10" placeholder="İşlem adı, açıklama veya not ara…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <button className={cx('btn-outline', showFilters && 'border-burgundy/40 text-burgundy')} onClick={() => setShowFilters((s) => !s)}>
              <Filter className="h-4 w-4" />Filtreler{activeCount > 0 && <span className="rounded-full bg-burgundy px-1.5 text-[10px] text-white">{activeCount}</span>}
            </button>
            <div className="relative">
              <ArrowUpDown className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <select className="input w-auto pl-9" value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sırala">
                <option value="date-desc">En yeni</option>
                <option value="date-asc">En eski</option>
                <option value="amount-desc">Tutar (yüksek)</option>
                <option value="amount-asc">Tutar (düşük)</option>
                <option value="title">Ada göre (A–Z)</option>
              </select>
            </div>
          </div>
        </div>
        {showFilters && (
          <div className="mt-4 grid animate-fade-up gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Tür">
              <select className="input" value={type} onChange={(e) => { setType(e.target.value as TxType | ''); setCategory(''); }}>
                <option value="">Tümü</option><option value="income">Gelir</option><option value="expense">Gider</option>
              </select>
            </Field>
            <Field label="Kategori">
              <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Tümü</option>
                {cats.map((c) => <option key={c.id} value={c.id}>{c.name}{!type ? ` (${c.kind === 'income' ? 'gelir' : 'gider'})` : ''}</option>)}
              </select>
            </Field>
            <Field label="Başlangıç tarihi"><input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
            <Field label="Bitiş tarihi"><input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
            <Field label="En az tutar"><MoneyInput value={min} onChange={setMin} currency={data.settings.currency} /></Field>
            <Field label="En çok tutar"><MoneyInput value={max} onChange={setMax} currency={data.settings.currency} /></Field>
            <Field label="Ödeme yöntemi">
              <select className="input" value={payment} onChange={(e) => setPayment(e.target.value)}>
                <option value="">Tümü</option>
                {cardsOf(data.settings).map((c) => <option key={c.id} value={`card:${c.id}`}>{c.name}</option>)}
                {Object.entries(PAYMENT_METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <Field label="Harcama türü">
              <select className="input" value={spending} onChange={(e) => setSpending(e.target.value as SpendingType | '')}>
                <option value="">Tümü</option>
                {Object.entries(SPENDING_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </Field>
            {activeCount > 0 && (
              <button className="btn-ghost justify-start text-burgundy sm:col-span-2 lg:col-span-4" onClick={reset}><X className="h-4 w-4" />Filtreleri temizle</button>
            )}
          </div>
        )}
      </Card>

      <div className="mb-4 flex flex-wrap gap-2 text-xs">
        <span className="chip bg-surface text-muted ring-1 ring-line">{filtered.length} işlem</span>
        <span className="chip bg-income/10 text-income">Gelir {money(income)}</span>
        <span className="chip bg-expense/10 text-expense">Gider {money(expense)}</span>
        <span className="chip bg-surface text-ink ring-1 ring-line">Net {money(income - expense)}</span>
      </div>

      <Card>
        <TransactionList items={filtered} empty={
          <EmptyState title={data.transactions.length ? 'Bu filtrelere uyan işlem yok' : 'Henüz işlem yok'}
            text={data.transactions.length ? 'Filtreleri biraz gevşetmeyi deneyebilirsin.' : 'İlk işlemini ekleyerek başlayabilirsin.'}
            action={data.transactions.length ? <button className="btn-soft" onClick={() => { reset(); setQ(''); }}>Filtreleri temizle</button>
              : <button className="btn-primary" onClick={() => setAdding(true)}>İşlem ekle</button>} />
        } />
      </Card>
      <TransactionFormModal open={adding} type="expense" onClose={() => setAdding(false)} />
    </div>
  );
}
