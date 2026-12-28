// Guided Student Information Agent, served on its own /agent route.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Bot, Building2, CalendarCheck, GraduationCap, RotateCcw, Search, Send, UserRound, Users } from 'lucide-react';
import { DataTable, loadAgent, type Report } from '../components/AgentReport';
import { GroupFilters, SectionPicker, type Context, type Filters, type Grouping } from '../components/AgentPanels';
import type { StudentSection } from '../components/studentSections';
import type { RootState } from '../store';

type Target = 'any' | 'marks' | 'attendance';
type Student = Record<string, any>;
// The dropdown question currently waiting for an answer.
type Panel = { kind: 'filters'; grouping: Grouping; initial: Filters } | { kind: 'section'; student: Student } | null;

interface Choice { label: string; onPick: () => void; primary?: boolean; description?: string; icon?: React.ComponentType<{ size?: number }> }
interface Message { id: number; from: 'agent' | 'user'; text?: string; report?: Report }

const STUDENT_PROMPTS: Record<Target, string> = {
  any: 'Which student do you need?',
  marks: 'Whose marks would you like to see?',
  attendance: 'Whose attendance would you like to see?',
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
  // What the current student search is for.
  const target = useRef<Target>('any');
  const [panel, setPanel] = useState<Panel>(null);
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
  }, [messages, choices, panel, busy]);

  useEffect(() => {
    if (searching) input.current?.focus();
  }, [searching]);

  /** Runs a request and, if it fails, offers to retry it. */
  async function request<T>(task: () => Promise<T>, onDone: (result: T) => void) {
    const started = conversation.current;
    setChoices([]);
    setPanel(null);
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
    setPanel(null);
    say('agent', { text: 'What would you like to do?' });
    const student = (view: Target, label: string, description: string, icon: Choice['icon']): Choice => ({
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
        askFilters(by);
      },
    });
    setChoices([
      student('any', 'Individual student', 'Dashboard and profile of one student', UserRound),
      student('marks', 'Student marks', 'Semester and subject marks', GraduationCap),
      student('attendance', 'Student attendance', 'Semester and subject attendance', CalendarCheck),
      group('department', 'Department-wise data', 'Results for a whole department', Building2),
      group('section', 'Section-wise data', 'Results for one section', Users),
    ]);
  }

  function start(resume = false) {
    conversation.current += 1;
    if (!resume) {
      savedChat = { userId, messages: [] };
      setMessages([]);
    }
    setChoices([]);
    setPanel(null);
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

  function askFilters(grouping: Grouping, initial: Filters = {}) {
    say('agent', { text: `Choose what to show ${grouping === 'department' ? 'for the department' : 'for the section'}.` });
    setSearching(false);
    setPanel({ kind: 'filters', grouping, initial });
    setChoices([{ label: 'Main menu', onPick: mainMenu }]);
  }

  function showReport(grouping: Grouping, filters: Filters) {
    const query = new URLSearchParams(filters as Record<string, string>);
    request<Report>(() => loadAgent(`/report?${query}`), (report) => {
      say('agent', { report });
      say('agent', { text: 'What next? You can also select a registration number to open that student.' });
      setChoices([
        { label: 'Change selection', primary: true, onPick: () => askFilters(grouping, filters) },
        { label: 'Main menu', onPick: mainMenu },
      ]);
    });
  }

  function startSearch(view: Target) {
    target.current = view;
    say('agent', { text: `${STUDENT_PROMPTS[view]} Enter a registration number or name.` });
    setTerm('');
    setPanel(null);
    setSearching(true);
    setChoices([{ label: 'Main menu', onPick: mainMenu }]);
  }

  function openStudent(student: Student, section: StudentSection) {
    navigate(`/agent/students/${encodeURIComponent(student.id)}?section=${section}`);
  }

  function selectStudent(student: Student) {
    say('user', { text: `${student.name} (${student.rollNumber})` });
    setSearching(false);
    if (target.current !== 'any') {
      say('agent', { text: `Opening the ${target.current} of ${student.name}.` });
      openStudent(student, target.current);
      return;
    }
    say('agent', { text: `Which section of ${student.name}'s record would you like to open?` });
    setPanel({ kind: 'section', student });
    setChoices([
      { label: 'Find another student', onPick: () => startSearch('any') },
      { label: 'Main menu', onPick: mainMenu },
    ]);
  }

  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    const query = term.trim();
    if (!searching || query.length < 2) return;
    say('user', { text: query });
    request<{ matches: any[]; truncated: boolean }>(() => loadAgent(`/students?q=${encodeURIComponent(query)}`), ({ matches, truncated }) => {
      if (matches.length === 1) {
        selectStudent(matches[0]);
        return;
      }
      if (!matches.length) {
        say('agent', { text: `No student matching "${query}" was found among the students you can access.` });
        startSearch(target.current);
        return;
      }
      say('agent', { text: truncated ? 'Showing the first 20 matches. Choose one, or search again with more characters.' : 'Which student do you mean?' });
      setSearching(true);
      setChoices([
        ...matches.map((s) => ({ label: `${s.name} | ${s.rollNumber} | ${s.department} Y${s.year}-${s.section}`, onPick: () => selectStudent(s) })),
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
                {message.report ? <ReportView report={message.report} onStudent={(row) => openStudent(row, 'dashboard')} /> : message.text}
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
          {panel && context.current && (
            <div className="pl-10">
              {panel.kind === 'filters' ? (
                <GroupFilters
                  context={context.current}
                  grouping={panel.grouping}
                  initial={panel.initial}
                  onSubmit={(filters, labels) => {
                    say('user', { text: labels });
                    showReport(panel.grouping, filters);
                  }}
                />
              ) : (
                <SectionPicker
                  key={panel.student.id}
                  onOpen={(section, label) => {
                    say('user', { text: label });
                    openStudent(panel.student, section);
                  }}
                />
              )}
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
