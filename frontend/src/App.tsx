import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { MarketingFooter } from './components/MarketingFooter';
import { MarketingHeader } from './components/MarketingHeader';
import { useAuth } from './lib/auth';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { AccountSettings, PlanSettings, SettingsLayout } from './pages/SettingsPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { WorkspacePage } from './pages/WorkspacePage';
import { AppProviders } from './providers';

function RequireAuth({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const loc = useLocation();
  return session ? <>{children}</> : <Navigate to="/login" state={{ from: loc.pathname }} replace />;
}

/** The signed-in layout (sidebar) behind a login check. */
function ProtectedShell() {
  return (
    <RequireAuth>
      <AppShell />
    </RequireAuth>
  );
}

/** Pages that work both signed in (inside the app shell) and signed out (with the marketing header). */
function PublicOrApp() {
  const { session } = useAuth();
  if (session) return <AppShell />;
  return (
    <div className="min-h-svh bg-paper text-fg-heading">
      <MarketingHeader />
      <Outlet />
      <MarketingFooter />
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AppProviders>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/signup" element={<AuthPage mode="signup" />} />
          <Route element={<PublicOrApp />}>
            <Route path="/templates" element={<TemplatesPage />} />
          </Route>
          <Route element={<ProtectedShell />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/projects" element={<ProjectsPage />} />
            <Route path="/settings" element={<SettingsLayout />}>
              <Route index element={<AccountSettings />} />
              <Route path="plan" element={<PlanSettings />} />
            </Route>
          </Route>
          <Route path="/projects/:projectId" element={<RequireAuth><WorkspacePage /></RequireAuth>} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AppProviders>
    </BrowserRouter>
  );
}
