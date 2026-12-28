import React from 'react';
import { Navigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import type { RootState } from '../store';

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles?: Array<'STUDENT' | 'FACULTY' | 'HOD' | 'PLACEMENT_OFFICER' | 'ADMIN' | 'COUNSELLOR' | 'DEO'>;
  requireAssignedYear?: boolean;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children, allowedRoles, requireAssignedYear }) => {
  const { user, accessToken } = useSelector((state: RootState) => state.auth);

  if (!accessToken || !user) {
    // Redirect to login page
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    // Role not authorized, redirect to their default dashboard route
    return <Navigate to="/dashboard" replace />;
  }

  if (requireAssignedYear && user.role !== 'ADMIN' && user.role !== 'HOD') {
    if (!(user as any)?.assignedYear) {
      return <Navigate to="/dashboard" replace />;
    }
  }

  return <>{children}</>;
};

export default ProtectedRoute;
