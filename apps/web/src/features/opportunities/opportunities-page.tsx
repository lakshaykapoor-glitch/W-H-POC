import { type Project } from '@wh/contracts';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { absoluteTime, relativeTime } from '@/shared/format/time';
import { Button } from '@/shared/ui/button';
import { EmptyState, ErrorPanel, Skeleton } from '@/shared/ui/feedback';
import { useProjects } from './api';
import { CreateOpportunityDialog } from './create-opportunity-dialog';

type Filter = 'all' | 'mine' | 'shared';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'mine', label: 'Mine' },
  { key: 'shared', label: 'Shared with me' },
];

const matches = (project: Project, filter: Filter) =>
  filter === 'all' || (filter === 'mine' ? project.myRole === 'owner' : project.myRole !== 'owner');

const ROLE_LABEL: Record<Project['myRole'], string> = {
  owner: 'Owner',
  editor: 'Can edit',
  viewer: 'Can view',
};

/** Screen 3 · Opportunities (UI_UX_GUIDELINES §4.3). */
export function OpportunitiesPage() {
  const projects = useProjects();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const filter = (params.get('filter') as Filter | null) ?? 'all';
  const [creating, setCreating] = useState(params.get('new') === '1');
  const items = projects.data?.items.filter((p) => matches(p, filter)) ?? [];

  const setFilter = (next: Filter) =>
    setParams(next === 'all' ? {} : { filter: next }, { replace: true });

  return (
    <div className="mx-auto flex max-w-[1200px] flex-col gap-5 px-6 pb-12 pt-8">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="m-0 flex-1 text-[28px] font-semibold tracking-tight">Opportunities</h1>
        <Button variant="primary" onClick={() => setCreating(true)}>
          <Plus size={16} aria-hidden="true" /> New opportunity
        </Button>
      </div>

      <div
        role="radiogroup"
        aria-label="Show"
        className="flex w-fit gap-1 rounded-[var(--radius-control)] border border-rule bg-surface p-0.5"
      >
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            role="radio"
            aria-checked={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`rounded-[5px] px-3 py-1 text-xs ${filter === f.key ? 'bg-ink font-semibold text-surface' : 'text-ink-2 hover:text-ink'}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {projects.isError ? (
        <ErrorPanel error={projects.error} title="Opportunities couldn't be loaded" />
      ) : projects.isLoading ? (
        <div className="flex flex-col gap-2 rounded-[var(--radius-panel)] border border-rule bg-surface p-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-8" />
          ))}
        </div>
      ) : projects.data?.items.length === 0 ? (
        <EmptyState
          title="No opportunities yet"
          action={
            <Button variant="primary" onClick={() => setCreating(true)}>
              New opportunity
            </Button>
          }
        >
          Create an opportunity for a customer, then upload their comparison workbook.
        </EmptyState>
      ) : items.length === 0 ? (
        <EmptyState
          title="No opportunities match"
          action={<Button onClick={() => setFilter('all')}>Clear filters</Button>}
        />
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-panel)] border border-rule bg-surface">
          <table className="w-full min-w-[720px] border-collapse text-left">
            <thead>
              <tr className="bg-canvas/60 text-[11px] uppercase tracking-[0.08em] text-ink-2">
                <th className="px-4 py-2.5 font-semibold">Opportunity</th>
                <th className="px-4 py-2.5 font-semibold">Workbooks</th>
                <th className="px-4 py-2.5 font-semibold">Your access</th>
                <th className="px-4 py-2.5 font-semibold">Last activity</th>
              </tr>
            </thead>
            <tbody>
              {items.map((project) => {
                const href = `/opportunities/${project.id}/${project.counts.files > 0 ? 'data' : 'sources'}`;
                return (
                  <tr
                    key={project.id}
                    onClick={() => void navigate(href)}
                    className="h-12 cursor-pointer border-t border-rule hover:bg-canvas/60"
                  >
                    <td className="px-4 py-2">
                      <Link
                        to={href}
                        className="font-semibold text-ink no-underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {project.name}
                      </Link>
                      {project.customerLabel ? (
                        <div className="text-xs text-ink-2">{project.customerLabel}</div>
                      ) : null}
                    </td>
                    <td className="px-4 py-2">
                      {project.counts.files > 0 ? (
                        <span className="font-data">{project.counts.files}</span>
                      ) : (
                        <span className="text-ink-3">None yet</span>
                      )}
                    </td>
                    <td className="px-4 py-2 text-ink-2">{ROLE_LABEL[project.myRole]}</td>
                    <td className="px-4 py-2 text-ink-2" title={absoluteTime(project.updatedAt)}>
                      {relativeTime(project.updatedAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <CreateOpportunityDialog
        open={creating}
        onClose={() => {
          setCreating(false);
          if (params.has('new')) setParams({}, { replace: true });
        }}
      />
    </div>
  );
}
