import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { ICON_CHOICES, PALETTE } from '../lib/defaults';
import type { Category, TxType } from '../lib/types';
import { CategoryIcon, cx, Field, Modal, Segmented } from './ui';

export function CategoryFormModal({ open, onClose, kind: initialKind, editing, onCreated }: {
  open: boolean; onClose(): void; kind?: TxType; editing?: Category | null; onCreated?(c: Category): void;
}) {
  const { addCategory, updateCategory } = useFinance();
  const [kind, setKind] = useState<TxType>('expense');
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('Sparkles');
  const [color, setColor] = useState(PALETTE[0]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setKind(editing?.kind ?? initialKind ?? 'expense');
    setName(editing?.name ?? '');
    setIcon(editing?.icon ?? 'Sparkles');
    setColor(editing?.color ?? PALETTE[0]);
    setError('');
  }, [open, editing, initialKind]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!name.trim()) return setError('Kategoriye bir isim ver.');
    setBusy(true);
    try {
      if (editing) await updateCategory(editing.id, { name: name.trim(), icon, color });
      else onCreated?.(await addCategory({ kind, name: name.trim(), icon, color }));
      onClose();
    } catch { /* toast */ } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={editing ? 'Kategoriyi düzenle' : 'Yeni kategori'}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Vazgeç</button>
        <button className="btn-primary" form="cat-form" type="submit" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Kaydet</button>
      </>}>
      <form id="cat-form" onSubmit={submit} className="space-y-4">
        {!editing && !initialKind && (
          <Segmented value={kind} onChange={setKind} options={[{ value: 'expense', label: 'Gider' }, { value: 'income', label: 'Gelir' }]} />
        )}
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl" style={{ background: color + '1f', color }}>
            <CategoryIcon name={icon} className="h-5 w-5" />
          </span>
          <Field label="Kategori adı" error={error} className="flex-1">
            <input className="input" value={name} maxLength={60} autoFocus onChange={(e) => setName(e.target.value)} placeholder="ör. Kitaplar" />
          </Field>
        </div>
        <div>
          <span className="label">Renk</span>
          <div className="flex flex-wrap gap-2">
            {PALETTE.map((c) => (
              <button type="button" key={c} onClick={() => setColor(c)} aria-label={c}
                className={cx('h-7 w-7 rounded-full ring-offset-2 ring-offset-surface transition', color === c && 'ring-2 ring-ink/40')} style={{ background: c }} />
            ))}
          </div>
        </div>
        <div>
          <span className="label">İkon</span>
          <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-11">
            {ICON_CHOICES.map((i) => (
              <button type="button" key={i} onClick={() => setIcon(i)} aria-label={i}
                className={cx('flex h-9 items-center justify-center rounded-lg border transition',
                  icon === i ? 'border-burgundy bg-blush text-burgundy' : 'border-transparent text-muted hover:bg-cream hover:text-ink')}>
                <CategoryIcon name={i} />
              </button>
            ))}
          </div>
        </div>
      </form>
    </Modal>
  );
}
