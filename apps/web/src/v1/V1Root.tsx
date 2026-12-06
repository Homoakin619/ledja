import { Suspense, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../lib/auth';
import { PageLoader } from '../components/ui';
import { V1Landing } from './pages/V1Landing';
import { V1AppShell } from './layout/V1AppShell';

export function V1RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  const location = useLocation();

  if (!ready) {
    return (
      <div className="flex h-dvh items-center justify-center bg-[#F5F7FA]">
        <PageLoader />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  return <>{children}</>;
}

export function V1RootHandler() {
  const { user, ready } = useAuth();
  const location = useLocation();

  if (!ready) {
    return (
      <div className="flex h-dvh items-center justify-center bg-[#F5F7FA]">
        <PageLoader />
      </div>
    );
  }

  if (!user) {
    // If guest is accessing base /v1, show the redesigned landing page
    if (location.pathname === '/v1' || location.pathname === '/v1/') {
      return (
        <Suspense fallback={<div className="flex h-dvh items-center justify-center bg-[#F5F7FA]"><PageLoader /></div>}>
          <V1Landing />
        </Suspense>
      );
    }
    // If guest is accessing a deep route like /v1/transactions, redirect to login
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }

  return (
    <V1RequireAuth>
      <V1AppShell />
    </V1RequireAuth>
  );
}
