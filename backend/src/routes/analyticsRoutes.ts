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
} from '../controllers/analyticsController';
import { protect, restrictTo } from '../middleware/auth';

const router = Router();

router.get('/student/dashboard', protect, restrictTo('STUDENT'), getStudentDashboard);
router.get('/faculty/dashboard', protect, restrictTo('FACULTY', 'HOD', 'ADMIN'), getFacultyDashboard);
router.get('/hod/dashboard', protect, restrictTo('HOD', 'ADMIN'), getHODDashboard);
router.get('/hod/enterprise-search', protect, restrictTo('HOD', 'ADMIN'), getHODEnterpriseSearch);
router.get('/hod/cgpa-trend', protect, restrictTo('HOD', 'ADMIN'), getHODCgpaTrend);
router.get('/placement/dashboard', protect, restrictTo('PLACEMENT_OFFICER', 'ADMIN'), getPlacementDashboard);
router.get('/institution/dashboard', protect, restrictTo('ADMIN'), getInstitutionDashboard);
router.get('/institution/drilldown', protect, restrictTo('ADMIN'), getInstitutionDrilldown);

export default router;
