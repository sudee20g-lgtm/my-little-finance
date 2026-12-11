import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Heart } from 'lucide-react';
import { formatDate, MONTHS, parseISO, toISODate, todayISO } from '../lib/dates';
import { cx } from './ui';

/**
 * Siteye özel açılır pencere: body'ye taşınır (modal kaydırma alanında kesilmez),
 * tetikleyicinin altına konumlanır, yer yoksa yukarı açılır.
 */
function usePopover(open: boolean, close: () => void) {
  const anchor = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number; up: boolean } | null>(null);

  useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const place = () => {
      const r = anchor.current?.getBoundingClientRect();
      if (!r) return;
      const h = pop.current?.offsetHeight ?? 320;
      const up = r.bottom + h + 8 > window.innerHeight && r.top - h - 8 > 0;
      setPos({ top: up ? r.top - h - 6 : r.bottom + 6, left: Math.min(r.left, window.innerWidth - Math.max(r.width, 280) - 8), width: r.width, up });
    };
    place();
    const raf = requestAnimationFrame(place);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!anchor.current?.contains(t) && !pop.current?.contains(t)) close();
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [open, close]);

  return { anchor, pop, pos };
}

function Panel({ pop, pos, children, minWidth, onKeyDown }: {
  pop: React.RefObject<HTMLDivElement | null>; pos: { top: number; left: number; width: number } | null; children: ReactNode; minWidth?: number;
  onKeyDown?(e: React.KeyboardEvent): void;
}) {
  return createPortal(
    <div ref={pop} onKeyDown={onKeyDown}
      className="fixed z-[60] animate-fade-up rounded-2xl border border-line bg-surface p-2 shadow-lift"
      style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, minWidth: Math.max(pos?.width ?? 0, minWidth ?? 0), visibility: pos ? 'visible' : 'hidden' }}>
      {children}
    </div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* Tarih seçici                                                        */
/* ------------------------------------------------------------------ */

const WEEKDAYS = ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pa'];

export function DateInput({ value, onChange, min, max, placeholder = 'Tarih seç', clearable, className, ariaLabel }: {
  value: string; onChange(v: string): void; min?: string; max?: string; placeholder?: string; clearable?: boolean; className?: string; ariaLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const { anchor, pop, pos } = usePopover(open, close);
  const base = value ? parseISO(value) : new Date();
  const [view, setView] = useState({ y: base.getFullYear(), m: base.getMonth() });
  const [pickYear, setPickYear] = useState(false);

  useEffect(() => {
    if (!open) return;
    const d = value ? parseISO(value) : new Date();
    setView({ y: d.getFullYear(), m: d.getMonth() });
    setPickYear(false);
  }, [open, value]);

  const days = useMemo(() => {
    const first = new Date(view.y, view.m, 1);
    const offset = (first.getDay() + 6) % 7; // Pazartesi başlangıç
    return Array.from({ length: 42 }, (_, i) => new Date(view.y, view.m, 1 - offset + i));
  }, [view]);

  const today = todayISO();
  const move = (n: number) => setView((v) => { const d = new Date(v.y, v.m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const pick = (iso: string) => { onChange(iso); close(); anchor.current?.focus(); };
  const disabled = (iso: string) => (!!min && iso < min) || (!!max && iso > max);

  return (
    <>
      <button ref={anchor} type="button" aria-label={ariaLabel} aria-haspopup="dialog" aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); close(); } }}
        className={cx('input flex items-center justify-between gap-2 text-left', open && 'border-burgundy/50 ring-4 ring-burgundy/10', className)}>
        <span className={cx('truncate', !value && 'text-muted/70')}>{value ? formatDate(value) : placeholder}</span>
        <CalendarDays className="h-4 w-4 shrink-0 text-burgundy/60" />
      </button>
      {open && (
        <Panel pop={pop} pos={pos} minWidth={288} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); anchor.current?.focus(); } }}>
          <div className="w-[272px] select-none p-1">
            <div className="mb-2 flex items-center justify-between">
              <button type="button" className="icon-btn h-8 w-8" onClick={() => (pickYear ? setView((v) => ({ ...v, y: v.y - 12 })) : move(-1))} aria-label="Önceki"><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" onClick={() => setPickYear((p) => !p)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-display text-sm font-semibold text-ink hover:bg-blush hover:text-burgundy">
                {pickYear ? `${view.y - 5} – ${view.y + 6}` : `${MONTHS[view.m]} ${view.y}`}
                <ChevronDown className={cx('h-3.5 w-3.5 transition', pickYear && 'rotate-180')} />
              </button>
              <button type="button" className="icon-btn h-8 w-8" onClick={() => (pickYear ? setView((v) => ({ ...v, y: v.y + 12 })) : move(1))} aria-label="Sonraki"><ChevronRight className="h-4 w-4" /></button>
            </div>

            {pickYear ? (
              <div className="grid grid-cols-3 gap-1.5 py-1">
                {Array.from({ length: 12 }, (_, i) => view.y - 5 + i).map((y) => (
                  <button type="button" key={y} onClick={() => { setView((v) => ({ ...v, y })); setPickYear(false); }}
                    className={cx('rounded-xl py-2 text-sm font-medium transition', y === view.y ? 'bg-burgundy text-white [[data-theme=dark]_&]:text-canvas' : 'text-ink hover:bg-blush hover:text-burgundy')}>
                    {y}
                  </button>
                ))}
                <div className="col-span-3 mt-1 grid grid-cols-4 gap-1">
                  {MONTHS.map((m, i) => (
                    <button type="button" key={m} onClick={() => { setView((v) => ({ ...v, m: i })); setPickYear(false); }}
                      className={cx('rounded-lg py-1.5 text-xs font-medium transition', i === view.m ? 'bg-blush text-burgundy' : 'text-muted hover:bg-cream hover:text-ink')}>
                      {m.slice(0, 3)}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <>
                <div className="mb-1 grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-wide text-muted">
                  {WEEKDAYS.map((d) => <span key={d} className="py-1">{d}</span>)}
                </div>
                <div className="grid grid-cols-7 gap-0.5">
                  {days.map((d) => {
                    const iso = toISODate(d);
                    const inMonth = d.getMonth() === view.m;
                    const sel = iso === value;
                    const isToday = iso === today;
                    const off = disabled(iso);
                    return (
                      <button type="button" key={iso} disabled={off} onClick={() => pick(iso)}
                        className={cx('relative flex h-9 items-center justify-center rounded-xl text-sm tabular-nums transition',
                          sel ? 'bg-burgundy font-semibold text-white shadow-sm [[data-theme=dark]_&]:text-canvas'
                            : off ? 'cursor-not-allowed text-muted/30'
                              : inMonth ? 'text-ink hover:bg-blush hover:text-burgundy' : 'text-muted/50 hover:bg-cream',
                          isToday && !sel && 'font-semibold text-burgundy ring-1 ring-inset ring-burgundy/40')}>
                        {d.getDate()}
                        {isToday && !sel && <Heart className="absolute bottom-0.5 h-1.5 w-1.5 text-burgundy" fill="currentColor" />}
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            <div className="mt-2 flex items-center justify-between border-t border-line pt-2">
              {clearable ? <button type="button" className="rounded-lg px-2 py-1 text-xs font-semibold text-muted hover:bg-cream hover:text-ink" onClick={() => pick('')}>Temizle</button> : <span />}
              <button type="button" disabled={disabled(today)} className="rounded-lg px-2 py-1 text-xs font-semibold text-burgundy hover:bg-blush disabled:opacity-40" onClick={() => pick(today)}>Bugün ♡</button>
            </div>
          </div>
        </Panel>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Açılır menü                                                         */
/* ------------------------------------------------------------------ */

export interface SelectOption { value: string; label: ReactNode; group?: string; hint?: ReactNode; text?: string }

export function Select({ value, onChange, options, placeholder = 'Seç', className, ariaLabel, icon, size = 'md' }: {
  value: string; onChange(v: string): void; options: SelectOption[]; placeholder?: string; className?: string; ariaLabel?: string;
  icon?: ReactNode; size?: 'sm' | 'md';
}) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const { anchor, pop, pos } = usePopover(open, close);
  const [active, setActive] = useState(-1);
  const listRef = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value);

  useEffect(() => {
    if (open) setActive(Math.max(0, options.findIndex((o) => o.value === value)));
  }, [open, options, value]);

  useEffect(() => {
    if (!open || active < 0) return;
    listRef.current?.querySelector<HTMLElement>(`[data-idx="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  const choose = (v: string) => { onChange(v); close(); anchor.current?.focus(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); setOpen(true); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); anchor.current?.focus(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(options.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (options[active]) choose(options[active].value); }
    else if (e.key === 'Tab') close();
  };

  let lastGroup: string | undefined;
  return (
    <>
      <button ref={anchor} type="button" role="combobox" aria-label={ariaLabel} aria-haspopup="listbox" aria-expanded={open}
        onClick={() => setOpen((o) => !o)} onKeyDown={onKey}
        className={cx('input flex items-center justify-between gap-2 text-left', size === 'sm' && 'py-1.5 text-xs', open && 'border-burgundy/50 ring-4 ring-burgundy/10', className)}>
        <span className="flex min-w-0 items-center gap-2">
          {icon}
          <span className={cx('truncate', !current && 'text-muted/70')}>{current ? current.label : placeholder}</span>
        </span>
        <ChevronDown className={cx('h-4 w-4 shrink-0 text-burgundy/60 transition', open && 'rotate-180')} />
      </button>
      {open && (
        <Panel pop={pop} pos={pos} minWidth={200} onKeyDown={onKey}>
          <div ref={listRef} role="listbox" className="scrollbar-thin max-h-72 overflow-y-auto">
            {options.map((o, i) => {
              const header = o.group && o.group !== lastGroup ? o.group : null;
              lastGroup = o.group;
              const sel = o.value === value;
              return (
                <div key={o.value + i}>
                  {header && <p className={cx('px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-burgundy/70', i > 0 ? 'mt-2 border-t border-line pt-2' : 'pt-1')}>{header}</p>}
                  <button type="button" role="option" aria-selected={sel} data-idx={i}
                    onMouseEnter={() => setActive(i)} onClick={() => choose(o.value)}
                    className={cx('flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm transition',
                      sel ? 'font-semibold text-burgundy' : 'text-ink', i === active ? 'bg-blush' : 'hover:bg-cream')}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{o.label}</span>
                      {o.hint && <span className="block truncate text-[11px] font-normal text-muted">{o.hint}</span>}
                    </span>
                    {sel && <Check className="h-4 w-4 shrink-0 text-burgundy" />}
                  </button>
                </div>
              );
            })}
          </div>
        </Panel>
      )}
    </>
  );
}
