// The Agent's summary of the open section. It floats above the student's page so that it
// stays visible when the page scrolls to a card or opens the achievements window.
import React, { useEffect, useState } from 'react';
import { Bot, ChevronDown, ChevronUp } from 'lucide-react';
import { loadAgent } from './AgentReport';
import { STUDENT_SECTIONS, type StudentSection } from './studentSections';

interface Summary { source: 'ai' | 'records'; lines: string[] }

export const AgentSectionSummary: React.FC<{ studentId: string; section: StudentSection }> = ({ studentId, section }) => {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(true);
  const label = STUDENT_SECTIONS.find((s) => s.key === section)?.label;

  useEffect(() => {
    let current = true;
    loadAgent(`/students/${studentId}/summary?section=${section}`)
      .then((result) => current && setSummary(result))
      .catch((failure: Error) => current && setError(failure.message || 'The summary could not be loaded.'));
    return () => {
      current = false;
    };
  }, [studentId, section]);

  return (
    <aside aria-label="Agent summary" className="fixed bottom-4 right-4 z-[60] w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-indigo-200 bg-white text-slate-800 shadow-xl">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-2 bg-indigo-600 px-4 py-2 text-left text-sm font-semibold text-white">
        <Bot size={16} />
        <span className="flex-1">{summary?.source === 'ai' ? 'AI summary' : 'Summary'}: {label}</span>
        {open ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
      </button>
      {open && (
        <div aria-live="polite" className="max-h-[35vh] overflow-y-auto px-4 py-3 text-sm">
          {error && <p className="text-rose-700">{error}</p>}
          {!error && !summary && <p className="animate-pulse text-slate-500">Summarizing…</p>}
          {summary && summary.lines.map((line, index) => <p key={index} className="mb-1.5">{line}</p>)}
          {summary && <p className="mt-2 text-[11px] text-slate-400">{summary.source === 'ai' ? 'Written by AI from this student’s records. Check important figures against the page.' : 'Generated from this student’s records.'} Covers all years.</p>}
        </div>
      )}
    </aside>
  );
};

export default AgentSectionSummary;
