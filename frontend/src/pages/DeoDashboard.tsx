import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, UploadCloud } from 'lucide-react';
import { useSelector } from 'react-redux';
import type { RootState } from '../store';
import { apiFetch } from '../utils/api';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/student_profile/mad';

const DeoDashboard: React.FC = () => {
  const accessToken = useSelector((state: RootState) => state.auth.accessToken);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; success: boolean } | null>(null);
  const [counts, setCounts] = useState<{ students: number; attendance: number; academicSemesters: number } | null>(null);

  const downloadTemplate = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`${API_BASE_URL}/academics/deo/template`, {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      });
      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}));
        throw new Error(errorBody.message || 'Unable to download the Excel template.');
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = 'deo-student-data-template.xlsx';
      link.click();
      URL.revokeObjectURL(objectUrl);
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Unable to download the template.', success: false });
    } finally {
      setBusy(false);
    }
  };

  const uploadWorkbook = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file) {
      setMessage({ text: 'Select a completed Excel workbook first.', success: false });
      return;
    }
    const form = event.currentTarget;
    const formData = new FormData();
    formData.append('workbook', file);
    setBusy(true);
    setMessage(null);
    setCounts(null);
    try {
      const result = await apiFetch('/academics/deo/upload', {
        method: 'POST',
        bodyData: formData,
        isMultipart: true,
      });
      setMessage({ text: result.message, success: true });
      setCounts(result.counts);
      setFile(null);
      form.reset();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Unable to upload the workbook.', success: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <section className="rounded-2xl border border-border bg-white p-6 shadow-sm sm:p-8">
        <div className="flex items-start gap-4">
          <div className="rounded-xl border border-primary/20 bg-primary/10 p-3 text-primary">
            <FileSpreadsheet className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-primary">Data Entry Officer</p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">Student Data Upload</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              Download the approved workbook, enter student details, attendance and semester marks in their respective sheets, then upload it.
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-border bg-white p-6 shadow-sm">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Download className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900">1. Download template</h2>
          <p className="mt-2 min-h-12 text-sm text-slate-600">Use the provided sheet names and column headers. The Instructions sheet describes each data section.</p>
          <button
            type="button"
            onClick={downloadTemplate}
            disabled={busy}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-primary/90 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Download Excel Template
          </button>
        </div>

        <form onSubmit={uploadWorkbook} className="rounded-2xl border border-border bg-white p-6 shadow-sm">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <UploadCloud className="h-5 w-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900">2. Upload completed workbook</h2>
          <p className="mt-2 min-h-12 text-sm text-slate-600">Existing student records are matched by roll number. Validation errors prevent the entire workbook from being applied.</p>
          <input
            type="file"
            accept=".xlsx,.xls"
            onChange={event => setFile(event.target.files?.[0] || null)}
            className="mt-4 block w-full cursor-pointer rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-600 file:mr-4 file:border-0 file:bg-slate-100 file:px-4 file:py-2.5 file:text-sm file:font-semibold file:text-slate-700"
          />
          <button
            type="submit"
            disabled={busy || !file}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <UploadCloud className="h-4 w-4" /> {busy ? 'Processing…' : 'Upload Workbook'}
          </button>
        </form>
      </section>

      {message && (
        <section className={`flex items-start gap-3 rounded-xl border p-4 ${message.success ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`} role="status">
          {message.success ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" /> : <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />}
          <div>
            <p className="text-sm font-semibold">{message.text}</p>
            {counts && (
              <p className="mt-1 text-xs">
                Student records: {counts.students} · Attendance rows: {counts.attendance} · Semester marks records: {counts.academicSemesters}
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  );
};

export default DeoDashboard;
