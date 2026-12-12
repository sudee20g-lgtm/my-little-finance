import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, Heart, Sparkle, Star, X } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { yearSummary } from '../lib/insights';
import { MONTHS, formatDate } from '../lib/dates';
import { useMoney } from './hooks';
import { cx } from './ui';

const WEEKDAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];

/** Hikâye gibi kayan yıl sonu özeti. */
export function YearSummary({ year, onClose }: { year: number; onClose(): void }) {
  const { data } = useFinance();
  const money = useMoney();
  const y = useMemo(() => yearSummary(data, year), [data, year]);
  const [i, setI] = useState(0);
  const name = data.settings.display_name.split(' ')[0] || '';
  const pct = (v: number) => (y.expense ? Math.round((v / y.expense) * 100) : 0);

  const slides: Array<{ bg: string; body: ReactNode }> = [
    {
      bg: 'from-[#5B102A] via-[#800F35] to-[#C2577A]',
      body: <>
        <Kicker>{year} özetin</Kicker>
        <Big>{name ? `${name}, ` : ''}bu yıl paranla güzel bir hikâye yazdın ♡</Big>
        <p className="mt-6 text-lg text-white/85"><Num>{y.count}</Num> kayıt · <Num>{y.activeMonths}</Num> ay boyunca takip</p>
      </>,
    },
    {
      bg: 'from-[#2F6B4A] via-[#3FAE72] to-[#91A995]',
      body: <>
        <Kicker>Gelir ve gider</Kicker>
        <Row label="Gelirin" value={money(y.income)} />
        <Row label="Giderin" value={money(y.expense)} />
        <div className="my-5 h-px bg-white/30" />
        <Row label={y.net >= 0 ? 'Elinde kalan' : 'Gelirini aşan kısım'} value={money(Math.abs(y.net))} big />
        {y.income > 0 && y.net > 0 && <p className="mt-3 text-white/85">Gelirinin <b>%{Math.round((y.net / y.income) * 100)}</b>’i sende kaldı.</p>}
      </>,
    },
    {
      bg: 'from-[#800F35] via-[#D9408D] to-[#F0679A]',
      body: <>
        <Kicker>En çok yer açtığın kategori</Kicker>
        {y.cats[0] ? <>
          <Big>{y.cats[0].category?.name ?? 'Kategorisiz'}</Big>
          <p className="mt-2 text-lg text-white/85">{money(y.cats[0].amount)} · harcamalarının %{pct(y.cats[0].amount)}’i</p>
          <div className="mt-6 space-y-3">
            {y.cats.slice(1, 4).map((c, k) => (
              <div key={k}>
                <div className="mb-1 flex justify-between text-sm"><span>{c.category?.name ?? 'Kategorisiz'}</span><span>%{pct(c.amount)}</span></div>
                <div className="h-2 rounded-full bg-white/20"><div className="h-2 rounded-full bg-white/80" style={{ width: `${pct(c.amount)}%` }} /></div>
              </div>
            ))}
          </div>
        </> : <Big>Bu yıl henüz harcama girmedin</Big>}
      </>,
    },
    {
      bg: 'from-[#7E63E6] via-[#C25BD6] to-[#F0679A]',
      body: <>
        <Kicker>Ayların ritmi</Kicker>
        <div className="mt-2 flex h-36 items-end gap-1.5">
          {y.months.map((m) => {
            const max = Math.max(1, ...y.months.map((x) => x.expense));
            return (
              <div key={m.m} className="flex h-full flex-1 flex-col items-center gap-1">
                <div className="flex w-full flex-1 items-end">
                  <div className={cx('w-full rounded-t-md', m.key === y.calmest?.key ? 'bg-[#FFE7A3]' : 'bg-white/70')} style={{ height: `${Math.max(3, (m.expense / max) * 100)}%`, opacity: m.count ? 1 : 0.25 }} />
                </div>
                <span className="text-[10px] text-white/70">{MONTHS[m.m].slice(0, 1)}</span>
              </div>
            );
          })}
        </div>
        {y.calmest && <p className="mt-6 text-lg"><b>{MONTHS[y.calmest.m]}</b> en sakin ayındı: {money(y.calmest.expense)} harcama.</p>}
        {y.busiest && y.busiest.key !== y.calmest?.key && <p className="mt-2 text-white/85">En hareketli ayın {MONTHS[y.busiest.m]} oldu; kendine de güzel şeylere yer açtın.</p>}
      </>,
    },
    {
      bg: 'from-[#21A6B8] via-[#3D8FE0] to-[#7E63E6]',
      body: <>
        <Kicker>Sakin günler</Kicker>
        <Big><Num>{y.calm}</Num> harcamasız gün</Big>
        <p className="mt-3 text-lg text-white/85">Hiç harcama yapmadan geçen, sakin ve dengeli günler ♡</p>
        {y.topWeekday != null && <p className="mt-6 text-white/85">En çok harcama yaptığın gün genelde <b>{WEEKDAYS[y.topWeekday]}</b>.</p>}
        {y.biggest && <p className="mt-2 text-white/85">Yılın en büyük harcaması: <b>{y.biggest.title}</b> ({money(y.biggest.amount)}, {formatDate(y.biggest.date)}).</p>}
      </>,
    },
    {
      bg: 'from-[#B9774E] via-[#EDA82F] to-[#F07F45]',
      body: <>
        <Kicker>Geleceğine ayırdıkların</Kicker>
        <Big>{money(Math.max(0, y.saved))}</Big>
        <p className="mt-2 text-lg text-white/85">birikime yer açtın.</p>
        {y.goalsDone > 0 && <p className="mt-6 text-lg">✨ <b>{y.goalsDone}</b> birikim hedefini tamamladın!</p>}
        {y.favCard && <p className="mt-3 text-white/85">En sık kullandığın kart: <b>{y.favCard.name}</b> ({y.favCardCount} harcama).</p>}
      </>,
    },
    {
      bg: 'from-[#5B102A] via-[#800F35] to-[#E48FA8]',
      body: <>
        <Kicker>Son söz</Kicker>
        <Big>Harcamaların seni tanımlamaz. Önemli olan paranı nasıl yönettiğin.</Big>
        <p className="mt-6 text-lg text-white/85">Bu yıl her kaydınla kendine biraz daha yakından baktın. {year + 1}’de de yanındayız ♡</p>
        {y.notes[0] && <p className="mt-6 rounded-2xl bg-white/15 p-4 text-sm italic">“{y.notes[0]}”</p>}
      </>,
    },
  ];

  const last = slides.length - 1;
  const go = (n: number) => setI((x) => Math.max(0, Math.min(last, x + n)));
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' || e.key === ' ') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const s = slides[i];
  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#1c0f15]/85 p-0 backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-label={`${year} yılın özeti`}>
      <div className={cx('relative flex h-full w-full max-w-md flex-col overflow-hidden bg-gradient-to-br text-white shadow-lift transition-colors duration-500 sm:h-[min(760px,92vh)] sm:rounded-[2rem]', s.bg)}>
        <Heart className="absolute -right-8 -top-8 h-40 w-40 rotate-12 text-white/10" fill="currentColor" />
        <Sparkle className="absolute bottom-24 left-6 h-6 w-6 animate-drift text-white/40" fill="currentColor" />
        <Star className="absolute right-10 top-40 h-4 w-4 animate-drift text-white/40 [animation-delay:1.5s]" fill="currentColor" />
        <div className="relative z-10 flex gap-1 px-5 pt-5">
          {slides.map((_, k) => <div key={k} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25"><div className={cx('h-full rounded-full bg-white transition-all duration-300', k <= i ? 'w-full' : 'w-0')} /></div>)}
        </div>
        <div className="relative z-10 flex items-center justify-between px-5 pt-3">
          <span className="text-xs font-semibold uppercase tracking-widest text-white/70">My Little Finance · {year}</span>
          <button className="rounded-full p-2 text-white/80 hover:bg-white/15" onClick={onClose} aria-label="Kapat"><X className="h-5 w-5" /></button>
        </div>
        <div key={i} className="relative z-10 flex flex-1 animate-fade-up flex-col justify-center px-8 pb-6">{s.body}</div>
        <div className="relative z-10 flex items-center justify-between px-5 pb-6">
          <button className="rounded-full bg-white/15 p-3 hover:bg-white/25 disabled:opacity-30" disabled={i === 0} onClick={() => go(-1)} aria-label="Önceki"><ChevronLeft className="h-5 w-5" /></button>
          {i === last
            ? <button className="rounded-full bg-white px-6 py-3 font-semibold text-burgundy shadow-lift" onClick={onClose}>Teşekkürler ♡</button>
            : <span className="text-xs text-white/70">{i + 1} / {slides.length}</span>}
          <button className="rounded-full bg-white/15 p-3 hover:bg-white/25 disabled:opacity-30" disabled={i === last} onClick={() => go(1)} aria-label="Sonraki"><ChevronRight className="h-5 w-5" /></button>
        </div>
        {/* Ekranın sağına/soluna dokunarak geçiş */}
        <button className="absolute inset-y-24 left-0 z-0 w-1/3" onClick={() => go(-1)} aria-hidden tabIndex={-1} />
        <button className="absolute inset-y-24 right-0 z-0 w-1/3" onClick={() => go(1)} aria-hidden tabIndex={-1} />
      </div>
    </div>,
    document.body,
  );
}

function Kicker({ children }: { children: ReactNode }) {
  return <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-white/70">{children}</p>;
}
function Big({ children }: { children: ReactNode }) {
  return <h2 className="font-display text-3xl font-bold leading-tight sm:text-4xl">{children}</h2>;
}
function Num({ children }: { children: ReactNode }) {
  return <b className="font-display text-white">{children}</b>;
}
function Row({ label, value, big }: { label: string; value: string; big?: boolean }) {
  return (
    <div className="mt-3 flex items-baseline justify-between gap-3">
      <span className="text-white/80">{label}</span>
      <span className={cx('font-display font-bold tabular-nums', big ? 'text-3xl' : 'text-2xl')}>{value}</span>
    </div>
  );
}
