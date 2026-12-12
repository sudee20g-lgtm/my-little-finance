import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { FinanceProvider } from './context/FinanceContext';
import { Layout } from './components/Layout';
import { Spinner } from './components/ui';
import AuthPage from './pages/Auth';
import Dashboard from './pages/Dashboard';
import { isArtifact } from './lib/runtime';

const Income = lazy(() => import('./pages/Income'));
const Expenses = lazy(() => import('./pages/Expenses'));
const Transactions = lazy(() => import('./pages/Transactions'));
const Budget = lazy(() => import('./pages/Budget'));
const Goals = lazy(() => import('./pages/Goals'));
const Subscriptions = lazy(() => import('./pages/Subscriptions'));
const CalendarPage = lazy(() => import('./pages/Calendar'));
const Reports = lazy(() => import('./pages/Reports'));
const SettingsPage = lazy(() => import('./pages/Settings'));
const CardsPage = lazy(() => import('./pages/Cards'));
const DebtsPage = lazy(() => import('./pages/Debts'));
const WishlistPage = lazy(() => import('./pages/Wishlist'));
const BadgesPage = lazy(() => import('./pages/Badges'));

export default function App() {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!user && isArtifact) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="font-display text-xl font-bold text-burgundy">My Little Finance ♡</p>
        <p className="max-w-sm text-sm text-muted">Bütçe günlüğünü açmak için Claude hesabınla giriş yapmış olman gerekiyor. Giriş yaptıktan sonra sayfayı yenile.</p>
      </div>
    );
  }
  if (!user) {
    return (
      <Routes>
        <Route path="*" element={<AuthPage />} />
      </Routes>
    );
  }
  return (
    <FinanceProvider
      fallback={({ error, retry }) => error ? (
        <div className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
          <p className="font-display text-lg font-semibold">Verilerine şu an ulaşamadık</p>
          <p className="max-w-md text-sm text-muted">{error}</p>
          <button className="btn-primary" onClick={retry}><RefreshCw className="h-4 w-4" />Tekrar dene</button>
        </div>
      ) : <Spinner label="Bütçe günlüğün hazırlanıyor…" />}>
      <Suspense fallback={<Spinner />}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="gelirler" element={<Income />} />
            <Route path="giderler" element={<Expenses />} />
            <Route path="islemler" element={<Transactions />} />
            <Route path="butcem" element={<Budget />} />
            <Route path="hedefler" element={<Goals />} />
            <Route path="abonelikler" element={<Subscriptions />} />
            <Route path="takvim" element={<CalendarPage />} />
            <Route path="raporlar" element={<Reports />} />
            <Route path="ayarlar" element={<SettingsPage />} />
            <Route path="kartlar" element={<CardsPage />} />
            <Route path="borclar" element={<DebtsPage />} />
            <Route path="dilekler" element={<WishlistPage />} />
            <Route path="rozetler" element={<BadgesPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Suspense>
    </FinanceProvider>
  );
}
