import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import * as api from '../lib/api';
import { AuthContext, type AuthContextValue } from './context';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<api.User | null | undefined>(undefined);

  useEffect(() => api.onSessionChange(setUser), []);

  useEffect(() => {
    let active = true;
    api
      .refreshSession()
      .catch(() => null)
      .then((current) => {
        if (active) {
          setUser(current);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback<AuthContextValue['login']>(async (input) => {
    await api.login(input);
  }, []);

  const register = useCallback<AuthContextValue['register']>(async (input) => {
    await api.register(input);
  }, []);

  const logout = useCallback(async () => {
    await api.logout();
    queryClient.removeQueries({ queryKey: ['me'] });
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status: user === undefined ? 'loading' : user ? 'authenticated' : 'anonymous',
      user: user ?? null,
      login,
      register,
      logout,
    }),
    [user, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
