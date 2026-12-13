import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from './api';

export interface AuthUser { id: string; email: string; hasPassword?: boolean; google?: boolean }
type Status = 'loading' | 'anon' | 'user' | 'demo';
interface AuthCtx {
  status: Status; user: AuthUser | null; isDemo: boolean; scope: string;
  login: (email: string, password: string) => Promise<void>;
  signup: (email: string, password: string) => Promise<{ message: string; devLink?: string }>;
  forgot: (email: string) => Promise<{ message: string; devLink?: string }>;
  reset: (token: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  enterDemo: () => void;
}
const Ctx = createContext<AuthCtx | null>(null);
const DEMO_KEY = 'nutriora:demo';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const { user: u } = await api<{ user: AuthUser | null }>('/api/auth/me');
        if (!live) return;
        if (u) { setUser(u); setStatus('user'); return; }
      } catch { /* server unreachable: fall through to sign-in screen (it explains) */ }
      if (!live) return;
      let demo = false; try { demo = sessionStorage.getItem(DEMO_KEY) === '1'; } catch { /* ignore */ }
      setStatus(demo ? 'demo' : 'anon');
    })();
    return () => { live = false; };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { user: u } = await api<{ user: AuthUser }>('/api/auth/login', { method: 'POST', body: { email, password } });
    try { sessionStorage.removeItem(DEMO_KEY); } catch { /* ignore */ }
    setUser(u); setStatus('user');
  }, []);
  const signup = useCallback((email: string, password: string) => api('/api/auth/signup', { method: 'POST', body: { email, password } }), []);
  const forgot = useCallback((email: string) => api('/api/auth/forgot', { method: 'POST', body: { email } }), []);
  const reset = useCallback(async (token: string, password: string) => { await api('/api/auth/reset', { method: 'POST', body: { token, password } }); }, []);
  const logout = useCallback(async () => {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* cookie may already be gone */ }
    try { sessionStorage.removeItem(DEMO_KEY); } catch { /* ignore */ }
    setUser(null); setStatus('anon'); window.location.hash = '#/login';
  }, []);
  const enterDemo = useCallback(() => { try { sessionStorage.setItem(DEMO_KEY, '1'); } catch { /* ignore */ } setUser(null); setStatus('demo'); window.location.hash = '#/'; }, []);

  const value = useMemo<AuthCtx>(() => ({ status, user, isDemo: status === 'demo', scope: status === 'user' && user ? `u:${user.id}` : 'demo', login, signup, forgot, reset, logout, enterDemo }), [status, user, login, signup, forgot, reset, logout, enterDemo]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
export function useAuth(): AuthCtx { const c = useContext(Ctx); if (!c) throw new Error('AuthProvider missing'); return c; }
