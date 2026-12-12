import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell, CalendarDays, Moon, Sun, ChartPie, Heart, LayoutDashboard, LogOut, Menu, PiggyBank, Plus, Receipt, Repeat, Settings, Target,
  Wallet, X, Info, Sparkle, Star, CreditCard, Gift, HandCoins, Trophy,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useFinance } from '../context/FinanceContext';
import { useNotifications } from './notifications';
import { TransactionFormModal } from './TransactionForm';
import { Celebration } from './Celebration';
import { cx } from './ui';
import type { TxType } from '../lib/types';
import { isArtifact, isPages } from '../lib/runtime';
import { MOTIVATION } from '../lib/defaults';

const NAV = [
  { to: '/', label: 'Genel Bakış', icon: LayoutDashboard },
  { to: '/gelirler', label: 'Gelirler', icon: Wallet },
  { to: '/giderler', label: 'Giderler', icon: Receipt },
  { to: '/butcem', label: 'Bütçem', icon: PiggyBank },
  { to: '/kartlar', label: 'Kartlarım', icon: CreditCard },
  { to: '/abonelikler', label: 'Abonelikler', icon: Repeat },
  { to: '/hedefler', label: 'Birikim Hedeflerim', icon: Target },
  { to: '/dilekler', label: 'Dilek Listem', icon: Gift },
  { to: '/borclar', label: 'Borç & Alacak', icon: HandCoins },
  { to: '/takvim', label: 'Takvim', icon: CalendarDays },
  { to: '/raporlar', label: 'Raporlar', icon: ChartPie },
  { to: '/rozetler', label: 'Rozetlerim', icon: Trophy },
  { to: '/ayarlar', label: 'Ayarlar', icon: Settings },
];

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-burgundy text-white shadow-sm">
        <Heart className="h-4 w-4" fill="currentColor" />
      </span>
      <div className="leading-tight">
        <p className="font-display text-[15px] font-bold text-ink">My Little Finance</p>
        <p className="text-[11px] text-muted">kişisel bütçe günlüğün</p>
      </div>
    </div>
  );
}

function Avatar({ name, url, size = 'h-9 w-9' }: { name: string; url: string | null; size?: string }) {
  if (url) return <img src={url} alt="" className={cx(size, 'rounded-full object-cover ring-2 ring-blush')} />;
  return (
    <span className={cx(size, 'flex items-center justify-center rounded-full bg-soft font-display text-sm font-bold text-burgundy')}>
      {(name || '?').trim().charAt(0).toLocaleUpperCase('tr')}
    </span>
  );
}

/** Menü zemini: bordo-pembe geçiş, ince desen ve süzülen kalp/yıldızlar. */
function SidebarDecor() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-b from-blush/80 via-surface to-soft/50" />
      <div className="sidebar-pattern absolute inset-0" />
      <div className="absolute -left-16 top-24 h-48 w-48 rounded-full bg-burgundy/[.06] blur-3xl" />
      <div className="absolute -right-20 bottom-40 h-56 w-56 rounded-full bg-[#E48FA8]/20 blur-3xl" />
      <Heart className="absolute right-5 top-[46%] h-4 w-4 animate-drift text-burgundy/20" fill="currentColor" />
      <Sparkle className="absolute left-6 top-[58%] h-3 w-3 animate-drift text-[#E0A23A]/50 [animation-delay:1.2s]" fill="currentColor" />
      <Star className="absolute right-10 top-[66%] h-2.5 w-2.5 animate-drift text-burgundy/25 [animation-delay:2.4s]" fill="currentColor" />
      <Heart className="absolute left-10 top-[74%] h-2.5 w-2.5 animate-drift text-[#E48FA8]/60 [animation-delay:3s]" fill="currentColor" />
      <Sparkle className="absolute right-7 top-[82%] h-3.5 w-3.5 animate-drift text-burgundy/20 [animation-delay:.6s]" fill="currentColor" />
    </div>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?(): void }) {
  const { data } = useFinance();
  const { user, signOut, demo } = useAuth();
  const navigate = useNavigate();
  const quote = MOTIVATION[(new Date().getDate() + 3) % MOTIVATION.length];
  return (
    <div className="relative flex h-full flex-col">
      <SidebarDecor />
      <div className="relative px-5 pb-6 pt-6"><Logo /></div>
      <nav className="relative flex-1 space-y-0.5 overflow-y-auto px-3">
        {NAV.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} onClick={onNavigate}
            className={({ isActive }) => cx('group flex items-center gap-3 rounded-2xl px-2.5 py-2 text-sm font-medium transition hover:translate-x-0.5',
              isActive ? 'bg-gradient-to-r from-blush to-transparent font-semibold text-burgundy' : 'text-ink/75 hover:bg-cream hover:text-ink')}>
            {({ isActive }) => (<>
              <span className={cx('flex h-8 w-8 items-center justify-center rounded-xl transition',
                isActive ? 'bg-burgundy text-white shadow-sm [[data-theme=dark]_&]:text-canvas' : 'bg-blush/70 text-burgundy/70 group-hover:scale-105 group-hover:text-burgundy')}>
                <Icon className="h-[17px] w-[17px]" strokeWidth={2} />
              </span>
              {label}
              {isActive && <Heart className="ml-auto h-3.5 w-3.5 animate-heartbeat" fill="currentColor" />}
            </>)}
          </NavLink>
        ))}
      </nav>
      <div className="relative mx-3 mb-1 hidden overflow-hidden rounded-2xl border border-burgundy/10 bg-gradient-to-br from-blush via-surface/60 to-soft/60 p-3.5 [@media(min-height:880px)]:block">
        <Heart className="absolute -right-2 -top-2 h-12 w-12 rotate-12 text-burgundy/[.07]" fill="currentColor" />
        <p className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-burgundy/70"><Sparkle className="h-3 w-3" fill="currentColor" />Günün notu</p>
        <p className="mt-1 font-display text-[13px] font-medium leading-snug text-ink/80">{quote}</p>
      </div>
      <div className="relative m-3 rounded-2xl border border-line bg-cream/90 p-3 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <button onClick={() => { navigate('/ayarlar'); onNavigate?.(); }} className="shrink-0" aria-label="Profil">
            <Avatar name={data.settings.display_name || user?.name || ''} url={data.settings.avatar_url} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{data.settings.display_name || user?.name}</p>
            <p className="truncate text-[11px] text-muted">{demo ? 'Demo modu' : isArtifact || isPages ? 'Kişisel bütçe günlüğün' : user?.email}</p>
          </div>
          {!demo && !isArtifact && !isPages && (
            <button className="icon-btn h-8 w-8" onClick={() => signOut()} aria-label="Çıkış yap" title="Çıkış yap">
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ThemeToggle() {
  const { data, saveSettings } = useFinance();
  const dark = data?.settings.theme === 'dark';
  const label = dark ? 'Açık temaya geç' : 'Koyu temaya geç';
  return (
    <button className="icon-btn group relative overflow-hidden border border-line bg-surface" title={label} aria-label={label}
      onClick={() => saveSettings({ theme: dark ? 'light' : 'dark' }).catch(() => undefined)}>
      <Sun className={cx('absolute h-4 w-4 text-[#E0A23A] transition duration-300', dark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-50 opacity-0')} />
      <Moon className={cx('h-4 w-4 text-burgundy transition duration-300 group-hover:-rotate-12', dark ? 'rotate-90 scale-50 opacity-0' : 'rotate-0 scale-100 opacity-100')} />
    </button>
  );
}

function NotificationBell() {
  const items = useNotifications();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);
  return (
    <div className="relative" ref={ref}>
      <button className="icon-btn relative border border-line bg-surface" onClick={() => setOpen((o) => !o)} aria-label="Bildirimler">
        <Bell className="h-4 w-4" />
        {items.length > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-burgundy px-1 text-[10px] font-bold text-white">{items.length}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[min(88vw,340px)] animate-fade-up rounded-2xl border border-line bg-surface p-2 shadow-lift">
          <p className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-wide text-muted">Hatırlatmalar</p>
          {items.length === 0 ? (
            <p className="px-3 py-4 text-sm text-muted">Şimdilik her şey yolunda ♡</p>
          ) : items.map((n) => (
            <button key={n.id} onClick={() => { navigate(n.to); setOpen(false); }}
              className="flex w-full items-start gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-cream">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blush text-burgundy"><n.icon className="h-3.5 w-3.5" /></span>
              <span className="text-sm leading-snug">{n.text}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [quickAdd, setQuickAdd] = useState<TxType | null>(null);
  const { demo } = useAuth();
  const location = useLocation();
  const current = useMemo(() => NAV.find((n) => (n.to === '/' ? location.pathname === '/' : location.pathname.startsWith(n.to))), [location.pathname]);

  useEffect(() => { window.scrollTo({ top: 0 }); }, [location.pathname]);

  return (
    <div className="min-h-screen">
      {/* Masaüstü sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-line bg-surface lg:block">
        <SidebarContent />
      </aside>

      {/* Mobil menü */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[#2a1720]/40" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 animate-fade-up bg-surface shadow-lift">
            <button className="icon-btn absolute right-3 top-6" onClick={() => setMobileOpen(false)} aria-label="Menüyü kapat"><X className="h-5 w-5" /></button>
            <SidebarContent onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        {demo && (
          <div className="flex items-center justify-center gap-2 bg-[#5B102A] px-4 py-2 text-center text-xs text-white">
            <Info className="h-3.5 w-3.5 shrink-0" />
            <span>Demo modu: veriler yalnızca bu tarayıcıda saklanıyor.<span className="hidden sm:inline"> Kalıcı hesap için Supabase bağlantısını kur (README).</span></span>
          </div>
        )}
        <header className="sticky top-0 z-20 border-b border-line/70 bg-canvas/85 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button className="icon-btn lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Menüyü aç"><Menu className="h-5 w-5" /></button>
            <p className="font-display text-sm font-semibold text-muted lg:hidden">{current?.label ?? 'İşlemler'}</p>
            <div className="ml-auto flex items-center gap-2">
              <button className="btn-soft hidden px-3 py-2 sm:inline-flex" onClick={() => setQuickAdd('income')}><Plus className="h-4 w-4" />Gelir</button>
              <button className="btn-primary px-3 py-2" onClick={() => setQuickAdd('expense')}><Plus className="h-4 w-4" /><span className="hidden sm:inline">Harcama</span><span className="sm:hidden">Ekle</span></button>
              <ThemeToggle />
              <NotificationBell />
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <div key={location.pathname} className="animate-fade-up"><Outlet /></div>
        </main>
      </div>

      <TransactionFormModal open={!!quickAdd} type={quickAdd ?? 'expense'} onClose={() => setQuickAdd(null)} />
      <Celebration />
    </div>
  );
}

export { Avatar };
