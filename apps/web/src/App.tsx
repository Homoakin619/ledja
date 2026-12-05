import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { Layout } from './components/Layout';
import { PageLoader } from './components/ui';
import { useAuth } from './lib/auth';
import { ForgotPassword, Login, Register, ResetPassword } from './pages/auth/AuthPages';
import { Dashboard } from './pages/Dashboard';

// Heavier pages are split out of the initial bundle.
const Landing = lazy(() => import('./pages/Landing').then((m) => ({ default: m.Landing })));
const Transactions = lazy(() => import('./pages/Transactions').then((m) => ({ default: m.Transactions })));
const Insights = lazy(() => import('./pages/Insights').then((m) => ({ default: m.Insights })));
const Budgets = lazy(() => import('./pages/Budgets').then((m) => ({ default: m.Budgets })));
const Accounts = lazy(() => import('./pages/Accounts').then((m) => ({ default: m.Accounts })));
const Import = lazy(() => import('./pages/Import').then((m) => ({ default: m.Import })));
const Assistant = lazy(() => import('./pages/Assistant').then((m) => ({ default: m.Assistant })));
const Investments = lazy(() => import('./pages/Investments').then((m) => ({ default: m.Investments })));
const SettingsPage = lazy(() => import('./pages/Settings').then((m) => ({ default: m.Settings })));

// V1 Redesign Pages (DESIGN.md)
const V1Landing = lazy(() => import('./v1/pages/V1Landing').then((m) => ({ default: m.V1Landing })));
const V1Dashboard = lazy(() => import('./v1/pages/V1Dashboard').then((m) => ({ default: m.V1Dashboard })));
const V1Transactions = lazy(() => import('./v1/pages/V1Transactions').then((m) => ({ default: m.V1Transactions })));
const V1Insights = lazy(() => import('./v1/pages/V1Insights').then((m) => ({ default: m.V1Insights })));
const V1Investments = lazy(() => import('./v1/pages/V1Investments').then((m) => ({ default: m.V1Investments })));
const V1Import = lazy(() => import('./v1/pages/V1Import').then((m) => ({ default: m.V1Import })));
const V1Settings = lazy(() => import('./v1/pages/V1Settings').then((m) => ({ default: m.V1Settings })));
const V1RootHandler = lazy(() => import('./v1/V1Root').then((m) => ({ default: m.V1RootHandler })));

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  const location = useLocation();
  if (!ready) return <div className="flex h-dvh items-center justify-center"><PageLoader /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
}

function GuestOnly({ children }: { children: ReactNode }) {
  const { user, ready } = useAuth();
  if (!ready) return null;
  return user ? <Navigate to="/" replace /> : <>{children}</>;
}

function RootHandler() {
  const { user, ready } = useAuth();
  if (!ready) return <div className="flex h-dvh items-center justify-center"><PageLoader /></div>;
  if (!user) return <Suspense fallback={<PageLoader />}><Landing /></Suspense>;
  return (
    <RequireAuth>
      <Layout />
    </RequireAuth>
  );
}

export function App() {
  return (
    <Routes>
      <Route path="/welcome" element={<Suspense fallback={<PageLoader />}><Landing /></Suspense>} />
      <Route path="/login" element={<GuestOnly><Login /></GuestOnly>} />
      <Route path="/register" element={<GuestOnly><Register /></GuestOnly>} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      
      {/* Root route: Landing Page for guests, App Layout for authenticated users */}
      <Route path="/" element={<RootHandler />}>
        <Route index element={<Dashboard />} />
        <Route path="transactions" element={<Suspense fallback={<PageLoader />}><Transactions /></Suspense>} />
        <Route path="insights" element={<Suspense fallback={<PageLoader />}><Insights /></Suspense>} />
        <Route path="budgets" element={<Suspense fallback={<PageLoader />}><Budgets /></Suspense>} />
        <Route path="investments" element={<Suspense fallback={<PageLoader />}><Investments /></Suspense>} />
        <Route path="accounts" element={<Suspense fallback={<PageLoader />}><Accounts /></Suspense>} />
        <Route path="import" element={<Suspense fallback={<PageLoader />}><Import /></Suspense>} />
        <Route path="assistant" element={<Suspense fallback={<PageLoader />}><Assistant /></Suspense>} />
        <Route path="settings" element={<Suspense fallback={<PageLoader />}><SettingsPage /></Suspense>} />
      </Route>

      {/* V1 Redesign Routes (DESIGN.md) */}
      <Route path="/v1/welcome" element={<Suspense fallback={<PageLoader />}><V1Landing /></Suspense>} />
      <Route path="/v1" element={<Suspense fallback={<PageLoader />}><V1RootHandler /></Suspense>}>
        <Route index element={<Suspense fallback={<PageLoader />}><V1Dashboard /></Suspense>} />
        <Route path="transactions" element={<Suspense fallback={<PageLoader />}><V1Transactions /></Suspense>} />
        <Route path="insights" element={<Suspense fallback={<PageLoader />}><V1Insights /></Suspense>} />
        <Route path="investments" element={<Suspense fallback={<PageLoader />}><V1Investments /></Suspense>} />
        <Route path="import" element={<Suspense fallback={<PageLoader />}><V1Import /></Suspense>} />
        <Route path="settings" element={<Suspense fallback={<PageLoader />}><V1Settings /></Suspense>} />
      </Route>
      
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
