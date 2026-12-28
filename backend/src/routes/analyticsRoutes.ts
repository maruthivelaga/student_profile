import { Router } from 'express';
import {
  getStudentDashboard,
  getFacultyDashboard,
  getHODDashboard,
  getHODEnterpriseSearch,
  getHODCgpaTrend,
  getPlacementDashboard,
  getInstitutionDashboard,
  getInstitutionDrilldown,
  getInstitutionKpiSummary,
  getInstitutionKpiDepartments,
  getInstitutionKpiDepartmentDetails,
  getInstitutionKpiStudents,
  getInstitutionKpiStudentProfile,
  getYearCoordinatorStats,
  getSemesterAspectsTrend,
} from '../controllers/analyticsController';
import { getCertificateUploadStatus } from '../controllers/certificateMonitorController';
import { protect, restrictTo } from '../middleware/auth';

const router = Router();

router.get('/year-coordinator', protect, restrictTo('FACULTY', 'HOD', 'ADMIN', 'COUNSELLOR'), getYearCoordinatorStats);
router.get('/certificate-uploads', protect, restrictTo('ADMIN'), getCertificateUploadStatus);
router.get('/student/dashboard', protect, restrictTo('STUDENT'), getStudentDashboard);
router.get('/faculty/dashboard', protect, restrictTo('FACULTY', 'HOD', 'ADMIN', 'COUNSELLOR'), getFacultyDashboard);
router.get('/hod/dashboard', getHODDashboard);
router.get('/hod/enterprise-search', getHODEnterpriseSearch);
router.get('/hod/cgpa-trend', getHODCgpaTrend);
router.get('/semester-aspects-trend', getSemesterAspectsTrend);
router.get('/placement/dashboard', protect, restrictTo('PLACEMENT_OFFICER', 'ADMIN'), getPlacementDashboard);
router.get('/institution/dashboard', protect, restrictTo('ADMIN', 'COUNSELLOR'), getInstitutionDashboard);
router.get('/institution/drilldown', protect, restrictTo('ADMIN', 'HOD', 'FACULTY', 'COUNSELLOR', 'PRINCIPAL', 'DIRECTOR'), getInstitutionDrilldown);
router.get('/institution/kpi-summary', protect, restrictTo('ADMIN', 'COUNSELLOR'), getInstitutionKpiSummary);
router.get('/institution/kpi-departments', protect, restrictTo('ADMIN', 'COUNSELLOR'), getInstitutionKpiDepartments);
router.get('/institution/kpi-department-details', protect, restrictTo('ADMIN', 'COUNSELLOR'), getInstitutionKpiDepartmentDetails);
router.get('/institution/kpi-students', protect, restrictTo('ADMIN', 'HOD', 'FACULTY', 'COUNSELLOR', 'PRINCIPAL', 'DIRECTOR', 'PLACEMENT_OFFICER'), getInstitutionKpiStudents);
router.get('/institution/kpi-student-profile', protect, restrictTo('ADMIN', 'HOD', 'FACULTY', 'COUNSELLOR', 'PRINCIPAL', 'DIRECTOR', 'PLACEMENT_OFFICER'), getInstitutionKpiStudentProfile);

export default router;
