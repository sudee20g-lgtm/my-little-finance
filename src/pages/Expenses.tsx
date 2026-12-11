import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Receipt, Settings2 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { change, currentKey, monthStats } from '../lib/analytics';
import { addMonths, periodRange } from '../lib/dates';
import { SPENDING_TYPES } from '../lib/defaults';
import { formatPercent } from '../lib/money';
import type { SpendingType } from '../lib/types';
import { useMoney } from '../components/hooks';
import { Card, CategoryBadge, ChangePill, EmptyState, PageHeader, Progress, cx } from '../components/ui';
import { MonthPicker } from '../components/MonthPicker';
import { TransactionList } from '../components/TransactionList';
import { TransactionFormModal } from '../components/TransactionForm';
import { CategoryFormModal } from '../components/CategoryForm';
import { DonutChart } from '../components/charts';

const SPENDING_MESSAGES: Record<SpendingType, string> = {
  essential: 'Temel ihtiyaçlarını karşıladın.',
  discretionary: 'Kendin için de güzel şeylere yer açtın.',
  savings: 'Geleceğine alan açtın.',
};

export default function Expenses() {
  const { data } = useFinance();
  const money = useMoney();
  const [month, setMonth] = useState(currentKey(data));
  const [adding, setAdding] = useState(false);
  const [catModal, setCatModal] = useState(false);
  const [selectedCat, setSelectedCat] = useState<string | null>(null);

  const stats = useMemo(() => monthStats(data, month), [data, month]);
  const prev = useMemo(() => monthStats(data, addMonths(month, -1)), [data, month]);
  const { start, end } = periodRange(month, data.settings.month_start_day);
  const items = useMemo(() => stats.txs.filter((t) => t.type === 'expense' && (!selectedCat || t.category_id === selectedCat))
    .sort((a, b) => b.date.localeCompare(a.date)), [stats.txs, selectedCat]);

  const expenseCats = data.categories.filter((c) => c.kind === 'expense').sort((a, b) => a.sort_order - b.sort_order);
  const totals = new Map(stats.byCategory.map((c) => [c.id, c.amount]));

  return (
    <div>
      <PageHeader title="Giderler" subtitle="Paranın nereye aktığını gör — yargılamadan, sadece anlamak için."
        actions={<><MonthPicker value={month} onChange={setMonth} /><button className="btn-primary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Harcama ekle</button></>} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <div className="flex items-start justify-between">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-expense/15 text-expense"><Receipt className="h-5 w-5" /></span>
            <ChangePill ratio={change(stats.expense, prev.expense)} invert />
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted">Bu dönemki toplam gider</p>
          <p className="mt-1 font-display text-3xl font-bold tabular-nums">{money(stats.expense)}</p>
          <p className="mt-1 text-xs text-muted">Günlük ortalama {money(stats.dailyAvg)} · {stats.txs.filter((t) => t.type === 'expense').length} kayıt</p>
          <DonutChart height={190}
            rows={stats.byCategory.map((c) => ({ name: c.category?.name ?? 'Kategorisiz', value: c.amount, color: c.category?.color ?? '#96868C' }))}
            center={stats.expense ? <><p className="text-[11px] text-muted">en çok</p><p className="max-w-[110px] truncate text-sm font-semibold">{stats.byCategory[0]?.category?.name ?? '—'}</p></> : <p className="text-xs text-muted">Kayıt yok</p>} />
        </Card>

        <Card className="lg:col-span-2" title="Harcama türleri" subtitle="Paranın hangi alanlara gittiğine dair sade bir bakış">
          <div className="grid gap-3 sm:grid-cols-3">
            {(Object.keys(SPENDING_TYPES) as SpendingType[]).map((k) => {
              const v = stats.bySpendingType[k];
              const r = stats.expense ? v / stats.expense : 0;
              return (
                <div key={k} className="rounded-2xl border border-line bg-cream/60 p-4">
                  <div className="flex items-center gap-2 text-sm font-semibold"><span className="h-2.5 w-2.5 rounded-full" style={{ background: SPENDING_TYPES[k].color }} />{SPENDING_TYPES[k].label}</div>
                  <p className="mt-3 font-display text-xl font-bold tabular-nums">{money(v)}</p>
                  <p className="text-xs text-muted">Toplam içindeki payı: {formatPercent(r)}</p>
                  <div className="mt-3"><Progress ratio={r} color={SPENDING_TYPES[k].color} height="h-1.5" /></div>
                  {v > 0 && <p className="mt-2 text-[11px] italic text-muted">{SPENDING_MESSAGES[k]}</p>}
                </div>
              );
            })}
          </div>
          <p className="mt-4 text-xs text-muted">Not: Hiçbir harcama türü “iyi” ya da “kötü” değildir. Bu dağılım yalnızca seçimlerini görünür kılmak için var ♡</p>
        </Card>
      </div>

      <Card className="mt-6" title="Kategoriler" subtitle="Bir kategoriye dokunarak işlemlerini filtrele"
        action={<div className="flex gap-2">
          <button className="btn-ghost px-3 py-1.5 text-xs" onClick={() => setCatModal(true)}><Plus className="h-3.5 w-3.5" />Kategori</button>
          <Link to="/ayarlar#kategoriler" className="btn-ghost px-3 py-1.5 text-xs"><Settings2 className="h-3.5 w-3.5" />Yönet</Link>
        </div>}>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {expenseCats.map((c) => {
            const v = totals.get(c.id) ?? 0;
            const active = selectedCat === c.id;
            return (
              <button key={c.id} onClick={() => setSelectedCat(active ? null : c.id)}
                className={cx('card-hover rounded-2xl border p-3.5 text-left transition', active ? 'border-burgundy bg-blush' : 'border-line bg-surface')}>
                <CategoryBadge category={c} />
                <p className="mt-2.5 truncate text-[13px] font-semibold">{c.name}</p>
                <p className={cx('text-sm tabular-nums', v ? 'text-ink' : 'text-muted')}>{money(v)}</p>
                <p className="text-[11px] text-muted">{stats.expense ? formatPercent(v / stats.expense) : '%0'}</p>
              </button>
            );
          })}
        </div>
      </Card>

      <Card className="mt-6" title={selectedCat ? `${data.categories.find((c) => c.id === selectedCat)?.name} harcamaları` : 'Harcama kayıtları'}
        action={selectedCat ? <button className="text-xs font-semibold text-burgundy hover:underline" onClick={() => setSelectedCat(null)}>Tümünü göster</button>
          : <Link to={`/islemler?tur=expense&baslangic=${start}&bitis=${end}`} className="text-xs font-semibold text-burgundy hover:underline">Gelişmiş filtreleme</Link>}>
        <TransactionList items={items} empty={
          <EmptyState icon={<Receipt className="h-5 w-5" />} title="Bu dönem için harcama kaydı yok"
            text="Her kuruşun bir hikâyesi var." action={<button className="btn-primary" onClick={() => setAdding(true)}>Harcama ekle</button>} />
        } />
      </Card>

      <TransactionFormModal open={adding} type="expense" onClose={() => setAdding(false)} />
      <CategoryFormModal open={catModal} kind="expense" onClose={() => setCatModal(false)} />
    </div>
  );
}
