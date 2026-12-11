import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, isDemoMode } from '../lib/backend';
import { isArtifact, isPages, useCapability, type UserCap } from '../lib/runtime';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
}

interface AuthCtx {
  user: AuthUser | null;
  loading: boolean;
  demo: boolean;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string, name: string): Promise<{ needsConfirmation: boolean }>;
  resetPassword(email: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
  signOut(): Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

const DEMO_USER: AuthUser = { id: 'demo', email: 'demo@mylittlefinance.app', name: 'Misafir' };
const LOCAL_USER: AuthUser = { id: 'local', email: '', name: 'Sude Çinay' };

function translate(msg: string) {
  if (/invalid login credentials/i.test(msg)) return 'E-posta veya şifre hatalı.';
  if (/email not confirmed/i.test(msg)) return 'E-posta adresini henüz doğrulamadın. Gelen kutunu kontrol et.';
  if (/already registered/i.test(msg)) return 'Bu e-posta ile zaten bir hesap var.';
  if (/password should be at least/i.test(msg)) return 'Şifre en az 6 karakter olmalı.';
  if (/rate limit/i.test(msg)) return 'Çok fazla deneme yapıldı. Biraz sonra tekrar dene.';
  if (/failed to fetch/i.test(msg)) return 'Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.';
  return msg;
}

function toUser(s: Session | null): AuthUser | null {
  if (!s) return null;
  const meta = s.user.user_metadata ?? {};
  return { id: s.user.id, email: s.user.email ?? '', name: (meta.name as string) || (s.user.email ?? '').split('@')[0] };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(isDemoMode ? DEMO_USER : isPages ? LOCAL_USER : null);
  const [loading, setLoading] = useState(!isDemoMode && !isPages);

  // Claude bağlantısında kimlik, kişinin Claude hesabıdır
  useEffect(() => {
    if (!isArtifact) return;
    (async () => {
      const cap = await useCapability<UserCap>('user');
      const id = cap ? await cap.id() : null;
      const me = cap ? await cap.me().catch(() => null) : null;
      setUser(id ? { id, email: '', name: me?.name || '' } : null);
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => { setUser(toUser(data.session)); setLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setUser(toUser(session)));
    return () => data.subscription.unsubscribe();
  }, []);

  const value: AuthCtx = {
    user, loading, demo: isDemoMode,
    async signIn(email, password) {
      if (!supabase) return;
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw new Error(translate(error.message));
    },
    async signUp(email, password, name) {
      if (!supabase) return { needsConfirmation: false };
      const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { name } } });
      if (error) throw new Error(translate(error.message));
      return { needsConfirmation: !data.session };
    },
    async resetPassword(email) {
      if (!supabase) return;
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + '/ayarlar' });
      if (error) throw new Error(translate(error.message));
    },
    async updatePassword(password) {
      if (!supabase) throw new Error('Demo modunda şifre değiştirilemez.');
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw new Error(translate(error.message));
    },
    async signOut() {
      if (supabase) await supabase.auth.signOut();
    },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth must be used inside AuthProvider');
  return c;
}
