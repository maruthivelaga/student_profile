// Guided Student Information Agent, served on its own /agent route.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Bot, Download, RotateCcw, Search, Send } from 'lucide-react';
import { apiFetch } from '../utils/api';

type Category = 'details' | 'attendance' | 'marks' | 'performance';
type Step = 'category' | 'academicYear' | 'year' | 'semester' | 'department' | 'section';
type Selection = Partial<Record<Step, string>>;

interface Column { key: string; label: string }
interface TableData { title: string; columns: Column[]; rows: Record<string, any>[] }
interface Report {
  title: string;
  note?: string;
  summary: { label: string; value: string | number }[];
  highlights: string[];
  tables: TableData[];
}
interface Context {
  scopeLabel: string;
  studentCount: number;
  academicYears: { value: number; label: string; years: number[] }[];
}
interface Choice { label: string; onPick: () => void; primary?: boolean }
interface Message { id: number; from: 'agent' | 'user'; text?: string; report?: Report }

const CATEGORY_LABELS: Record<Category, string> = {
  details: 'Student Details',
  attendance: 'Attendance',
  marks: 'Marks',
  performance: 'Academic Performance',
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
const PAGE_SIZE = 10;

const load = (endpoint: string) => apiFetch(`/agent${endpoint}`, { cache: 'no-store', isBackground: true });

const downloadCsv = (table: TableData) => {
  const cell = (value: unknown) => {
    let out = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(out) && out !== '-') out = `'${out}`; // stop spreadsheet formula injection
    return `"${out.replace(/"/g, '""')}"`;
  };
  const lines = [table.columns.map((c) => cell(c.label)), ...table.rows.map((row) => table.columns.map((c) => cell(row[c.key])))];
  const url = URL.createObjectURL(new Blob(['\ufeff' + lines.map((l) => l.join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${table.title.replace(/[^a-z0-9]+/gi, '_')}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
};

const DataTable: React.FC<{ table: TableData; onStudent: (row: Record<string, any>) => void }> = ({ table, onStudent }) => {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(table.rows.length / PAGE_SIZE));
  return (
    <div className="mt-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold">{table.title} ({table.rows.length})</h3>
        <button type="button" onClick={() => downloadCsv(table)} className="flex items-center gap-1 text-xs font-medium text-primary hover:underline">
          <Download size={14} /> CSV
        </button>
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-left text-xs">
          <thead className="bg-muted">
            <tr>{table.columns.map((c) => <th key={c.key} className="whitespace-nowrap px-3 py-2 font-semibold">{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {table.rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((row, index) => (
              <tr key={index} className="border-t">
                {table.columns.map((c) => (
                  <td key={c.key} className="px-3 py-2 align-top">
                    {c.key === 'rollNumber' && row.id ? (
                      <button type="button" onClick={() => onStudent(row)} className="font-medium text-primary hover:underline">{row[c.key]}</button>
                    ) : (
                      row[c.key]
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="mt-2 flex items-center justify-end gap-3 text-xs">
          <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} className="disabled:opacity-40">Previous</button>
          <span className="text-muted-foreground">Page {page + 1} of {pages}</span>
          <button type="button" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} className="disabled:opacity-40">Next</button>
        </div>
      )}
    </div>
  );
};

const ReportView: React.FC<{ report: Report; onStudent: (row: Record<string, any>) => void }> = ({ report, onStudent }) => (
  <div>
    <p className="font-semibold">{report.title}</p>
    {report.note && <p className="mt-1 text-xs text-muted-foreground">{report.note}</p>}
    <div className="mt-3 flex flex-wrap gap-2">
      {report.summary.map((item) => (
        <div key={item.label} className="rounded-lg border bg-background px-3 py-2">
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
  const [messages, setMessages] = useState<Message[]>([]);
  const [choices, setChoices] = useState<Choice[]>([]);
  const [searching, setSearching] = useState(false);
  const [term, setTerm] = useState('');
  const [busy, setBusy] = useState(false);
  const nextId = useRef(0);
  // Bumped on restart so that replies to an abandoned conversation are dropped.
  const conversation = useRef(0);
  const context = useRef<Context | null>(null);
  const bottom = useRef<HTMLDivElement>(null);

  const say = useCallback((from: Message['from'], content: { text?: string; report?: Report }) => {
    nextId.current += 1;
    const message = { id: nextId.current, from, ...content };
    setMessages((previous) => [...previous, message]);
  }, []);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, choices, busy]);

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
    say('agent', { text: 'What would you like to see?' });
    setChoices([
      ...(Object.keys(CATEGORY_LABELS) as Category[]).map((category) => ({
        label: CATEGORY_LABELS[category],
        onPick: () => {
          say('user', { text: CATEGORY_LABELS[category] });
          ask('academicYear', { category });
        },
      })),
      { label: 'Find an individual student', primary: true, onPick: startSearch },
    ]);
  }

  function start() {
    conversation.current += 1;
    setMessages([]);
    setChoices([]);
    setSearching(false);
    setBusy(false);
    request<Context>(() => load('/context'), (result) => {
      context.current = result;
      say('agent', { text: `Hello. I can look up ${result.scopeLabel} (${result.studentCount} ${result.studentCount === 1 ? 'student' : 'students'}). Pick an option to begin.` });
      mainMenu();
    });
  }

  useEffect(() => {
    start();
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
      if (next) ask(next, updated);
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
      request<any>(() => load(`/options?${query}`), (result) => {
        const items: { value: string; count: number }[] = step === 'department' ? result.departments : result.sections;
        if (!items.length) {
          offer('I found no students for that academic year and year. Go back and choose another.', []);
          return;
        }
        const all = step === 'department' ? 'All departments' : 'All sections';
        offer(`Which ${STEP_NAMES[step]}?`, [
          ...items.map((item) => {
            const label = step === 'section' ? `Section ${item.value}` : item.value;
            return { label: `${label} (${item.count})`, onPick: answer(item.value, label) };
          }),
          ...(items.length > 1 ? [{ label: all, onPick: answer('ALL', all) }] : []),
        ]);
      });
    }
  }

  function showReport(selection: Selection) {
    const query = new URLSearchParams(selection as Record<string, string>);
    request<Report>(() => load(`/report?${query}`), (report) => {
      say('agent', { report });
      say('agent', { text: 'What next? Select a registration number in a table to open that student.' });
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
        change('section'),
        change('semester'),
        change('academicYear'),
        { label: 'Find an individual student', onPick: startSearch },
        { label: 'Main menu', primary: true, onPick: mainMenu },
      ]);
    });
  }

  function startSearch() {
    say('agent', { text: "Enter the student's registration number or name." });
    setTerm('');
    setSearching(true);
    setChoices([{ label: 'Main menu', onPick: mainMenu }]);
  }

  function openStudent(student: Record<string, any>) {
    say('user', { text: `${student.name} (${student.rollNumber})` });
    request<Report>(() => load(`/students/${encodeURIComponent(student.id)}`), (report) => {
      say('agent', { report });
      say('agent', { text: 'What next?' });
      setChoices([
        { label: 'Find another student', primary: true, onPick: startSearch },
        { label: 'Main menu', onPick: mainMenu },
      ]);
    });
  }

  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    const query = term.trim();
    if (query.length < 2) return;
    say('user', { text: query });
    request<{ matches: any[]; truncated: boolean }>(() => load(`/students?q=${encodeURIComponent(query)}`), ({ matches, truncated }) => {
      if (matches.length === 1) {
        openStudent(matches[0]);
        return;
      }
      if (!matches.length) {
        say('agent', { text: `No student matching "${query}" was found among the students you can access.` });
        startSearch();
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

  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      <header className="flex items-center justify-between gap-3 border-b bg-card px-4 py-3">
        <div className="flex items-center gap-3">
          <Link to="/dashboard" aria-label="Back to dashboard" className="rounded-lg p-2 hover:bg-muted"><ArrowLeft size={18} /></Link>
          <Bot className="text-primary" />
          <h1 className="font-bold">Student Information Agent</h1>
        </div>
        <button type="button" onClick={start} className="flex items-center gap-2 rounded-lg border px-3 py-2 text-sm hover:bg-muted">
          <RotateCcw size={14} /> Start over
        </button>
      </header>

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 p-4" aria-live="polite">
          {messages.map((message) => (
            <div key={message.id} className={message.from === 'user' ? 'flex justify-end' : 'flex justify-start'}>
              <div
                className={
                  message.from === 'user'
                    ? 'max-w-[85%] rounded-2xl bg-primary px-4 py-2 text-sm text-primary-foreground'
                    : `rounded-2xl border bg-card px-4 py-3 text-sm ${message.report ? 'w-full min-w-0' : 'max-w-[85%]'}`
                }
              >
                {message.report ? <ReportView report={message.report} onStudent={openStudent} /> : message.text}
              </div>
            </div>
          ))}
          {busy && <div className="animate-pulse text-sm text-muted-foreground">Looking that up…</div>}
          <div className="flex flex-wrap gap-2">
            {choices.map((choice) => (
              <button
                key={choice.label}
                type="button"
                onClick={choice.onPick}
                className={`rounded-full border px-4 py-2 text-sm font-medium ${choice.primary ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:border-primary hover:text-primary'}`}
              >
                {choice.label}
              </button>
            ))}
          </div>
          <div ref={bottom} />
        </div>
      </main>

      {searching && (
        <form onSubmit={submitSearch} className="border-t bg-card p-3">
          <div className="mx-auto flex max-w-5xl items-center gap-2">
            <Search size={18} className="text-muted-foreground" />
            <input
              autoFocus
              value={term}
              onChange={(event) => setTerm(event.target.value)}
              maxLength={60}
              placeholder="Registration number or name"
              aria-label="Registration number or name"
              className="flex-1 rounded-lg border bg-background px-3 py-2 text-sm"
            />
            <button type="submit" disabled={term.trim().length < 2} className="flex items-center gap-1 rounded-lg bg-primary px-4 py-2 text-sm text-primary-foreground disabled:opacity-50">
              <Send size={14} /> Search
            </button>
          </div>
        </form>
      )}
    </div>
  );
};

export default StudentAgent;
