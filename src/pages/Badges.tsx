import { useMemo, useState } from 'react';
import {
  BookHeart, CalendarHeart, CreditCard, Crown, Flame, Gem, Gift, HandHeart, Heart, Leaf, Lock, Moon, NotebookPen, PiggyBank,
  Receipt, ShieldCheck, Sparkles, Target, Trophy, type LucideIcon,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { computeBadges, dataYears, loggingStreak, noSpendDays, noSpendStreaks } from '../lib/insights';
import { todayISO } from '../lib/dates';
import { PageHeader, Progress, cx } from '../components/ui';
import { YearSummary } from '../components/YearSummary';

const ICONS: Record<string, LucideIcon> = {
  BookHeart, CalendarHeart, CreditCard, Crown, Flame, Gem, Gift, HandHeart, Heart, Leaf, Moon, NotebookPen, PiggyBank, Receipt, ShieldCheck, Sparkles, Target, Trophy,
};

export default function BadgesPage() {
  const { data } = useFinance();
  const badges = useMemo(() => computeBadges(data), [data]);
  const streak = useMemo(() => loggingStreak(data), [data]);
  const ns = useMemo(() => noSpendStreaks(data), [data]);
  const ym = todayISO().slice(0, 7);
  const nsMonth = useMemo(() => noSpendDays(data, `${ym}-01`).length, [data, ym]);
  const years = dataYears(data);
  const [year, setYear] = useState<number | null>(null);
  const done = badges.filter((b) => b.done);

  return (
    <div>
      <PageHeader title="Rozetlerim" subtitle="Küçük adımların da kutlanmayı hak ediyor ♡" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={Flame} color="#F07F45" label="Kayıt serisi" value={`${streak.current} gün`} hint={streak.today ? 'Bugün de kayıt girdin ✨' : streak.current ? 'Bugün bir kayıt girersen seri sürer' : 'Bugün bir kayıtla başlayabilirsin'} />
        <Stat icon={Leaf} color="#3FAE72" label="Bu ay harcamasız gün" value={`${nsMonth} gün`} hint="Takvimde kalple işaretli" />
        <Stat icon={Moon} color="#7E63E6" label="En uzun sakin seri" value={`${ns.best} gün`} hint={ns.current ? `Şu an ${ns.current} gündür harcamasızsın` : `Toplam ${ns.total} harcamasız gün`} />
        <Stat icon={Trophy} color="#EDA82F" label="Kazandığın rozetler" value={`${done.length} / ${badges.length}`} hint={done.length ? `Son: ${done[done.length - 1].title}` : 'İlk rozetin çok yakın'} />
      </div>

      {/* Yılın özeti */}
      <div className="relative mt-6 overflow-hidden rounded-3xl bg-gradient-to-br from-[#5B102A] via-[#800F35] to-[#D9408D] p-6 text-white shadow-lift sm:p-8">
        <Heart className="absolute -right-6 -top-6 h-36 w-36 rotate-12 text-white/10" fill="currentColor" />
        <Sparkles className="absolute bottom-6 right-24 h-6 w-6 animate-drift text-white/40" />
        <p className="text-xs font-semibold uppercase tracking-widest text-white/70">Yılın özeti</p>
        <h2 className="mt-1 font-display text-2xl font-bold sm:text-3xl">Bir yılın hikâyesi, birkaç kaydırmada ✨</h2>
        <p className="mt-2 max-w-lg text-sm text-white/85">En çok yer açtığın kategori, en sakin ayın, harcamasız günlerin ve birikimlerin.</p>
        <div className="mt-5 flex flex-wrap gap-2">
          {years.length === 0 && <span className="rounded-full bg-white/15 px-4 py-2 text-sm">Kayıt girdikçe burada açılacak</span>}
          {years.map((y) => (
            <button key={y} className="rounded-full bg-white px-5 py-2 font-semibold text-burgundy shadow-sm transition hover:scale-105" onClick={() => setYear(y)}>{y} özetini aç</button>
          ))}
        </div>
      </div>

      <h2 className="mb-3 mt-8 font-display text-lg font-semibold">Rozetler</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
        {badges.map((b) => {
          const Icon = ICONS[b.icon] ?? Sparkles;
          return (
            <div key={b.id} className={cx('card flex items-start gap-3 p-4 transition', b.done ? 'ring-1 ring-burgundy/10' : 'opacity-75')}>
              <span className={cx('relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl',
                b.done ? 'bg-gradient-to-br from-[#800F35] to-[#E0457B] text-white shadow-sm' : 'bg-cream text-muted')}>
                <Icon className="h-5 w-5" />
                {!b.done && <Lock className="absolute -bottom-1 -right-1 h-4 w-4 rounded-full bg-surface p-0.5 text-muted" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{b.title}</p>
                <p className="text-xs text-muted">{b.done ? b.text : b.hint}</p>
                {!b.done && b.progress > 0 && <div className="mt-2"><Progress ratio={b.progress} height="h-1.5" /></div>}
              </div>
            </div>
          );
        })}
      </div>
      {year != null && <YearSummary year={year} onClose={() => setYear(null)} />}
    </div>
  );
}

function Stat({ icon: Icon, color, label, value, hint }: { icon: LucideIcon; color: string; label: string; value: string; hint: string }) {
  return (
    <div className="card p-5">
      <div className="flex items-center gap-3">
        <span className="cat-ico flex h-10 w-10 items-center justify-center rounded-xl" style={{ ['--cat' as string]: color }}><Icon className="h-5 w-5" /></span>
        <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      </div>
      <p className="mt-3 font-display text-2xl font-bold">{value}</p>
      <p className="text-xs text-muted">{hint}</p>
    </div>
  );
}
