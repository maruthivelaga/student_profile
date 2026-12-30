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
    <div aria-live="polite" className="rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm text-slate-700">
      <p className="mb-1 flex items-center gap-1.5 text-xs font-bold text-indigo-700">
        <Bot size={14} /> {summary?.source === 'ai' ? 'AI summary' : 'Summary'}
        <span className="font-medium text-slate-400">· all years</span>
      </p>
      {error && <p className="text-rose-700">{error}</p>}
      {!error && !summary && <p className="animate-pulse text-slate-500">Summarizing…</p>}
      {summary && summary.lines.map((line, index) => <p key={index}>{line}</p>)}
    </div>
  );
};

export default AgentSectionSummary;
