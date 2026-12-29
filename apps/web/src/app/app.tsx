import { QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import { BidRoom } from '../bid-room/bid-room';
import { ActivityPage } from '../activity/activity-page';
import { ImpactPage } from '../bid-room/impact-page';
import { PromisesPage } from '../bid-room/promises-page';
import { FactsPage } from '../company/facts-page';
import { ResultsPage } from '../results/results-page';
import { TodayPage } from '../today/today-page';
import { TryPage } from '../try-to-break/try-page';
import { UploadsPage } from '../uploads/uploads-page';
import { Layout } from './layout';
import { NotFoundPage } from './not-found-page';
import { queryClient } from './query-client';

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Navigate replace to="/bid" /> },
      {
        path: 'bid',
        element: <BidRoom />,
        children: [
          { index: true, element: <ImpactPage /> },
          { path: 'promises', element: <PromisesPage /> },
          { path: 'activity', element: <ActivityPage /> },
        ],
      },
      { path: 'today', element: <TodayPage /> },
      { path: 'documents', element: <UploadsPage /> },
      { path: 'facts', element: <FactsPage /> },
      { path: 'try-to-break', element: <TryPage /> },
      { path: 'results', element: <ResultsPage /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
