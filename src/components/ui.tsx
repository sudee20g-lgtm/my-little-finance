import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CATEGORY_ICONS } from './icons';
import { ArrowDownRight, ArrowUpRight, CircleEllipsis, Heart, Loader2, Sparkle, X } from 'lucide-react';
import { kurusToInput, parseMoney, currencySymbol } from '../lib/money';
import type { Category, Currency } from '../lib/types';

export function cx(...xs: Array<string | false | null | undefined>) {
  return xs.filter(Boolean).join(' ');
}

export function CategoryIcon({ name, className = 'h-4 w-4' }: { name: string; className?: string }) {
  const I = CATEGORY_ICONS[name] ?? CircleEllipsis;
  return <I className={className} strokeWidth={1.8} />;
}

export function CategoryBadge({ category, size = 'md' }: { category: Category | null | undefined; size?: 'sm' | 'md' | 'lg' }) {
  const s = { sm: 'h-7 w-7 rounded-lg', md: 'h-9 w-9 rounded-xl', lg: 'h-11 w-11 rounded-2xl' }[size];
  const i = { sm: 'h-3.5 w-3.5', md: 'h-4 w-4', lg: 'h-5 w-5' }[size];
  const color = category?.color ?? '#96868C';
  return (
    <span className={cx('cat-ico inline-flex shrink-0 items-center justify-center', s)} style={{ ['--cat' as string]: color }}>
      <CategoryIcon name={category?.icon ?? 'CircleEllipsis'} className={i} />
    </span>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-[28px]">
          <span className="text-gradient">{title}</span>
          <Sparkle className="h-4 w-4 animate-drift text-burgundy/40" fill="currentColor" />
        </h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ children, className, title, action, subtitle }: { children: ReactNode; className?: string; title?: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <section className={cx('card p-5 sm:p-6', className)}>
      {(title || action) && (
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            {title && <h2 className="text-base font-semibold text-ink">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-muted">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Modal({ open, onClose, title, children, wide, footer }: {
  open: boolean; onClose(): void; title: ReactNode; children: ReactNode; wide?: boolean; footer?: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-[#2a1720]/40 backdrop-blur-[2px] animate-fade-up" />
      <div className={cx('relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-lift animate-fade-up sm:rounded-3xl',
        wide ? 'sm:max-w-2xl' : 'sm:max-w-lg')}>
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <h3 className="flex items-center gap-2 text-lg font-semibold">{title}</h3>
          <button className="icon-btn" onClick={onClose} aria-label="Kapat"><X className="h-4 w-4" /></button>
        </div>
        <div className="scrollbar-thin overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-line bg-cream/60 px-6 py-4">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Sil', onConfirm, onClose }: {
  open: boolean; title: string; message: ReactNode; confirmLabel?: string; onConfirm(): Promise<void> | void; onClose(): void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Modal open={open} onClose={onClose} title={title}
      footer={<>
        <button className="btn-ghost" onClick={onClose}>Vazgeç</button>
        <button className="btn bg-danger text-white hover:opacity-90" disabled={busy}
          onClick={async () => { setBusy(true); try { await onConfirm(); onClose(); } catch { /* toast gösterildi */ } finally { setBusy(false); } }}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}{confirmLabel}
        </button>
      </>}>
      <p className="text-sm leading-relaxed text-muted">{message}</p>
    </Modal>
  );
}

export function Field({ label, children, hint, error, className }: { label: string; children: ReactNode; hint?: ReactNode; error?: string; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="label">{label}</span>
      {children}
      {error ? <span data-error className="mt-1 block text-xs text-danger">{error}</span> : hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

/**
 * Yazarken binlik ayırıcıyı ekler: "11211" → "11.211", "1250,5" → "1.250,5".
 * Nokta binlik ayırıcıdır; ondalık için virgül (ya da sona yazılan tek nokta) kullanılır.
 */
function formatMoneyTyping(raw: string, caret: number) {
  // İmleçten önceki anlamlı karakter sayısı (rakam ve virgül)
  let before = raw.slice(0, caret);
  let s = raw.replace(/[^\d.,]/g, '');
  if (!s.includes(',')) {
    // Sona yazılan tek nokta ya da 1–2 haneli kuruş ("12.5") ondalık sayılır
    const m = s.match(/^([\d.]*\d)\.(\d{0,2})$/);
    if (m && !/^\d{1,3}(\.\d{3})+$/.test(s)) { s = m[1] + ',' + m[2]; before = before.replace(/\.(?=[^.]*$)/, ','); }
  }
  const comma = s.indexOf(',');
  let whole = (comma >= 0 ? s.slice(0, comma) : s).replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  const frac = comma >= 0 ? s.slice(comma + 1).replace(/\D/g, '').slice(0, 2) : null;
  if (whole === '' && frac !== null) whole = '0';
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const text = grouped + (frac !== null ? ',' + frac : '');
  // İmleci aynı rakamın arkasına koy
  const want = before.replace(/[^\d,]/g, '').replace(/^0+(?=\d)/, '').length;
  let pos = 0, seen = 0;
  while (pos < text.length && seen < want) { if (text[pos] !== '.') seen++; pos++; }
  return { text, caret: pos };
}

/** Kuruş tabanlı tutar alanı. Kullanıcı "1.250,50" gibi yazabilir. */
export function MoneyInput({ value, onChange, currency = 'TRY', autoFocus, placeholder = '0,00', id }: {
  value: number | null; onChange(v: number | null): void; currency?: Currency; autoFocus?: boolean; placeholder?: string; id?: string;
}) {
  const [text, setText] = useState(value != null ? kurusToInput(value) : '');
  const last = useRef(value);
  const ref = useRef<HTMLInputElement>(null);
  const caretRef = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (caretRef.current != null && ref.current && document.activeElement === ref.current) ref.current.setSelectionRange(caretRef.current, caretRef.current);
    caretRef.current = null;
  }, [text]);
  useEffect(() => {
    if (value !== last.current) { setText(value != null ? kurusToInput(value) : ''); last.current = value; }
  }, [value]);
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted">{currencySymbol(currency)}</span>
      <input ref={ref} id={id} className="input pl-8 font-semibold tabular-nums" inputMode="decimal" autoFocus={autoFocus} placeholder={placeholder}
        value={text}
        onChange={(e) => {
          const el = e.target;
          const { text: t, caret } = formatMoneyTyping(el.value, el.selectionStart ?? el.value.length);
          setText(t); caretRef.current = caret;
          const v = parseMoney(t); last.current = v; onChange(v);
        }}
        onBlur={() => { if (value != null) setText(kurusToInput(value)); }} />
    </div>
  );
}

export function Progress({ ratio, color, height = 'h-2.5', track = 'bg-blush' }: { ratio: number; color?: string; height?: string; track?: string }) {
  const pct = Math.max(0, Math.min(1, ratio)) * 100;
  return (
    <div className={cx('relative w-full overflow-hidden rounded-full', height, track)}>
      <div className="h-full rounded-full transition-[width] duration-700 ease-out"
        style={{ width: `${pct}%`, background: color ?? 'rgb(var(--burgundy))' }} />
    </div>
  );
}

export function EmptyState({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-cream/50 px-6 py-10 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-blush text-burgundy">
        {icon ?? <Heart className="h-5 w-5" />}
      </div>
      <p className="font-display font-semibold text-ink">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-muted">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options, size = 'md' }: {
  value: T; onChange(v: NoInfer<T>): void; options: Array<{ value: NoInfer<T>; label: ReactNode }>; size?: 'sm' | 'md';
}) {
  return (
    <div className="inline-flex rounded-xl bg-blush p-1">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={cx('rounded-lg font-semibold transition', size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-sm',
            value === o.value ? 'bg-surface text-burgundy shadow-sm' : 'text-muted hover:text-ink')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange(v: boolean): void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
      className={cx('relative h-6 w-11 shrink-0 rounded-full transition', checked ? 'bg-burgundy' : 'bg-line')}>
      <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
    </button>
  );
}

export function Spinner({ label = 'Yükleniyor…' }: { label?: string }) {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-muted">
      <Heart className="h-7 w-7 animate-pulse text-burgundy" fill="currentColor" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function ChangePill({ ratio, invert }: { ratio: number | null; invert?: boolean }) {
  if (ratio === null) return <span className="chip bg-blush text-muted">yeni</span>;
  const up = ratio > 0;
  const good = invert ? !up : up;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  if (Math.abs(ratio) < 0.0005) return <span className="chip bg-blush text-muted">değişim yok</span>;
  return (
    <span className={cx('chip', good ? 'bg-sage/15 text-[#5d7a62]' : 'bg-peach/20 text-[#a7683a]')}>
      <Icon className="h-3 w-3" />%{Math.abs(ratio * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}
    </span>
  );
}

/** Görseli küçültüp data URL olarak döndürür (profil / hedef görselleri için). */
export function resizeImage(file: File, max = 600, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) return reject(new Error('Lütfen bir görsel dosyası seç.'));
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      resolve(c.toDataURL('image/jpeg', quality));
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => reject(new Error('Görsel okunamadı.'));
    img.src = URL.createObjectURL(file);
  });
}
