import { createBrowserRouter } from 'react-router';
import { HomePage } from '@/features/home/home-page';
import { NotFoundPage } from '@/features/system/not-found-page';
import { AppShell } from './app-shell';
import { RequireAuth } from './require-auth';

/** Routes grow per milestone: /opportunities (M1), /decks/:id (M3), /admin (M3+). */
export const router = createBrowserRouter([
  {
    element: <RequireAuth />,
    children: [
      {
        element: <AppShell />,
        children: [
          { index: true, element: <HomePage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
