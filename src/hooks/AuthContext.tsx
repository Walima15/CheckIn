import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

const TOKEN_KEY = "checkin.account";

export type Account = {
  name: string;
  email: string;
  createdAt: number;
};

type AuthContextValue = {
  account: Account | null;
  ready: boolean;
  signup: (input: { name: string; email: string; password: string }) => Promise<void>;
  login: (input: { email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function authRequest(path: string, body?: unknown, token?: string) {
  const response = await fetch(path, {
    method: body ? "POST" : "GET",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (!token) {
      setReady(true);
      return;
    }
    authRequest("/api/auth/me", undefined, token)
      .then((data) => setAccount(data.account))
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setReady(true));
  }, []);

  const signup = useCallback(async (input: { name: string; email: string; password: string }) => {
    const data = await authRequest("/api/auth/signup", input);
    localStorage.setItem(TOKEN_KEY, data.token);
    setAccount(data.account);
  }, []);

  const login = useCallback(async (input: { email: string; password: string }) => {
    const data = await authRequest("/api/auth/login", input);
    localStorage.setItem(TOKEN_KEY, data.token);
    setAccount(data.account);
  }, []);

  const logout = useCallback(async () => {
    const token = localStorage.getItem(TOKEN_KEY);
    localStorage.removeItem(TOKEN_KEY);
    setAccount(null);
    if (token) await authRequest("/api/auth/logout", {}, token).catch(() => undefined);
  }, []);

  const value = useMemo(() => ({ account, ready, signup, login, logout }), [account, ready, signup, login, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
