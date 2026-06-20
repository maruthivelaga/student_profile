import { Router } from 'express';
import {
  register,
  login,
  refreshToken,
  adminCreateUser,
  getMe,
} from '../controllers/authController';
import { protect, restrictTo } from '../middleware/auth';

const router = Router();

router.post('/register', register);
router.post('/login', login);
router.post('/refresh-token', refreshToken);
router.post('/admin/create-user', protect, restrictTo('ADMIN'), adminCreateUser);
router.get('/me', protect, getMe);

export default router;
