import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { envCheck } from '@/lib/env';
import { ConfigErrorScreen } from '@/components/ConfigErrorScreen';
import { HomePage } from '@/routes/HomePage';
import { HealthPage } from '@/routes/HealthPage';
import { UiDemoPage } from '@/routes/UiDemoPage';
import { StaffLoginPage } from '@/routes/StaffLoginPage';
import { SuspendedPage } from '@/routes/SuspendedPage';
import { AcceptInvitePage } from '@/routes/AcceptInvitePage';
import { TeacherDashboardPage } from '@/routes/TeacherDashboardPage';
import { AdminDashboardPage } from '@/routes/AdminDashboardPage';
import { AuthProvider, ProtectedRoute } from '@/features/auth';
import { ToastProvider } from '@/components/ui';

export const App: React.FC = () => {
  if (!envCheck.success) {
    return <ConfigErrorScreen missingVars={envCheck.errors} />;
  }

  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/health" element={<HealthPage />} />
          <Route path="/login" element={<StaffLoginPage />} />
          <Route path="/accept-invite" element={<AcceptInvitePage />} />
          <Route path="/suspended" element={<SuspendedPage />} />
          
          {/* Protected Teacher Routes */}
          <Route
            path="/teacher/*"
            element={
              <ProtectedRoute allowedRoles={['teacher', 'super_admin']}>
                <TeacherDashboardPage />
              </ProtectedRoute>
            }
          />

          {/* Protected Admin Routes */}
          <Route
            path="/admin/*"
            element={
              <ProtectedRoute allowedRoles={['super_admin']}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />

          {import.meta.env.DEV && <Route path="/ui" element={<UiDemoPage />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
};
