import { Router } from 'express';
import { globalSearch, getSearchSections } from '../controllers/searchController';
import { protect } from '../middleware/auth';

const router = Router();

router.get('/', protect, globalSearch);
router.get('/sections', protect, getSearchSections);

export default router;
