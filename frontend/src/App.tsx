import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { AppLayout } from './components/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { EmployeeDashboardPage } from './pages/EmployeeDashboardPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ProjectDetailPage } from './pages/ProjectDetailPage';
import { TasksPage } from './pages/TasksPage';
import { TaskDetailPage } from './pages/TaskDetailPage';
import { EmployeesPage } from './pages/EmployeesPage';
import { EnquiriesPage } from './pages/EnquiriesPage';
import { DrivePage } from './pages/DrivePage';
import { EmailLogsPage } from './pages/EmailLogsPage';
import { InternshipsAdminPage } from './pages/InternshipsAdminPage';
import { ApplicationsAdminPage } from './pages/ApplicationsAdminPage';
import { ClientsAdminPage } from './pages/ClientsAdminPage';
import { CmsAdminPage } from './pages/CmsAdminPage';
import { MentorPortalPage } from './pages/MentorPortalPage';
import { InternPortalPage } from './pages/InternPortalPage';
import { ClientPortalPage } from './pages/ClientPortalPage';
import { WorktimePage } from './pages/WorktimePage';
import { WorkspacePage } from './pages/WorkspacePage';
import { ApplicationStatusPage } from './pages/ApplicationStatusPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { VerifyCertificatePage } from './pages/VerifyCertificatePage';
import { CertificatesAdminPage } from './pages/CertificatesAdminPage';

function Protected({
  children,
  adminOnly = false,
}: {
  children: React.ReactNode;
  adminOnly?: boolean;
}) {
  const { user, loading, isAdminOrHr } = useAuth();
  if (loading) return <div className="p-10 text-sm text-sr-muted">Loading session...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (adminOnly && !isAdminOrHr) return <Navigate to="/employee" replace />;
  return <AppLayout>{children}</AppLayout>;
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.redirectTo || '/employee'} replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/verify" element={<VerifyCertificatePage />} />
          <Route path="/verify/:code" element={<VerifyCertificatePage />} />
          <Route path="/careers/application-status" element={<ApplicationStatusPage />} />
          <Route path="/" element={<HomeRedirect />} />

          <Route path="/admin" element={<Protected adminOnly><AdminDashboardPage /></Protected>} />
          <Route path="/admin/employees" element={<Protected adminOnly><EmployeesPage /></Protected>} />
          <Route path="/admin/internships" element={<Protected adminOnly><InternshipsAdminPage /></Protected>} />
          <Route path="/admin/applications" element={<Protected adminOnly><ApplicationsAdminPage /></Protected>} />
          <Route path="/admin/clients" element={<Protected adminOnly><ClientsAdminPage /></Protected>} />
          <Route path="/admin/enquiries" element={<Protected adminOnly><EnquiriesPage /></Protected>} />
          <Route path="/admin/worktime" element={<Protected adminOnly><WorktimePage /></Protected>} />
          <Route path="/admin/drive" element={<Protected adminOnly><DrivePage /></Protected>} />
          <Route path="/admin/analytics" element={<Protected adminOnly><AnalyticsPage /></Protected>} />
          <Route path="/admin/certificates" element={<Protected adminOnly><CertificatesAdminPage /></Protected>} />
          <Route path="/admin/website" element={<Protected adminOnly><CmsAdminPage /></Protected>} />
          <Route path="/admin/emails" element={<Protected adminOnly><EmailLogsPage /></Protected>} />

          <Route path="/employee" element={<Protected><EmployeeDashboardPage /></Protected>} />
          <Route path="/mentor" element={<Protected><MentorPortalPage /></Protected>} />
          <Route path="/intern" element={<Protected><InternPortalPage /></Protected>} />
          <Route path="/client" element={<Protected><ClientPortalPage /></Protected>} />
          <Route path="/worktime" element={<Protected><WorktimePage /></Protected>} />
          <Route path="/workspace" element={<Protected><WorkspacePage /></Protected>} />

          <Route path="/projects" element={<Protected><ProjectsPage /></Protected>} />
          <Route path="/projects/:id" element={<Protected><ProjectDetailPage /></Protected>} />
          <Route path="/tasks" element={<Protected><TasksPage /></Protected>} />
          <Route path="/tasks/:id" element={<Protected><TaskDetailPage /></Protected>} />

          <Route path="*" element={<HomeRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
