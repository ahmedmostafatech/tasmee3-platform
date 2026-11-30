import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { envCheck } from '@/lib/env';
import { ConfigErrorScreen } from '@/components/ConfigErrorScreen';
import { HomePage } from '@/routes/HomePage';
import { HealthPage } from '@/routes/HealthPage';
import { UiDemoPage } from '@/routes/UiDemoPage';
import { StaffLoginPage } from '@/routes/StaffLoginPage';
import { SuspendedPage } from '@/routes/SuspendedPage';
import { AcceptInvitePage } from '@/routes/AcceptInvitePage';
import { AuthProvider, ProtectedRoute } from '@/features/auth';
import { ToastProvider } from '@/components/ui';

const StudentRoutes = lazy(() => import('@/features/student/StudentRoutes'));
const TeacherRoutes = lazy(() => import('@/features/teacher/TeacherRoutes').then(module => ({ default: module.TeacherRoutes })));
const AdminDashboardPage = lazy(() => import('@/routes/AdminDashboardPage').then(module => ({ default: module.AdminDashboardPage })));

export const App: React.FC = () => {
  if (!envCheck.success) {
    return <ConfigErrorScreen missingVars={envCheck.errors} />;
  }

  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider />
        <Suspense fallback={<p role="status" dir="rtl" className="p-8 text-center">لحظة واحدة…</p>}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/health" element={<HealthPage />} />
          <Route path="/login" element={<StaffLoginPage />} />
          <Route path="/accept-invite" element={<AcceptInvitePage />} />
          <Route path="/suspended" element={<SuspendedPage />} />
          <Route path="/student/*" element={<StudentRoutes />} />
          
          {/* Protected Teacher Routes */}
          <Route
            path="/teacher/*"
            element={
              <ProtectedRoute allowedRoles={['teacher', 'super_admin']}>
                <TeacherRoutes />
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
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
};
