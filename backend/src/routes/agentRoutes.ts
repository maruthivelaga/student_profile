import { Router, Response } from 'express';
import { protect, restrictTo, AuthenticatedRequest } from '../middleware/auth';
import {
  AgentError, CATEGORIES, Category, Scope, buildReport, getCohortOptions, getContext,
  findStudent, getStudentProfile, getStudentProfilePage, resolveScope, searchStudents,
} from '../services/studentAgentService';
import { summarizeSection } from '../services/sectionSummaryService';
import { getStudentDashboard } from '../controllers/analyticsController';
import { getStudentAchievements } from '../controllers/achievementController';

const router = Router();

// All agent endpoints are read-only and limited to the caller's own students.
router.use(protect, restrictTo('ADMIN', 'HOD', 'FACULTY', 'COUNSELLOR', 'PLACEMENT_OFFICER'));

const handle = (work: (scope: Scope, req: AuthenticatedRequest, res: Response) => Promise<unknown>) =>
  async (req: AuthenticatedRequest, res: Response): Promise<void> => {
    try {
      const scope = await resolveScope(req.user!.id);
      const body = await work(scope, req, res);
      // A handler that returns nothing has already responded.
      if (body !== undefined) res.set('Cache-Control', 'no-store').status(200).json(body);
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

router.get('/students/:id/summary', handle(async (scope, req) =>
  summarizeSection(await findStudent(scope, String(req.params.id)), String(req.query.section))));

// The data behind the student's own dashboard and profile pages, for staff to view.
router.get('/students/:id/profile', handle((scope, req) => getStudentProfilePage(scope, String(req.params.id))));
router.get('/students/:id/score', handle(async (scope, req) => {
  // Stored scores only: recalculating would write to the student record.
  const student = await findStudent(scope, String(req.params.id));
  return { overallScore: Number(student.overallScore) || 0, yearScores: student.yearScores || [] };
}));
router.get('/students/:id/achievements', handle(async (scope, req, res) => {
  const student = await findStudent(scope, String(req.params.id));
  // Drop the caller's query so a ?studentId= cannot reach past the scope check.
  Object.defineProperty(req, 'query', { value: {}, configurable: true });
  req.user = { ...req.user!, id: String(student.userId?._id) };
  res.set('Cache-Control', 'no-store');
  await getStudentAchievements(req, res);
}));
router.get('/students/:id/dashboard', handle(async (scope, req, res) => {
  const student = await findStudent(scope, String(req.params.id));
  // The year comes from the page being viewed, never from the staff member's own header.
  const year = Number(req.query.year);
  req.headers['x-academic-year'] = [1, 2, 3, 4].includes(year) ? String(year) : undefined;
  req.user = { ...req.user!, id: String(student.userId?._id) };
  res.set('Cache-Control', 'no-store');
  await getStudentDashboard(req, res);
}));

export default router;
