import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <>
      <h1>This page does not exist</h1>
      <p>
        <Link to="/">Go to the start page</Link>
      </p>
    </>
  );
}
