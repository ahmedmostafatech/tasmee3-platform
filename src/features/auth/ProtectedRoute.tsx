import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './useAuth';
import { UserRole } from './authTypes';
import { Spinner } from '@/components/ui';
import { AccountStatusScreen } from './AccountStatusScreen';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: UserRole[];
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  allowedRoles,
}) => {
  const { user, profile, role, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <Spinner size="lg" theme="staff" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to={location.pathname.startsWith('/student') ? '/student/login' : '/login'} state={{ from: location }} replace />;
  }

  if (!profile) return <AccountStatusScreen />;
  if (profile.status === 'pending') return <AccountStatusScreen pending />;

  // Check if account is suspended
  if (profile?.status === 'suspended') {
    return <Navigate to="/suspended" replace />;
  }

  // Check role authorization UX guard (RLS enforces on DB level)
  if (allowedRoles && (!role || !allowedRoles.includes(role))) {
    if (role === 'teacher') return <Navigate to="/teacher" replace />;
    if (role === 'super_admin') return <Navigate to="/admin" replace />;
    return <Navigate to="/student" replace />;
  }

  return <>{children}</>;
};
