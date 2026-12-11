import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useFinance } from '../context/FinanceContext';
import { formatMoney } from '../lib/money';

export const CHART = { income: '#4F9668', expense: '#CD3A56', savings: '#E0A26F', grid: '#EEE2E6', axis: '#96868C' };

function useFmt() {
  const { data } = useFinance();
  return (v: number, compact = false) => formatMoney(v, data.settings.currency, { compact });
}

function TooltipBox({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string; payload: Record<string, unknown> }>; label?: string }) {
  const fmt = useFmt();
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-lift">
      {label && <p className="mb-1 font-semibold text-ink">{label}</p>}
      {payload.map((p) => (
        <p key={p.name} className="flex items-center gap-2 text-muted">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color || (p.payload.fill as string) }} />
          {p.name}: <span className="font-semibold text-ink">{fmt(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

const axisProps = { tickLine: false, axisLine: false, tick: { fill: CHART.axis, fontSize: 11 } } as const;

export function IncomeExpenseChart({ rows, height = 280, activeIndex, onSelect }: {
  rows: Array<{ label: string; income: number; expense: number; savings: number }>; height?: number; activeIndex?: number; onSelect?(index: number): void;
}) {
  const dim = (i: number) => (activeIndex == null || activeIndex === i ? 1 : 0.4);
  const fmt = useFmt();
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows} barGap={3} barCategoryGap="22%" margin={{ top: 8, right: 4, left: 0, bottom: 0 }}
        style={onSelect ? { cursor: 'pointer' } : undefined}
        onClick={(st) => { const i = (st as { activeTooltipIndex?: number | string | null })?.activeTooltipIndex; if (onSelect && i != null) onSelect(Number(i)); }}>
        <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 4" />
        <XAxis dataKey="label" {...axisProps} />
        <YAxis {...axisProps} width={64} tickFormatter={(v: number) => fmt(v, true)} />
        <Tooltip content={<TooltipBox />} cursor={{ fill: 'rgba(244,220,229,.35)' }} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, paddingTop: 8 }} />
        {(['income', 'expense', 'savings'] as const).map((k) => (
          <Bar key={k} dataKey={k} name={{ income: 'Gelir', expense: 'Gider', savings: 'Birikim' }[k]} fill={CHART[k]} radius={[6, 6, 0, 0]} maxBarSize={28}>
            {rows.map((_, i) => <Cell key={i} fill={CHART[k]} fillOpacity={dim(i)} />)}
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Sparkline({ values, color }: { values: number[]; color: string }) {
  const data = values.map((v, i) => ({ i, v }));
  const id = 'sp' + color.replace('#', '');
  return (
    <ResponsiveContainer width="100%" height={40}>
      <AreaChart data={data} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity={0.28} />
            <stop offset="100%" stopColor={color} stopOpacity={0} />
          </linearGradient>
        </defs>
        <Area type="monotone" dataKey="v" stroke={color} strokeWidth={2} fill={`url(#${id})`} dot={false} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function DonutChart({ rows, height = 240, center }: { rows: Array<{ name: string; value: number; color: string }>; height?: number; center?: React.ReactNode }) {
  return (
    <div className="relative" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={rows} dataKey="value" nameKey="name" innerRadius="64%" outerRadius="92%" paddingAngle={2} stroke="none">
            {rows.map((r) => <Cell key={r.name} fill={r.color} />)}
          </Pie>
          <Tooltip content={<TooltipBox />} />
        </PieChart>
      </ResponsiveContainer>
      {center && <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">{center}</div>}
    </div>
  );
}

export function DailyBars({ rows, height = 200 }: { rows: Array<{ label: string; expense: number; income: number }>; height?: number }) {
  const fmt = useFmt();
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={rows} margin={{ top: 8, right: 4, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 4" />
        <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" />
        <YAxis {...axisProps} width={60} tickFormatter={(v: number) => fmt(v, true)} />
        <Tooltip content={<TooltipBox />} cursor={{ fill: 'rgba(244,220,229,.35)' }} />
        <Bar dataKey="expense" name="Gider" fill={CHART.expense} radius={[4, 4, 0, 0]} maxBarSize={14} />
      </BarChart>
    </ResponsiveContainer>
  );
}
