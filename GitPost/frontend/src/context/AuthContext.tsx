import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { api, AUTH_TOKEN_KEY, type AuthUser } from '../lib/api';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  tempUsersCount: number;
  tempUsersLimit: number;
  login: (username: string, password: string) => Promise<void>;
  signup: (params: {
    google_email?: string;
    google_name?: string;
    username: string;
    password: string;
  }) => Promise<void>;
  logout: () => void;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    try {
      return localStorage.getItem(AUTH_TOKEN_KEY);
    } catch {
      return null;
    }
  });
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [tempUsersCount, setTempUsersCount] = useState(0);
  const [tempUsersLimit, setTempUsersLimit] = useState(7);

  const clearSession = useCallback(() => {
    try {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    } catch {
      // ignore storage errors
    }
    setToken(null);
    setUser(null);
  }, []);

  const refreshMe = useCallback(async () => {
    const savedToken = (() => {
      try {
        return localStorage.getItem(AUTH_TOKEN_KEY);
      } catch {
        return null;
      }
    })();

    if (!savedToken) {
      setUser(null);
      setToken(null);
      setLoading(false);
      return;
    }

    try {
      const res = await api.authMe();
      setUser(res.user);
      setToken(savedToken);
      setTempUsersCount(res.temp_users_count);
      setTempUsersLimit(res.temp_users_limit);
    } catch {
      clearSession();
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const login = useCallback(async (username: string, password: string) => {
    const res = await api.login(username, password);
    try {
      localStorage.setItem(AUTH_TOKEN_KEY, res.token);
    } catch {
      // ignore storage errors
    }
    setToken(res.token);
    setUser(res.user);
    setTempUsersCount(res.temp_users_count);
    setTempUsersLimit(res.temp_users_limit);
  }, []);

  const signup = useCallback(
    async (params: {
      google_email?: string;
      google_name?: string;
      username: string;
      password: string;
    }) => {
      const res = await api.signup(params);
      try {
        localStorage.setItem(AUTH_TOKEN_KEY, res.token);
      } catch {
        // ignore storage errors
      }
      setToken(res.token);
      setUser(res.user);
      setTempUsersCount(res.temp_users_count);
      setTempUsersLimit(res.temp_users_limit);
    },
    []
  );

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        tempUsersCount,
        tempUsersLimit,
        login,
        signup,
        logout,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
