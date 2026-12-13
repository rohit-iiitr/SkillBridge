import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from './context';

export interface RedirectState {
  from?: string;
}

function SessionLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center" role="status">
      <span className="text-sm text-slate-500">Loading your session…</span>
    </div>
  );
}

export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <SessionLoading />;
  }
  if (status === 'anonymous') {
    const state: RedirectState = { from: location.pathname };
    return <Navigate to="/login" replace state={state} />;
  }
  return <Outlet />;
}

export function GuestRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <SessionLoading />;
  }
  if (status === 'authenticated') {
    const from = (location.state as RedirectState | null)?.from;
    return <Navigate to={from && from !== '/login' ? from : '/profile'} replace />;
  }
  return <Outlet />;
}
