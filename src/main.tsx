import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter, MemoryRouter } from 'react-router-dom';
import { isArtifact, isPages } from './lib/runtime';
import App from './App';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/Toast';
import './index.css';

// Claude bağlantısında sayfa bir çerçevede çalışır; adres çubuğu yerine bellek içi yönlendirme kullanılır
// GitHub Pages alt yolda çalışır ve yenilemede 404 vermemesi için # tabanlı yönlendirme kullanır
const Router = isArtifact ? MemoryRouter : isPages ? HashRouter : BrowserRouter;

// Yeni sürüm yayınlandığında açık kalan eski sayfa, silinmiş dosyaları ister: bir kez yenile
window.addEventListener('vite:preloadError', (e) => {
  if (sessionStorage.getItem('mlf-reloaded') === '1') return;
  e.preventDefault();
  sessionStorage.setItem('mlf-reloaded', '1');
  location.reload();
});
window.addEventListener('load', () => setTimeout(() => sessionStorage.removeItem('mlf-reloaded'), 10000));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Router>
      <ToastProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ToastProvider>
    </Router>
  </StrictMode>,
);
