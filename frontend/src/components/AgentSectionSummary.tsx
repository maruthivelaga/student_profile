// The Agent's short summary, shown inside the section of the student's page that is open.
import React, { useEffect, useState } from 'react';
import { Bot } from 'lucide-react';
import { loadAgent } from './AgentReport';
import type { StudentSection } from './studentSections';

interface Summary { source: 'ai' | 'records'; lines: string[] }

export const AgentSectionSummary: React.FC<{ studentId: string; section: StudentSection }> = ({ studentId, section }) => {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState('');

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
    <div aria-live="polite" className="rounded-xl border-2 border-indigo-500 bg-indigo-50 px-4 py-3 text-base font-medium text-slate-900 shadow-lg shadow-indigo-500/20 ring-4 ring-indigo-100">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-indigo-700">
        <span className="flex items-center gap-1.5 rounded-full bg-indigo-600 px-3 py-1 text-white">
          <Bot size={14} /> {summary?.source === 'ai' ? 'AI Agent summary' : 'Agent summary'}
        </span>
        <span className="font-medium normal-case text-slate-500">· all years</span>
      </p>
      {error && <p className="text-rose-700">{error}</p>}
      {!error && !summary && <p className="animate-pulse text-slate-500">Summarizing…</p>}
      {summary && summary.lines.map((line, index) => <p key={index}>{line}</p>)}
    </div>
  );
};

export default AgentSectionSummary;
