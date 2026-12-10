import { Navigate, useLocation } from 'react-router-dom';

/**
 * Redirect an old bookmark to its canonical route while keeping the query
 * string and hash intact.
 */
export function LegacyRedirect({ to }: { to: string }) {
  const location = useLocation();
  return <Navigate to={`${to}${location.search}${location.hash}`} replace />;
}
