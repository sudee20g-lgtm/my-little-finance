import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addMonths, monthLabel, periodRange, formatDate } from '../lib/dates';
import { useFinance } from '../context/FinanceContext';

export function MonthPicker({ value, onChange, showRange = true }: { value: string; onChange(v: string): void; showRange?: boolean }) {
  const { data } = useFinance();
  const sd = data.settings.month_start_day;
  const r = periodRange(value, sd);
  return (
    <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1">
      <button className="icon-btn h-8 w-8" onClick={() => onChange(addMonths(value, -1))} aria-label="Önceki ay"><ChevronLeft className="h-4 w-4" /></button>
      <div className="min-w-[128px] px-1 text-center">
        <p className="font-display text-sm font-semibold leading-tight">{monthLabel(value)}</p>
        {showRange && sd !== 1 && <p className="text-[10px] text-muted">{formatDate(r.start)} – {formatDate(r.end)}</p>}
      </div>
      <button className="icon-btn h-8 w-8" onClick={() => onChange(addMonths(value, 1))} aria-label="Sonraki ay"><ChevronRight className="h-4 w-4" /></button>
    </div>
  );
}
