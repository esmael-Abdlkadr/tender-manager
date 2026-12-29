import { QueryClientProvider } from '@tanstack/react-query';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import { ActivityPage } from '../activity/activity-page';
import { AnswerPage } from '../answer/answer-page';
import { BidRoom } from '../bid-room/bid-room';
import { OtherBidRoom } from '../bid-room/other-bid-room';
import { ImpactPage } from '../bid-room/impact-page';
import { PromisesPage } from '../bid-room/promises-page';
import { FactsPage } from '../company/facts-page';
import { ProofPage } from '../proof/proof-page';
import { ResultsPage } from '../results/results-page';
import { TendersPage } from '../tenders/tenders-page';
import { TodayPage } from '../today/today-page';
import { TryPage } from '../try-to-break/try-page';
import { UploadsPage } from '../uploads/uploads-page';
import { Layout } from './layout';
import { NotFoundPage } from './not-found-page';
import { queryClient } from './query-client';

const bidPages = [
  { index: true, element: <ImpactPage /> },
  { path: 'promises', element: <PromisesPage /> },
  { path: 'activity', element: <ActivityPage /> },
];

const router = createBrowserRouter([
  { path: '/answer/:questionId', element: <AnswerPage /> },
  { path: '/proof/:requestId', element: <ProofPage /> },
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Navigate replace to="/today" /> },
      { path: 'today', element: <TodayPage /> },
      { path: 'bid', element: <BidRoom />, children: bidPages },
      { path: 'bids/:bidId', element: <OtherBidRoom />, children: bidPages },
      { path: 'tenders', element: <TendersPage /> },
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
