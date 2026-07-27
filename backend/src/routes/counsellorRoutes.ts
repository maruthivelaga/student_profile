import { Router } from 'express';
import { protect, restrictTo } from '../middleware/auth';
import {
  getCounsellorDashboard,
  approveCounsellorItem,
  rejectCounsellorItem,
} from '../controllers/counsellorController';

const router = Router();

// Protect all routes - Accessible by COUNSELLOR role (and ADMIN/HOD fallback)
router.use(protect);
router.use(restrictTo('COUNSELLOR', 'ADMIN', 'HOD'));

router.get('/dashboard', getCounsellorDashboard);
router.put('/approve', approveCounsellorItem);
router.put('/reject', rejectCounsellorItem);

export default router;
