import { Link } from 'react-router';
import { useProjects } from '@/features/opportunities/api';
import { relativeTime } from '@/shared/format/time';
import { useMe, useSystemHealth } from '@/shared/api/use-api';
import { EmptyState, Skeleton } from '@/shared/ui/feedback';

/** Most recently active opportunities. Per-item attention reasons arrive with notifications. */
function RecentOpportunities() {
  const projects = useProjects();
  if (projects.isLoading) return <Skeleton className="h-24" />;
  const recent = (projects.data?.items ?? []).slice(0, 5);
  if (recent.length === 0) {
    return (
      <EmptyState
        title="No opportunities yet"
        action={
          <Link to="/opportunities?new=1" className="font-semibold text-accent">
            New opportunity
          </Link>
        }
      >
        Create an opportunity and upload the customer's comparison workbook to begin.
      </EmptyState>
    );
  }
  return (
    <ul className="m-0 list-none rounded-[var(--radius-panel)] border border-rule bg-surface p-0">
      {recent.map((project) => (
        <li key={project.id} className="border-t border-rule first:border-t-0">
          <Link
            to={`/opportunities/${project.id}/${project.counts.files > 0 ? 'data' : 'sources'}`}
            className="flex items-baseline gap-3 px-4 py-3 text-ink no-underline hover:bg-canvas/60"
          >
            <span className="flex-1 font-semibold">{project.name}</span>
            <span className="text-xs text-ink-2">
              {project.counts.files > 0 ? 'Review data' : 'Add a workbook'} ·{' '}
              {relativeTime(project.updatedAt)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const greeting = (date: Date) =>
  date.getHours() < 12 ? 'Good morning' : date.getHours() < 18 ? 'Good afternoon' : 'Good evening';

/**
 * Screen 2 · Home (UI_UX_GUIDELINES §4.2): recent opportunities, the signed-in user and system
 * readiness. Attention reasons and recent decks arrive with their features (M2+).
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
            Recent opportunities
          </h2>
          <RecentOpportunities />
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
