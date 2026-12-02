import { NavLink, Outlet } from 'react-router';
import { useAuth } from '@/features/auth/auth-context';
import { useMe } from '@/shared/api/use-api';
import { ProductMark } from '@/shared/ui/product-mark';

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((part) => part[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

/** Global header (UI_UX_GUIDELINES §3): product mark · Home · Opportunities · profile. */
export function AppShell() {
  const { mode } = useAuth();
  const me = useMe();

  return (
    <div className="flex h-full flex-col">
      {mode === 'dev' ? (
        <div className="bg-attention-wash px-6 py-1.5 text-xs text-attention" role="status">
          Local development mode: signed in as the developer user. Never use this mode with real
          data.
        </div>
      ) : null}
      <header className="flex flex-wrap items-center gap-4 border-b border-rule bg-surface px-6 py-2.5">
        <div className="flex items-center gap-2.5">
          <ProductMark />
          <span className="text-sm font-semibold">Sales Insight Studio</span>
        </div>
        <nav aria-label="Main" className="ml-4 flex gap-1">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `rounded-md px-2.5 py-1.5 no-underline ${isActive ? 'bg-canvas font-semibold text-ink' : 'text-ink-2'}`
            }
          >
            Home
          </NavLink>
          <NavLink
            to="/opportunities"
            className={({ isActive }) =>
              `rounded-md px-2.5 py-1.5 no-underline ${isActive ? 'bg-canvas font-semibold text-ink' : 'text-ink-2'}`
            }
          >
            Opportunities
          </NavLink>
        </nav>
        <div className="ml-auto flex items-center gap-3">
          {me.data ? <span className="text-xs text-ink-2">{me.data.displayName}</span> : null}
          <span
            className="flex size-8 items-center justify-center rounded-full bg-accent-wash text-xs font-semibold text-accent"
            aria-label={me.data ? `Signed in as ${me.data.displayName}` : 'Loading profile'}
          >
            {me.data ? initials(me.data.displayName) : ''}
          </span>
        </div>
      </header>
      <main className="min-h-0 flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
