// Report types, table and data loader shared by the Student Information Agent pages.
import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { apiFetch } from '../utils/api';

export interface Column { key: string; label: string }
export interface TableData { title: string; columns: Column[]; rows: Record<string, any>[] }
export interface Report {
  title: string;
  note?: string;
  summary: { label: string; value: string | number }[];
  highlights: string[];
  tables: TableData[];
}
const PAGE_SIZE = 10;

export const loadAgent = (endpoint: string) => apiFetch(`/agent${endpoint}`, { cache: 'no-store', isBackground: true });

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

export const DataTable: React.FC<{ table: TableData; onStudent: (row: Record<string, any>) => void }> = ({ table, onStudent }) => {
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
          <thead className="bg-slate-50 text-slate-600">
            <tr>{table.columns.map((c) => <th key={c.key} className="whitespace-nowrap px-3 py-2 font-semibold">{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {table.rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((row, index) => (
              <tr key={index} className="border-t hover:bg-slate-50">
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
