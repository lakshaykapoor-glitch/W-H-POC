import { Navigate, createBrowserRouter } from 'react-router';
import { DataStudioPage } from '@/features/data-studio/data-studio-page';
import { HomePage } from '@/features/home/home-page';
import { OpportunitiesPage } from '@/features/opportunities/opportunities-page';
import { OpportunityLayout } from '@/features/opportunities/opportunity-layout';
import { SourcesPage } from '@/features/sources/sources-page';
import { NotFoundPage } from '@/features/system/not-found-page';
import { AppShell } from './app-shell';
import { RequireAuth } from './require-auth';

/** Every screen has a URL (UI_UX_GUIDELINES §3). Story, Deck and Delivery arrive in M3+. */
export const router = createBrowserRouter([
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'opportunities', element: <OpportunitiesPage /> },
          {
            path: 'opportunities/:projectId',
            element: <OpportunityLayout />,
            children: [
              { index: true, element: <Navigate to="sources" replace /> },
              { path: 'sources', element: <SourcesPage /> },
              { path: 'data', element: <DataStudioPage /> },
            ],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
