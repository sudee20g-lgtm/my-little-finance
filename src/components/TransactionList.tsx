import { useState } from 'react';
import { Layers, NotebookPen, Paperclip, Pencil, Repeat, Trash2 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { formatDate } from '../lib/dates';
import { cardsOf, paymentLabel, SPENDING_TYPES } from '../lib/defaults';
import type { Transaction } from '../lib/types';
import { useCategory, useMoney } from './hooks';
import { CategoryBadge, ConfirmDialog, cx } from './ui';
import { ReceiptViewer, TransactionFormModal } from './TransactionForm';

export function TransactionRow({ t, onEdit, onDelete, compact }: { t: Transaction; onEdit?(): void; onDelete?(): void; compact?: boolean }) {
  const money = useMoney();
  const cat = useCategory()(t.category_id);
  const { data } = useFinance();
  const [receipt, setReceipt] = useState(false);
  return (
    <div className="group flex items-center gap-3 rounded-xl px-2 py-2.5 transition hover:bg-cream sm:px-3">
      <CategoryBadge category={cat} />
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-ink">
          <span className="truncate">{t.title}</span>
          {(t.is_recurring || t.recurrence_source_id) && <Repeat className="h-3 w-3 shrink-0 text-muted" aria-label="Tekrarlayan" />}
          {t.installment_id && <Layers className="h-3 w-3 shrink-0 text-muted" aria-label="Taksit" />}
          {t.receipt_url && (
            <button type="button" onClick={() => setReceipt(true)} className="shrink-0 rounded p-0.5 text-burgundy/70 hover:bg-blush" aria-label="Fişi göster" title="Fişi göster">
              <Paperclip className="h-3 w-3" />
            </button>
          )}
        </p>
        <p className="truncate text-xs text-muted">
          {cat?.name ?? 'Kategorisiz'} · {formatDate(t.date)}
          {!compact && t.payment_method && <> · {paymentLabel(t, cardsOf(data.settings))}</>}
          {!compact && t.spending_type && <> · {SPENDING_TYPES[t.spending_type].label}</>}
        </p>
        {!compact && t.note && (
          <p className="mt-1 flex items-start gap-1 text-xs italic text-burgundy/80"><NotebookPen className="mt-0.5 h-3 w-3 shrink-0" />{t.note}</p>
        )}
      </div>
      <div className="text-right">
        <p className={cx('whitespace-nowrap text-sm font-bold tabular-nums', t.type === 'income' ? 'text-income' : 'text-expense')}>
          {t.type === 'income' ? '+' : '−'}{money(t.amount)}
        </p>
        <p className={cx('text-[11px] font-medium', t.type === 'income' ? 'text-income/80' : 'text-expense/80')}>{t.type === 'income' ? 'Gelir' : 'Gider'}</p>
      </div>
      {receipt && t.receipt_url && <ReceiptViewer src={t.receipt_url} onClose={() => setReceipt(false)} />}
      {(onEdit || onDelete) && (
        <div className="flex shrink-0 gap-0.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          {onEdit && <button className="icon-btn h-8 w-8" onClick={onEdit} aria-label="Düzenle"><Pencil className="h-3.5 w-3.5" /></button>}
          {onDelete && <button className="icon-btn h-8 w-8 hover:text-danger" onClick={onDelete} aria-label="Sil"><Trash2 className="h-3.5 w-3.5" /></button>}
        </div>
      )}
    </div>
  );
}

/** Düzenleme/silme modalleri dahil işlem listesi. */
export function TransactionList({ items, compact, empty }: { items: Transaction[]; compact?: boolean; empty?: React.ReactNode }) {
  const { deleteTransactions } = useFinance();
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [deleting, setDeleting] = useState<Transaction | null>(null);
  if (!items.length) return <>{empty}</>;
  return (
    <>
      <div className="-mx-2 divide-y divide-line/60 sm:-mx-3">
        {items.map((t) => (
          <TransactionRow key={t.id} t={t} compact={compact} onEdit={() => setEditing(t)} onDelete={() => setDeleting(t)} />
        ))}
      </div>
      <TransactionFormModal open={!!editing} type={editing?.type ?? 'expense'} editing={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog open={!!deleting} title="İşlemi sil" onClose={() => setDeleting(null)}
        message={<>“{deleting?.title}” kaydını silmek istediğine emin misin? Bu işlem geri alınamaz.
          {deleting?.is_recurring && ' Bu tekrarlayan bir kayıt; gelecek aylarda yeniden oluşturulmayacak.'}
          {deleting?.installment_id && ' Bu bir taksit; silersen bu taksit yeniden eklenmez. Planın tamamı için Kartlarım sayfasına bakabilirsin.'}</>}
        onConfirm={() => deleteTransactions([deleting!.id])} />
    </>
  );
}
