import { Link } from 'react-router';
import { Page } from '../ui/page';

export function NotFoundPage() {
  return <Page intro={<Link to="/">Go to the bid room</Link>} title="This page does not exist" />;
}
