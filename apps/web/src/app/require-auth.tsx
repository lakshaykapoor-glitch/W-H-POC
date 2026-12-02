import { Outlet } from 'react-router';
import { useAuth } from '@/features/auth/auth-context';
import { SignInPage } from '@/features/auth/sign-in-page';

/** Shows the sign-in screen until the user is authenticated. */
export function RequireAuth() {
  const { status } = useAuth();
  if (status === 'loading') {
    return <div className="flex h-full items-center justify-center text-ink-2">Loading…</div>;
  }
  if (status !== 'signed-in') return <SignInPage />;
  return <Outlet />;
}
