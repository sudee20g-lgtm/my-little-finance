import { useMemo } from 'react';
import { Sparkles } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { useMoney } from './hooks';

const COLORS = ['#800F35', '#E48FA8', '#F4DCE5', '#E9B68D', '#91A995', '#C2577A'];

export function Celebration() {
  const { celebration, dismissCelebration } = useFinance();
  const money = useMoney();
  const pieces = useMemo(
    () => Array.from({ length: 60 }, (_, i) => ({
      left: Math.random() * 100, delay: Math.random() * 1.2, dur: 2.6 + Math.random() * 2, color: COLORS[i % COLORS.length],
      round: i % 3 === 0,
    })),
    // her kutlamada yeni konfeti
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [celebration?.id],
  );
  if (!celebration) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-[#2a1720]/45 backdrop-blur-sm" onClick={dismissCelebration} />
      {pieces.map((p, i) => (
        <span key={i} className="confetti" style={{
          left: `${p.left}%`, background: p.color, animationDelay: `${p.delay}s`, ['--dur' as string]: `${p.dur}s`,
          borderRadius: p.round ? '50%' : '2px',
        }} />
      ))}
      <div className="relative w-full max-w-md animate-pop rounded-3xl border border-line bg-surface p-8 text-center shadow-lift">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-blush text-burgundy">
          <Sparkles className="h-8 w-8" />
        </div>
        <p className="font-display text-3xl font-extrabold tracking-tight text-burgundy">BAŞARDIN! ✨</p>
        <p className="mt-3 text-ink">Kendin için koyduğun bir hedefi gerçekleştirdin.</p>
        <p className="mt-4 rounded-2xl bg-cream px-4 py-3 text-sm">
          <span className="font-semibold">{celebration.name}</span><br />
          <span className="text-muted">{money(celebration.target_amount)} hedefine ulaştın ♡</span>
        </p>
        <button className="btn-primary mt-6 w-full" onClick={dismissCelebration}>Teşekkürler ♡</button>
      </div>
    </div>
  );
}
