import {
  type AccountInfo,
  InteractionRequiredAuthError,
  PublicClientApplication,
} from '@azure/msal-browser';
import { type AuthConfig } from '@wh/contracts';

export interface EntraSession {
  isSignedIn(): boolean;
  signIn(): Promise<void>;
  signOut(): Promise<void>;
  getAccessToken(): Promise<string | null>;
}

/**
 * Microsoft Entra ID sign-in with MSAL (authorization code + PKCE, redirect flow).
 * Tokens are kept in sessionStorage so they don't survive the browser session.
 */
export async function createEntraSession(config: AuthConfig): Promise<EntraSession> {
  if (!config.clientId || !config.authority || !config.apiScope) {
    throw new Error('Incomplete Entra configuration');
  }
  const scopes = [config.apiScope];
  const pca = new PublicClientApplication({
    auth: {
      clientId: config.clientId,
      authority: config.authority,
      redirectUri: window.location.origin,
    },
    cache: { cacheLocation: 'sessionStorage' },
  });
  await pca.initialize();
  const result = await pca.handleRedirectPromise();
  let account: AccountInfo | null = result?.account ?? pca.getAllAccounts()[0] ?? null;
  if (account) pca.setActiveAccount(account);

  return {
    isSignedIn: () => account !== null,
    signIn: () => pca.loginRedirect({ scopes }),
    signOut: async () => {
      await pca.logoutRedirect({ account: account ?? undefined });
      account = null;
    },
    getAccessToken: async () => {
      if (!account) return null;
      try {
        const token = await pca.acquireTokenSilent({ scopes, account });
        return token.accessToken;
      } catch (error) {
        if (error instanceof InteractionRequiredAuthError) {
          await pca.acquireTokenRedirect({ scopes, account });
        }
        return null;
      }
    },
  };
}
