import { useMe, useSystemHealth } from '@/shared/api/use-api';

const greeting = (date: Date) =>
  date.getHours() < 12 ? 'Good morning' : date.getHours() < 18 ? 'Good afternoon' : 'Good evening';

/**
 * Screen 2 · Home (UI_UX_GUIDELINES §4.2). In M0 it shows the signed-in user and system
 * readiness; the attention list and recent decks arrive with their features (M1+).
 */
export function HomePage() {
  const me = useMe();
  const health = useSystemHealth();
  const now = new Date();

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-8 px-6 pb-12 pt-10">
      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-ink-2">
          {now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
        </span>
        <h1 className="m-0 text-[40px] font-semibold leading-tight tracking-tight">
          {greeting(now)}
          {me.data ? `, ${me.data.displayName.split(' ')[0]}` : ''}
        </h1>
      </div>

      <div className="flex flex-wrap items-start gap-6">
        <section
          aria-labelledby="attention"
          className="flex min-w-0 flex-[2_1_560px] flex-col gap-2.5"
        >
          <h2
            id="attention"
            className="m-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2"
          >
            Needs your attention
          </h2>
          <div className="flex flex-col items-center gap-3 rounded-[var(--radius-panel)] border border-rule bg-surface px-6 py-10 text-center">
            <span className="text-[15px] font-semibold">No opportunities yet</span>
            <span className="max-w-[44ch] text-ink-2">
              Uploading workbooks and creating opportunities arrive in milestone M1. This screen
              will then list what needs you.
            </span>
          </div>
        </section>

        <aside aria-labelledby="system" className="flex min-w-0 flex-[1_1_300px] flex-col gap-2.5">
          <h2
            id="system"
            className="m-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-2"
          >
            System
          </h2>
          <dl className="m-0 grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 rounded-[var(--radius-panel)] border border-rule bg-surface px-4 py-3.5">
            <dt className="text-ink-2">Status</dt>
            <dd className="m-0">
              {health.data?.status === 'ok' ? (
                <span className="font-semibold text-trace">Ready</span>
              ) : health.isLoading ? (
                'Checking…'
              ) : (
                <span className="font-semibold text-attention">Degraded</span>
              )}
            </dd>
            {health.data?.checks
              ? Object.entries(health.data.checks).map(([name, state]) => (
                  <div key={name} className="contents">
                    <dt className="text-ink-2">{name}</dt>
                    <dd
                      className={`m-0 font-data ${state === 'ok' ? 'text-trace' : 'text-critical'}`}
                    >
                      {state}
                    </dd>
                  </div>
                ))
              : null}
            <dt className="text-ink-2">Signed in as</dt>
            <dd className="m-0">
              {me.data ? `${me.data.email}` : me.isError ? 'Profile unavailable' : '…'}
            </dd>
            <dt className="text-ink-2">Roles</dt>
            <dd className="m-0">{me.data?.platformRoles.join(', ') || '—'}</dd>
          </dl>
        </aside>
      </div>
    </div>
  );
}
