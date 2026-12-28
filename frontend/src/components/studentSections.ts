// The sections of a student's record that the Agent can open.
export const STUDENT_SECTIONS = [
  { key: 'dashboard', label: 'Student Dashboard' },
  { key: 'personal', label: 'Personal Details' },
  { key: 'skills', label: 'Skills' },
  { key: 'marks', label: 'Marks' },
  { key: 'attendance', label: 'Attendance' },
  { key: 'achievements', label: 'Achievements' },
  { key: 'projects', label: 'Projects' },
  { key: 'certifications', label: 'Certifications' },
  { key: 'activities', label: 'Coding, Leadership and Activities' },
  { key: 'placements', label: 'Placements' },
] as const;
export type StudentSection = (typeof STUDENT_SECTIONS)[number]['key'];
