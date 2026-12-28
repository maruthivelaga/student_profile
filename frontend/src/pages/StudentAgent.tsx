// Guided Student Information Agent, served on its own /agent route.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Bot, Building2, CalendarCheck, GraduationCap, RotateCcw, Search, Send, UserRound, Users } from 'lucide-react';
import { DataTable, loadAgent, type Report } from '../components/AgentReport';
import type { RootState } from '../store';

type Category = 'details' | 'attendance' | 'marks' | 'performance';
type Grouping = 'department' | 'section';
type StudentView = 'profile' | 'marks' | 'attendance';
type Step = 'category' | 'academicYear' | 'year' | 'semester' | 'department' | 'section';
type Selection = Partial<Record<Step, string>>;

interface Context {
  scopeLabel: string;
  studentCount: number;
  academicYears: { value: number; label: string; years: number[] }[];
}
interface Choice { label: string; onPick: () => void; primary?: boolean; description?: string; icon?: React.ComponentType<{ size?: number }> }
interface Message { id: number; from: 'agent' | 'user'; text?: string; report?: Report }

const CATEGORY_LABELS: Record<Category, string> = {
  details: 'Student Details',
  attendance: 'Attendance',
  marks: 'Marks',
  performance: 'Academic Performance',
};
const STUDENT_PROMPTS: Record<StudentView, string> = {
  profile: 'Whose profile would you like to open?',
  marks: 'Whose marks would you like to see?',
  attendance: 'Whose attendance would you like to see?',
};
const STEPS: Step[] = ['category', 'academicYear', 'year', 'semester', 'department', 'section'];
const STEP_NAMES: Record<Step, string> = {
  category: 'category',
  academicYear: 'academic year',
  year: 'year',
  semester: 'semester',
  department: 'department',
  section: 'section',
};
// Kept in memory only, so that returning from a profile page does not lose the chat.
let savedChat: { userId: string; messages: Message[] } = { userId: '', messages: [] };

const ReportView: React.FC<{ report: Report; onStudent: (row: Record<string, any>) => void }> = ({ report, onStudent }) => (
  <div>
    <p className="font-semibold">{report.title}</p>
    {report.note && <p className="mt-1 text-xs text-muted-foreground">{report.note}</p>}
    <div className="mt-3 flex flex-wrap gap-2">
      {report.summary.map((item) => (
        <div key={item.label} className="min-w-28 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <div className="text-[11px] text-muted-foreground">{item.label}</div>
          <div className="text-lg font-bold">{item.value}</div>
        </div>
      ))}
    </div>
    {report.highlights.length > 0 && (
      <ul className="mt-3 list-disc pl-5 text-sm">
        {report.highlights.map((line) => <li key={line}>{line}</li>)}
      </ul>
    )}
    {report.tables.map((table) => <DataTable key={table.title} table={table} onStudent={onStudent} />)}
  </div>
);

export const StudentAgent: React.FC = () => {
  const navigate = useNavigate();
  const userId = useSelector((state: RootState) => String((state.auth.user as any)?.id || (state.auth.user as any)?._id || state.auth.user?.email || ''));
  const [messages, setMessages] = useState<Message[]>(() => (savedChat.userId === userId ? savedChat.messages : []));
  const [choices, setChoices] = useState<Choice[]>([]);
  const [searching, setSearching] = useState(false);
  const [term, setTerm] = useState('');
  const [busy, setBusy] = useState(false);
  const nextId = useRef(messages.length ? messages[messages.length - 1].id : 0);
  // What the current student search, or group report, is for.
  const studentView = useRef<StudentView>('profile');
  const grouping = useRef<Grouping>('department');
  // Bumped on restart so that replies to an abandoned conversation are dropped.
  const conversation = useRef(0);
  const context = useRef<Context | null>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  const say = useCallback((from: Message['from'], content: { text?: string; report?: Report }) => {
    nextId.current += 1;
    const message = { id: nextId.current, from, ...content };
    // Saved here, not in an effect: navigating away can unmount the page before it re-renders.
    savedChat = { userId, messages: [...(savedChat.userId === userId ? savedChat.messages : []), message] };
    setMessages(savedChat.messages);
  }, [userId]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, choices, busy]);

  useEffect(() => {
    if (searching) input.current?.focus();
  }, [searching]);

  /** Runs a request and, if it fails, offers to retry it. */
  async function request<T>(task: () => Promise<T>, onDone: (result: T) => void) {
    const started = conversation.current;
    setChoices([]);
    setSearching(false);
    setBusy(true);
    try {
      const result = await task();
      if (started === conversation.current) onDone(result);
    } catch (error: any) {
      if (started !== conversation.current) return;
      say('agent', { text: error.message || 'Something went wrong.' });
      setChoices([{ label: 'Try again', primary: true, onPick: () => request(task, onDone) }, { label: 'Main menu', onPick: mainMenu }]);
    } finally {
      if (started === conversation.current) setBusy(false);
    }
  }

  function mainMenu() {
    setSearching(false);
    say('agent', { text: 'What would you like to do?' });
    const student = (view: StudentView, label: string, description: string, icon: Choice['icon']): Choice => ({
      label, description, icon,
      onPick: () => {
        say('user', { text: label });
        startSearch(view);
      },
    });
    const group = (by: Grouping, label: string, description: string, icon: Choice['icon']): Choice => ({
      label, description, icon,
      onPick: () => {
        say('user', { text: label });
        grouping.current = by;
        askCategory();
      },
    });
    setChoices([
      student('profile', 'Individual student', 'Complete profile of one student', UserRound),
      student('marks', 'Student marks', 'Semester and subject marks', GraduationCap),
      student('attendance', 'Student attendance', 'Semester and subject attendance', CalendarCheck),
      group('department', 'Department-wise data', 'Results for a whole department', Building2),
      group('section', 'Section-wise data', 'Results for one section', Users),
    ]);
  }

  function askCategory() {
    say('agent', { text: 'Which information do you need?' });
    setChoices([
      ...(Object.keys(CATEGORY_LABELS) as Category[]).map((category) => ({
        label: CATEGORY_LABELS[category],
        onPick: () => {
          say('user', { text: CATEGORY_LABELS[category] });
          ask('academicYear', { category });
        },
      })),
      { label: 'Main menu', onPick: mainMenu },
    ]);
  }

  function start(resume = false) {
    conversation.current += 1;
    if (!resume) {
      savedChat = { userId, messages: [] };
      setMessages([]);
    }
    setChoices([]);
    setSearching(false);
    setBusy(false);
    request<Context>(() => loadAgent('/context'), (result) => {
      context.current = result;
      if (!resume) say('agent', { text: `Hello. I can look up ${result.scopeLabel} (${result.studentCount} ${result.studentCount === 1 ? 'student' : 'students'}).` });
      mainMenu();
    });
  }

  useEffect(() => {
    start(messages.length > 0);
    return () => {
      conversation.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Asks one question of the guided flow; answering it moves to the next one. */
  function ask(step: Step, selection: Selection) {
    const answer = (value: string, label: string) => () => {
      say('user', { text: label });
      const updated = { ...selection, [step]: value };
      const next = STEPS[STEPS.indexOf(step) + 1];
      if (step === 'department' && grouping.current === 'department') showReport({ ...updated, section: 'ALL' });
      else if (next) ask(next, updated);
      else showReport(updated);
    };
    const offer = (question: string, options: Choice[]) => {
      say('agent', { text: question });
      const previous = STEPS[STEPS.indexOf(step) - 1];
      setChoices([
        ...options,
        ...(previous && previous !== 'category' ? [{ label: 'Back', onPick: () => ask(previous, selection) }] : []),
        { label: 'Main menu', onPick: mainMenu },
      ]);
    };

    const years = context.current?.academicYears || [];
    if (step === 'academicYear') {
      offer('Which academic year?', years.map((y) => ({ label: y.label, onPick: answer(String(y.value), y.label) })));
    } else if (step === 'year') {
      const available = years.find((y) => String(y.value) === selection.academicYear)?.years || [];
      offer('Which year of study?', available.map((y) => ({ label: `Year ${y}`, onPick: answer(String(y), `Year ${y}`) })));
    } else if (step === 'semester') {
      const first = Number(selection.year) * 2 - 1;
      offer('Which semester?', [
        ...[first, first + 1].map((s) => ({ label: `Semester ${s}`, onPick: answer(String(s), `Semester ${s}`) })),
        { label: 'Both semesters', onPick: answer('ALL', 'Both semesters') },
      ]);
    } else if (step === 'department' || step === 'section') {
      const query = new URLSearchParams({
        academicYear: selection.academicYear!,
        year: selection.year!,
        ...(step === 'section' ? { department: selection.department! } : {}),
      });
      request<any>(() => loadAgent(`/options?${query}`), (result) => {
        const items: { value: string; count: number }[] = step === 'department' ? result.departments : result.sections;
        if (!items.length) {
          offer('I found no students for that academic year and year. Go back and choose another.', []);
          return;
        }
        const all = step === 'department' ? 'All departments' : 'All sections';
        // Section-wise data is for one department and one section.
        const offerAll = grouping.current === 'department' && items.length > 1;
        offer(`Which ${STEP_NAMES[step]}?`, [
          ...items.map((item) => {
            const label = step === 'section' ? `Section ${item.value}` : item.value;
            return { label: `${label} (${item.count})`, onPick: answer(item.value, label) };
          }),
          ...(offerAll ? [{ label: all, onPick: answer('ALL', all) }] : []),
        ]);
      });
    }
  }

  function showReport(selection: Selection) {
    const query = new URLSearchParams(selection as Record<string, string>);
    request<Report>(() => loadAgent(`/report?${query}`), (report) => {
      say('agent', { report });
      say('agent', { text: 'What next? You can also select a registration number to open that student.' });
      const change = (step: Step) => ({ label: `Change ${STEP_NAMES[step]}`, onPick: () => ask(step, selection) });
      setChoices([
        ...(Object.keys(CATEGORY_LABELS) as Category[])
          .filter((category) => category !== selection.category)
          .map((category) => ({
            label: `${CATEGORY_LABELS[category]} for this group`,
            onPick: () => {
              say('user', { text: `${CATEGORY_LABELS[category]} for this group` });
              showReport({ ...selection, category });
            },
          })),
        change(grouping.current),
        change('semester'),
        change('academicYear'),
        { label: 'Main menu', primary: true, onPick: mainMenu },
      ]);
    });
  }

  function startSearch(view: StudentView) {
    studentView.current = view;
    say('agent', { text: `${STUDENT_PROMPTS[view]} Enter a registration number or name.` });
    setTerm('');
    setSearching(true);
    setChoices([{ label: 'Main menu', onPick: mainMenu }]);
  }

  const studentPath = (student: Record<string, any>, view: StudentView) => `/agent/students/${encodeURIComponent(student.id)}?view=${view}`;

  function openStudent(student: Record<string, any>, view: StudentView = studentView.current) {
    say('user', { text: `${student.name} (${student.rollNumber})` });
    say('agent', { text: `Opening the ${view} of ${student.name}.` });
    navigate(studentPath(student, view));
  }

  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    const query = term.trim();
    if (!searching || query.length < 2) return;
    say('user', { text: query });
    request<{ matches: any[]; truncated: boolean }>(() => loadAgent(`/students?q=${encodeURIComponent(query)}`), ({ matches, truncated }) => {
      if (matches.length === 1) {
        openStudent(matches[0]);
        return;
      }
      if (!matches.length) {
        say('agent', { text: `No student matching "${query}" was found among the students you can access.` });
        startSearch(studentView.current);
        return;
      }
      say('agent', { text: truncated ? 'Showing the first 20 matches. Choose one, or search again with more characters.' : 'Which student do you mean?' });
      setSearching(true);
      setChoices([
        ...matches.map((s) => ({ label: `${s.name} | ${s.rollNumber} | ${s.department} Y${s.year}-${s.section}`, onPick: () => openStudent(s) })),
        { label: 'Main menu', onPick: mainMenu },
      ]);
    });
  }

  const menu = choices.filter((choice) => choice.description);
  const chips = choices.filter((choice) => !choice.description);
  const avatar = (
    <span className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white">
      <Bot size={16} />
    </span>
  );

  return (
    <div className="mx-auto flex h-[calc(100dvh-7rem)] min-h-[28rem] max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-sm md:h-[calc(100dvh-9rem)]">
      <header className="flex items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><Bot size={20} /></span>
          <div>
            <h1 className="text-sm font-bold">Student Information Agent</h1>
            <p className="text-xs text-slate-500">Guided answers from live student records</p>
          </div>
        </div>
        <button type="button" onClick={() => start()} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50">
          <RotateCcw size={14} /> Start over
        </button>
      </header>

      <div className="flex-1 overflow-y-auto bg-slate-50 p-4">
        <div className="flex flex-col gap-3" aria-live="polite">
          {messages.map((message) => (
            <div key={message.id} className={message.from === 'user' ? 'flex justify-end' : 'flex justify-start gap-2'}>
              {message.from === 'agent' && avatar}
              <div
                className={
                  message.from === 'user'
                    ? 'max-w-[85%] rounded-2xl rounded-tr-sm bg-indigo-600 px-4 py-2 text-sm text-white'
                    : `rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-4 py-3 text-sm shadow-sm ${message.report ? 'min-w-0 flex-1' : 'max-w-[85%]'}`
                }
              >
                {message.report ? <ReportView report={message.report} onStudent={(row) => openStudent(row, 'profile')} /> : message.text}
              </div>
            </div>
          ))}
          {busy && <div className="animate-pulse pl-10 text-sm text-slate-500">Looking that up…</div>}
          {menu.length > 0 && (
            <div className="grid gap-2 pl-10 sm:grid-cols-2 lg:grid-cols-3">
              {menu.map(({ label, description, icon: Icon, onPick }) => (
                <button key={label} type="button" onClick={onPick} className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left shadow-sm transition-colors hover:border-indigo-300 hover:bg-indigo-50">
                  {Icon && <span className="rounded-lg bg-indigo-50 p-2 text-indigo-600"><Icon size={18} /></span>}
                  <span>
                    <span className="block text-sm font-semibold">{label}</span>
                    <span className="block text-xs text-slate-500">{description}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-2 pl-10">
            {chips.map((choice) => (
              <button
                key={choice.label}
                type="button"
                onClick={choice.onPick}
                className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${choice.primary ? 'border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700' : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 hover:text-indigo-700'}`}
              >
                {choice.label}
              </button>
            ))}
          </div>
          <div ref={bottom} />
        </div>
      </div>

      <form onSubmit={submitSearch} className="flex items-center gap-2 border-t border-slate-200 p-3">
        <Search size={18} className="text-slate-400" />
        <input
          ref={input}
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          disabled={!searching}
          maxLength={60}
          placeholder={searching ? 'Registration number or name' : 'Choose an option above'}
          aria-label="Registration number or name"
          className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-indigo-400 focus:outline-none disabled:bg-slate-50"
        />
        <button type="submit" disabled={!searching || term.trim().length < 2} className="flex items-center gap-1 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-40">
          <Send size={14} /> Search
        </button>
      </form>
    </div>
  );
};

export default StudentAgent;
