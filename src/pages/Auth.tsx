import { useState } from 'react';
import { Eye, EyeOff, Heart, Loader2, Sparkle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Field, Segmented } from '../components/ui';

type Mode = 'login' | 'signup' | 'reset';

export default function AuthPage() {
  const { signIn, signUp, resetPassword } = useAuth();
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setInfo('');
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Geçerli bir e-posta adresi gir.');
    if (mode !== 'reset' && password.length < 6) return setError('Şifre en az 6 karakter olmalı.');
    if (mode === 'signup' && !name.trim()) return setError('Sana nasıl hitap edelim?');
    setBusy(true);
    try {
      if (mode === 'login') await signIn(email, password);
      else if (mode === 'signup') {
        const { needsConfirmation } = await signUp(email, password, name.trim());
        if (needsConfirmation) { setInfo('Hesabın oluşturuldu! E-postana gelen bağlantıyla hesabını doğrulayıp giriş yapabilirsin ♡'); setMode('login'); }
      } else {
        await resetPassword(email);
        setInfo('Şifre sıfırlama bağlantısı e-postana gönderildi.');
      }
    } catch (err) {
      setError((err as Error).message);
    } finally { setBusy(false); }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden overflow-hidden bg-burgundy lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/5" />
        <div className="absolute -bottom-32 -left-16 h-[28rem] w-[28rem] rounded-full bg-white/5" />
        <div className="relative flex items-center gap-3 text-white">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15"><Heart className="h-5 w-5" fill="currentColor" /></span>
          <span className="font-display text-lg font-bold">My Little Finance</span>
        </div>
        <div className="relative max-w-md text-white">
          <Sparkle className="mb-6 h-6 w-6 text-soft" fill="currentColor" />
          <p className="font-display text-4xl font-bold leading-tight">Harcamaların seni tanımlamaz.</p>
          <p className="mt-4 text-lg text-white/80">Önemli olan paranı nasıl yönettiğindir. Gelirlerini, harcamalarını ve hayallerini tek bir zarif günlükte topla.</p>
        </div>
        <p className="relative text-sm text-white/60">♡ Kişisel bütçe günlüğün</p>
      </div>

      <div className="flex items-center justify-center bg-cream p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-burgundy text-white"><Heart className="h-5 w-5" fill="currentColor" /></span>
            <span className="font-display text-lg font-bold">My Little Finance</span>
          </div>
          <h1 className="text-3xl font-bold">{mode === 'login' ? 'Tekrar hoş geldin ♡' : mode === 'signup' ? 'Hesabını oluştur' : 'Şifreni sıfırla'}</h1>
          <p className="mt-2 text-sm text-muted">
            {mode === 'login' ? 'Bugün paranı nasıl yönetiyoruz?' : mode === 'signup' ? 'Finansal yolculuğuna birkaç saniyede başla.' : 'E-postana bir sıfırlama bağlantısı göndereceğiz.'}
          </p>

          {mode !== 'reset' && (
            <div className="mt-6">
              <Segmented value={mode} onChange={(m) => { setMode(m); setError(''); }}
                options={[{ value: 'login', label: 'Giriş yap' }, { value: 'signup', label: 'Kayıt ol' }]} />
            </div>
          )}

          <form onSubmit={submit} className="mt-6 space-y-4">
            {mode === 'signup' && (
              <Field label="Adın"><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" /></Field>
            )}
            <Field label="E-posta"><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></Field>
            {mode !== 'reset' && (
              <Field label="Şifre">
                <div className="relative">
                  <input className="input pr-10" type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
                  <button type="button" className="absolute right-3 top-1/2 -translate-y-1/2 text-muted" onClick={() => setShow((s) => !s)} aria-label="Şifreyi göster">
                    {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </Field>
            )}
            {error && <p className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{error}</p>}
            {info && <p className="rounded-xl bg-sage/15 px-3 py-2 text-sm text-[#4f6a54]">{info}</p>}
            <button className="btn-primary w-full py-3" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {mode === 'login' ? 'Giriş yap' : mode === 'signup' ? 'Hesap oluştur' : 'Bağlantı gönder'}
            </button>
          </form>
          <div className="mt-4 text-center text-sm">
            {mode === 'login' && <button className="text-burgundy hover:underline" onClick={() => setMode('reset')}>Şifreni mi unuttun?</button>}
            {mode === 'reset' && <button className="text-burgundy hover:underline" onClick={() => setMode('login')}>Girişe dön</button>}
          </div>
        </div>
      </div>
    </div>
  );
}
