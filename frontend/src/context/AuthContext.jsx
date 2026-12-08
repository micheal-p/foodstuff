import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setUnauthorizedHandler, tokenStore } from '../lib/api';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);

  const logoutLocal = useCallback(() => { tokenStore.set(null); setUser(null); }, []);

  useEffect(() => {
    setUnauthorizedHandler(logoutLocal);
    if (!tokenStore.get()) { setReady(true); return; }
    api('/auth/me').then((d) => setUser(d.user)).catch(() => logoutLocal()).finally(() => setReady(true));
  }, [logoutLocal]);

  const value = useMemo(() => ({
    user, ready,
    // Office staff (admin, products, support, dispatch). Riders use the rider app instead.
    isStaff: !!user?.permissions?.includes('dashboard'),
    isRider: user?.role === 'rider',
    can: (perm) => !!user?.permissions?.includes(perm),
    signIn: (token, u) => { tokenStore.set(token); setUser(u); },
    setUser,
    refresh: () => api('/auth/me').then((d) => { setUser(d.user); return d.user; }),
    logout: async () => { try { await api('/auth/logout', { method: 'POST' }); } catch { /* already gone */ } logoutLocal(); },
  }), [user, ready, logoutLocal]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export const useAuth = () => useContext(AuthCtx);
