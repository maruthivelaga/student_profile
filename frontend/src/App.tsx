import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardRedirect from './components/DashboardRedirect';
import DashboardLayout from './components/DashboardLayout';
import PageSkeleton from './components/PageSkeleton';

// Dashboards Lazy Loaded
const Login = lazy(() => import('./pages/Login'));
const Register = lazy(() => import('./pages/Register'));
const StudentDashboard = lazy(() => import('./pages/StudentDashboard'));
const StudentProfile = lazy(() => import('./pages/StudentProfile'));
const FacultyDashboard = lazy(() => import('./pages/FacultyDashboard'));
const HODDashboard = lazy(() => import('./pages/HODDashboard'));
const PlacementDashboard = lazy(() => import('./pages/PlacementDashboard'));
const InstitutionDashboard = lazy(() => import('./pages/InstitutionDashboard'));
const Search = lazy(() => import('./pages/Search'));

export const App: React.FC = () => {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Routes>
        {/* Public Auth Routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        {/* Role dashboard redirection router */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardRedirect />
            </ProtectedRoute>
          }
        />

        {/* Student Protected Section */}
        <Route
          path="/student/dashboard"
          element={
            <ProtectedRoute allowedRoles={['STUDENT']}>
              <DashboardLayout>
                <StudentDashboard />
              </DashboardLayout>
            </ProtectedRoute>
          }
        />
        <Route
          path="/student/profile"
          element={
            <ProtectedRoute allowedRoles={['STUDENT']}>
              <DashboardLayout>
                <StudentProfile />
              </DashboardLayout>
            </ProtectedRoute>
          }
        />

        {/* Faculty Protected Section */}
        <Route
          path="/faculty/dashboard"
          element={
            <ProtectedRoute allowedRoles={['FACULTY', 'HOD', 'ADMIN']}>
              <DashboardLayout>
                <FacultyDashboard />
              </DashboardLayout>
            </ProtectedRoute>
          }
        />

        {/* HOD Protected Section */}
        <Route
          path="/hod/dashboard"
          element={
            <ProtectedRoute allowedRoles={['HOD', 'ADMIN']}>
              <DashboardLayout>
                <HODDashboard />
              </DashboardLayout>
            </ProtectedRoute>
          }
        />

        {/* Placement Officer Protected Section */}
        <Route
          path="/placement/dashboard"
          element={
            <ProtectedRoute allowedRoles={['PLACEMENT_OFFICER', 'ADMIN']}>
              <DashboardLayout>
                <PlacementDashboard />
              </DashboardLayout>
            </ProtectedRoute>
          }
        />

        {/* Admin Executive Section */}
        <Route
          path="/institution/dashboard"
          element={
            <ProtectedRoute allowedRoles={['ADMIN']}>
              <DashboardLayout>
                <InstitutionDashboard />
              </DashboardLayout>
            </ProtectedRoute>
          }
        />

        {/* Global Search Section */}
        <Route
          path="/search"
          element={
            <ProtectedRoute>
              <DashboardLayout>
                <Search />
              </DashboardLayout>
            </ProtectedRoute>
          }
        />

        {/* Default Catchall Redirect */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
};

export default App;
