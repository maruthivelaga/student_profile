import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './components/ProtectedRoute';
import DashboardRedirect from './components/DashboardRedirect';
import DashboardLayout from './components/DashboardLayout';
import PageSkeleton from './components/PageSkeleton';
import GlobalLoading from './components/GlobalLoading';

// Dashboards Lazy Loaded
const Login = lazy(() => import('./pages/Login'));
const DeoLogin = lazy(() => import('./pages/DeoLogin'));
const DeoDashboard = lazy(() => import('./pages/DeoDashboard'));
const StudentDashboard = lazy(() => import('./pages/StudentDashboard'));
const StudentProfile = lazy(() => import('./pages/StudentProfile'));
const FacultyDashboard = lazy(() => import('./pages/FacultyDashboard'));
const HODDashboard = lazy(() => import('./pages/HODDashboard'));
const PlacementDashboard = lazy(() => import('./pages/PlacementDashboard'));
const InstitutionDashboard = lazy(() => import('./pages/InstitutionDashboard'));
const YearCoordinatorDashboard = lazy(() => import('./pages/YearCoordinatorDashboard'));
const YearCoordinatorLogin = lazy(() => import('./pages/YearCoordinatorLogin'));
const CounsellorLogin = lazy(() => import('./pages/CounsellorLogin'));
const CounsellorDashboard = lazy(() => import('./pages/CounsellorDashboard'));
const CounsellorAdminDuplicateDashboard = lazy(() => import('./pages/CounsellorAdminDuplicateDashboard'));
const MyStudentsView = lazy(() => import('./components/MyStudentsView'));
const StudentAchievementMonitor = lazy(() => import('./pages/StudentAchievementMonitor'));
const CertificateUploadMonitor = lazy(() => import('./pages/CertificateUploadMonitor'));
const Search = lazy(() => import('./pages/Search'));
const StudentAgent = lazy(() => import('./pages/StudentAgent'));
const StudentAgentProfile = lazy(() => import('./pages/StudentAgentProfile'));

export const App: React.FC = () => {
  return (
    <>
      <GlobalLoading />
      <Suspense fallback={<PageSkeleton />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/deo" element={<DeoLogin />} />
        <Route path="/deo/login" element={<DeoLogin />} />
        <Route path="/year_co-ordinator" element={<YearCoordinatorLogin />} />
        <Route path="/year-coordinator" element={<YearCoordinatorLogin />} />
        <Route path="/counsellor" element={<CounsellorLogin />} />
        <Route path="/counsellor/login" element={<CounsellorLogin />} />

        {/* Role dashboard redirection router */}
        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <DashboardRedirect />
            </ProtectedRoute>
          }
        />

        {/* Shared Layout Protected Section */}
        <Route
          element={
            <ProtectedRoute>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route
            path="/deo/dashboard"
            element={
              <ProtectedRoute allowedRoles={['DEO']}>
                <DeoDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/dashboard"
            element={
              <ProtectedRoute allowedRoles={['STUDENT']}>
                <StudentDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/student/profile"
            element={
              <ProtectedRoute allowedRoles={['STUDENT']}>
                <StudentProfile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/coordinator/dashboard"
            element={
              <ProtectedRoute allowedRoles={['FACULTY', 'HOD', 'ADMIN', 'COUNSELLOR']} requireAssignedYear={true}>
                <YearCoordinatorDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/faculty/dashboard"
            element={
              <ProtectedRoute allowedRoles={['FACULTY', 'HOD', 'ADMIN']}>
                <FacultyDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/department"
            element={<HODDashboard />}
          />
          <Route
            path="/hod/dashboard"
            element={<HODDashboard />}
          />
          <Route
            path="/placement/dashboard"
            element={
              <ProtectedRoute allowedRoles={['PLACEMENT_OFFICER', 'ADMIN']}>
                <PlacementDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/counsellor/dashboard"
            element={
              <ProtectedRoute allowedRoles={['COUNSELLOR', 'FACULTY', 'HOD', 'ADMIN']}>
                <CounsellorDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/counsellor/my-students"
            element={
              <ProtectedRoute allowedRoles={['COUNSELLOR', 'FACULTY', 'HOD', 'ADMIN']}>
                <MyStudentsView />
              </ProtectedRoute>
            }
          />
          {/* Old bookmarks to the institution-wide view land on the counsellor's own students. */}
          <Route path="/counsellor/admin-dashboard" element={<Navigate to="/counsellor/my-students" replace />} />
          <Route
            path="/coordinator/admin-dashboard"
            element={
              <ProtectedRoute allowedRoles={['COUNSELLOR', 'FACULTY', 'HOD', 'ADMIN']}>
                <CounsellorAdminDuplicateDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/institution/dashboard"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <InstitutionDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/agent"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'HOD', 'FACULTY', 'COUNSELLOR', 'PLACEMENT_OFFICER']}>
                <StudentAgent />
              </ProtectedRoute>
            }
          />
          <Route
            path="/agent/students/:studentId"
            element={
              <ProtectedRoute allowedRoles={['ADMIN', 'HOD', 'FACULTY', 'COUNSELLOR', 'PLACEMENT_OFFICER']}>
                <StudentAgentProfile />
              </ProtectedRoute>
            }
          />
          <Route
            path="/search"
            element={
              <ProtectedRoute allowedRoles={['FACULTY', 'HOD', 'PLACEMENT_OFFICER', 'ADMIN']}>
                <Search />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/achievement-monitor"
            element={
              <ProtectedRoute allowedRoles={['FACULTY', 'HOD', 'PLACEMENT_OFFICER', 'ADMIN']}>
                <StudentAchievementMonitor />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/certificate-uploads"
            element={
              <ProtectedRoute allowedRoles={['ADMIN']}>
                <CertificateUploadMonitor />
              </ProtectedRoute>
            }
          />
        </Route>

        {/* Default Catchall Redirect */}
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
    </Suspense>
    </>
  );
};

export default App;
