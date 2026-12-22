import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, clearToken, getToken, setToken } from './api';

export interface UserSession {
  id: string;
  email: string;
  fullName: string;
  accountType: string;
  roles: string[];
  redirectTo: string;
  employeeCode: string | null;
  designation: string | null;
  department: string | null;
}

interface AuthContextValue {
  user: UserSession | null;
  loading: boolean;
  isExecutive: boolean;
  isAdminOrHr: boolean;
  login: (email: string, password: string) => Promise<UserSession>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSession | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshUser = async () => {
    if (!getToken()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await api<UserSession>('/auth/me');
      setUser(me);
    } catch {
      clearToken();
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api<{ accessToken: string; redirectTo: string; user: any }>(
      '/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      },
    );
    setToken(res.accessToken);
    const session: UserSession = {
      ...res.user,
      redirectTo: res.redirectTo,
    };
    setUser(session);
    return session;
  };

  const logout = () => {
    clearToken();
    setUser(null);
  };

  const isExecutive = Boolean(
    user?.roles.some((r) => ['CEO', 'CTO', 'COO'].includes(r)),
  );
  const isAdminOrHr = Boolean(
    user?.roles.some((r) => ['CEO', 'CTO', 'COO', 'HR'].includes(r)),
  );

  return (
    <AuthContext.Provider
      value={{ user, loading, isExecutive, isAdminOrHr, login, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
