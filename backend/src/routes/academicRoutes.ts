import { Router } from 'express';
import {
  getStudentRecord,
  uploadAttendanceBulk,
  uploadMarksBulk,
} from '../controllers/academicController';
import { protect, restrictTo } from '../middleware/auth';
import { spreadsheetUpload } from '../middleware/spreadsheetUpload';
import { downloadDeoTemplate, uploadDeoWorkbook } from '../controllers/deoController';

const router = Router();

router.get('/student-records', protect, restrictTo('STUDENT'), getStudentRecord);
router.post('/upload-attendance', protect, restrictTo('FACULTY', 'HOD', 'ADMIN'), uploadAttendanceBulk);
router.post('/upload-marks', protect, restrictTo('FACULTY', 'HOD', 'ADMIN'), uploadMarksBulk);
router.get('/deo/template', protect, restrictTo('DEO'), downloadDeoTemplate);
router.post('/deo/upload', protect, restrictTo('DEO'), spreadsheetUpload.single('workbook'), uploadDeoWorkbook);

export default router;
