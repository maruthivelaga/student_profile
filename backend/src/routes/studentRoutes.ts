import { Router } from 'express';
import { getProfile, updateProfile, uploadResume, uploadProfileDocument } from '../controllers/studentController';
import { protect, restrictTo } from '../middleware/auth';
import { upload } from '../middleware/upload';

const router = Router();

router.get('/profile', protect, restrictTo('STUDENT'), getProfile);
router.put('/profile', protect, restrictTo('STUDENT'), updateProfile);
router.post('/upload-resume', protect, restrictTo('STUDENT'), upload.single('resume'), uploadResume);
router.post('/upload-document', protect, restrictTo('STUDENT'), upload.single('document'), uploadProfileDocument);

export default router;
