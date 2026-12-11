import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { CircleCheck, Info, X } from 'lucide-react';

type Kind = 'success' | 'error' | 'info';
interface ToastItem { id: number; text: string; kind: Kind }
interface ToastCtx { show(text: string, kind?: Kind): void }

const Ctx = createContext<ToastCtx | null>(null);
let counter = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const dismiss = (id: number) => setItems((xs) => xs.filter((x) => x.id !== id));
  const show = useCallback((text: string, kind: Kind = 'success') => {
    const id = ++counter;
    setItems((xs) => [...xs.slice(-2), { id, text, kind }]);
    setTimeout(() => dismiss(id), kind === 'error' ? 6000 : 3200);
  }, []);
  const value = useMemo(() => ({ show }), [show]);
  return (
    <Ctx.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4 sm:bottom-6 sm:right-6 sm:items-end">
        {items.map((t) => (
          <div key={t.id} role="status"
            className={`pointer-events-auto flex max-w-sm animate-fade-up items-start gap-3 rounded-2xl border px-4 py-3 text-sm shadow-lift ${
              t.kind === 'error' ? 'border-danger/30 bg-surface text-ink' : 'border-line bg-surface text-ink'}`}>
            {t.kind === 'error' ? <Info className="mt-0.5 h-4 w-4 shrink-0 text-danger" /> : <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-sage" />}
            <span className="flex-1">{t.text}</span>
            <button onClick={() => dismiss(t.id)} className="text-muted hover:text-ink" aria-label="Kapat"><X className="h-4 w-4" /></button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useToast must be used inside ToastProvider');
  return c;
}
