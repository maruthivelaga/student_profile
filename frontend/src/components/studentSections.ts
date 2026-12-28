// The sections of a student's record that the Agent can open, and where each one lives on
// the student's own pages: the profile page, or the dashboard (a card, or a category of
// its Submitted Achievements window).
interface Target { page: 'dashboard' | 'profile'; anchor?: string; category?: string }

const SECTIONS = {
  dashboard: { label: 'Student Dashboard', page: 'dashboard' },
  personal: { label: 'Personal Details', page: 'profile', anchor: 'profile-personal' },
  skills: { label: 'Skills', page: 'profile', anchor: 'profile-skills' },
  marks: { label: 'Marks', page: 'dashboard', anchor: 'dashboard-marks' },
  attendance: { label: 'Attendance', page: 'dashboard', anchor: 'dashboard-attendance' },
  achievements: { label: 'Achievements', page: 'dashboard', category: 'ALL' },
  projects: { label: 'Projects', page: 'dashboard', category: 'PROJECT' },
  certifications: { label: 'Certifications', page: 'dashboard', category: 'CERTIFICATION' },
  coCurricular: { label: 'Co-Curricular', page: 'dashboard', category: 'CO_CURRICULAR' },
  extraCurricular: { label: 'Extra-Curricular', page: 'dashboard', category: 'EXTRA_CURRICULAR' },
  coding: { label: 'Coding Challenges', page: 'dashboard', category: 'HACKATHON' },
  leadership: { label: 'Leadership & Clubs', page: 'dashboard', category: 'CLUB' },
  sports: { label: 'Sports & Fitness', page: 'dashboard', category: 'SPORTS' },
  placements: { label: 'Placements', page: 'dashboard' },
} satisfies Record<string, Target & { label: string }>;

export type StudentSection = keyof typeof SECTIONS;
export const STUDENT_SECTIONS = (Object.keys(SECTIONS) as StudentSection[]).map((key) => ({ key, label: SECTIONS[key].label }));
export const sectionTarget = (section?: StudentSection): Target => (section ? SECTIONS[section] : { page: 'dashboard' });
