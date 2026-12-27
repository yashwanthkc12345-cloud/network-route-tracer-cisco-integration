import { Link } from 'react-router-dom';
import { EmptyState } from '../components/ui';

export default function NotFound() {
  return <EmptyState title="Page not found" text="This address does not match any page."><Link to="/" className="btn btn-primary">Back to Dashboard</Link></EmptyState>;
}
