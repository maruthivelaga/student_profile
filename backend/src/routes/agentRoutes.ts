import { Router, Response } from 'express';
import { protect, restrictTo, AuthenticatedRequest } from '../middleware/auth';
import {
  AgentError, CATEGORIES, Category, Scope, buildReport, getCohortOptions, getContext,
  getStudentProfile, resolveScope, searchStudents,
} from '../services/studentAgentService';

const router = Router();

// All agent endpoints are read-only and limited to the caller's own students.
router.use(protect, restrictTo('ADMIN', 'HOD', 'FACULTY', 'COUNSELLOR', 'PLACEMENT_OFFICER'));

const handle = (work: (scope: Scope, req: AuthenticatedRequest) => Promise<unknown>) =>
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const scope = await resolveScope(req.user!.id);
      res.set('Cache-Control', 'no-store').status(200).json(await work(scope, req));
    } catch (error: any) {
      if (error instanceof AgentError) {
        res.status(error.status).json({ message: error.message });
        return;
      }
      console.error(`Student agent request failed: ${error.message}`);
      res.status(500).json({ message: 'The student information could not be loaded. Please try again.' });
    }
  };

router.get('/context', handle((scope) => getContext(scope)));
router.get('/options', handle((scope, req) => getCohortOptions(scope, req.query)));
router.get('/report', handle((scope, req) => {
  const category = String(req.query.category) as Category;
  if (!CATEGORIES.includes(category)) throw new AgentError(400, 'Choose a valid category.');
  return buildReport(scope, category, req.query);
}));
router.get('/students', handle((scope, req) => searchStudents(scope, req.query.q)));
router.get('/students/:id', handle((scope, req) => getStudentProfile(scope, String(req.params.id))));

export default router;
