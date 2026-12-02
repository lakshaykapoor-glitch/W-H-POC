import { type AuthConfig, authConfigSchema } from '@wh/contracts';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { type EntraSession } from './entra-session';

type AuthStatus = 'loading' | 'signed-out' | 'signed-in' | 'error';

interface AuthContextValue {
  status: AuthStatus;
  mode: AuthConfig['mode'] | null;
  error: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  getAccessToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api/v1';

/**
 * Loads the auth mode from the API (`GET /auth/config`), then either signs in with
 * Microsoft Entra ID (MSAL, redirect flow) or, in local development, uses the dev token.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [mode, setMode] = useState<AuthConfig['mode'] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [entra, setEntra] = useState<EntraSession | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await fetch(`${API_BASE}/auth/config`);
        const config = authConfigSchema.parse(await response.json());
        if (cancelled) return;
        setMode(config.mode);
        if (config.mode === 'dev') {
          setStatus('signed-in');
          return;
        }
        // MSAL is only downloaded when Entra sign-in is actually used.
        const { createEntraSession } = await import('./entra-session');
        const session = await createEntraSession(config);
        if (cancelled) return;
        setEntra(session);
        setStatus(session.isSignedIn() ? 'signed-in' : 'signed-out');
      } catch {
        if (!cancelled) {
          setError("Can't reach the sign-in service. Try again in a moment.");
          setStatus('error');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const getAccessToken = useCallback(async () => {
    if (mode === 'dev') return 'dev';
    return entra ? entra.getAccessToken() : null;
  }, [mode, entra]);

  const signIn = useCallback(async () => {
    await entra?.signIn();
  }, [entra]);

  const signOut = useCallback(async () => {
    await entra?.signOut();
  }, [entra]);

  const value = useMemo(
    () => ({ status, mode, error, signIn, signOut, getAccessToken }),
    [status, mode, error, signIn, signOut, getAccessToken],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
