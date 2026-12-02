import { ChevronRight } from 'lucide-react';
import { Link, Outlet, useParams } from 'react-router';
import { ApiError } from '@/shared/api/api-error';
import { ErrorPanel, Skeleton } from '@/shared/ui/feedback';
import { useProject, useSourceFiles } from './api';
import { type OpportunityContext } from './opportunity-context';
import { derivePipeline } from './pipeline';
import { PipelineBar } from './pipeline-bar';

/** Opportunity workspace: breadcrumb, title and pipeline bar around the current stage. */
export function OpportunityLayout() {
  const { projectId = '' } = useParams();
  const project = useProject(projectId);
  const files = useSourceFiles(projectId);

  if (project.isError) {
    const missing = project.error instanceof ApiError && project.error.status === 404;
    return (
      <div className="mx-auto max-w-[720px] px-6 py-12">
        <ErrorPanel
          error={project.error}
          title={missing ? "This opportunity doesn't exist or isn't shared with you" : undefined}
          action={
            <Link to="/opportunities" className="text-accent">
              Back to Opportunities
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-col gap-1 bg-surface px-6 pb-3 pt-4">
        <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-xs text-ink-2">
          <Link to="/opportunities" className="text-ink-2 no-underline hover:text-accent">
            Opportunities
          </Link>
          <ChevronRight size={12} aria-hidden="true" />
          <span aria-current="page">{project.data?.name ?? '…'}</span>
        </nav>
        {project.data ? (
          <div className="flex flex-wrap items-baseline gap-x-3">
            <h1 className="m-0 text-[22px] font-semibold tracking-tight">{project.data.name}</h1>
            {project.data.customerLabel ? (
              <span className="text-ink-2">{project.data.customerLabel}</span>
            ) : null}
          </div>
        ) : (
          <Skeleton className="h-7 w-72" />
        )}
      </div>
      <PipelineBar stages={derivePipeline(files.data ?? [])} />
      <div className="min-h-0 flex-1 overflow-auto">
        {project.data ? (
          <Outlet context={{ project: project.data } satisfies OpportunityContext} />
        ) : null}
      </div>
    </div>
  );
}
