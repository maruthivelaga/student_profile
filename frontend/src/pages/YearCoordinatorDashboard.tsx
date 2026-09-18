import React, { useState, useEffect, useRef } from 'react';
import { useSelector } from 'react-redux';
import type { RootState } from '../store';
import PageSkeleton from '../components/PageSkeleton';
import {
  FileSpreadsheet,
  RefreshCw,
  Users,
  CheckSquare,
  Trophy,
  AlertTriangle,
  Search as SearchIcon,
  ChevronDown,
  Filter,
  Shield
} from 'lucide-react';
import { apiFetch } from '../utils/api';
import CounsellorAdminDuplicateDashboard from './CounsellorAdminDuplicateDashboard';

export const YearCoordinatorDashboard: React.FC = () => {
  const { user } = useSelector((state: RootState) => state.auth);

  const assignedYear = (user as any)?.assignedYear || 2;
  const [coordSections, setCoordSections] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'tracker' | 'adminView'>('tracker');
  const [isSectionDropdownOpen, setIsSectionDropdownOpen] = useState<boolean>(false);
  const [coordFilterTab, setCoordFilterTab] = useState<'all' | 'zero' | 'one' | 'multi'>('all');
  const [coordSearch, setCoordSearch] = useState<string>('');
  const [coordData, setCoordData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close section dropdown on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsSectionDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      if (coordSections.length > 0) params.append('section', coordSections.join(','));
      const res = await apiFetch(`/analytics/year-coordinator?${params.toString()}`);
      setCoordData(res);
    } catch (err) {
      console.error('Failed to load Year Coordinator analytics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [assignedYear, coordSections]);

  const availableSections: string[] = coordData?.availableSections || [];

  const handleToggleSection = (sec: string) => {
    if (coordSections.includes(sec)) {
      setCoordSections(prev => prev.filter(s => s !== sec));
    } else {
      setCoordSections(prev => [...prev, sec]);
    }
  };

  const handleSelectAllSections = () => {
    if (coordSections.length === availableSections.length) {
      setCoordSections([]);
    } else {
      setCoordSections([...availableSections]);
    }
  };

  const downloadCSV = () => {
    if (!coordData || !coordData.students || coordData.students.length === 0) return;

    const headers = [
      'S.No',
      'Roll Number',
      'Student Name',
      'Year',
      'Section',
      'Total Achievements Submitted',
      'Achievement Status Category',
      'Contact Number',
      'Department',
      'Branch'
    ];

    const rows = coordData.students.map((st: any, idx: number) => {
      let achStatus = '0 Achievements Uploaded';
      if (st.totalAchievements === 1) achStatus = '1 Achievement Submitted';
      else if (st.totalAchievements >= 2) achStatus = `${st.totalAchievements} Achievements Submitted`;

      return [
        idx + 1,
        `"${st.rollNumber}"`,
        `"${st.name}"`,
        st.year,
        `"${st.section}"`,
        st.totalAchievements,
        `"${achStatus}"`,
        `"${st.contactNumber}"`,
        `"${st.department}"`,
        `"${st.branch}"`
      ];
    });

    const secLabel = coordSections.length > 0 ? coordSections.join('-') : 'All';
    const csvContent = [headers.join(','), ...rows.map((r: any) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Year_${coordData.targetYear || assignedYear}_Section_${secLabel}_Coordinator_Report.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getFilteredStudents = () => {
    if (!coordData || !coordData.students) return [];

    return coordData.students.filter((st: any) => {
      if (coordFilterTab === 'zero' && st.totalAchievements !== 0) return false;
      if (coordFilterTab === 'one' && st.totalAchievements !== 1) return false;
      if (coordFilterTab === 'multi' && st.totalAchievements < 2) return false;

      if (coordSearch.trim()) {
        const query = coordSearch.toLowerCase().trim();
        const matchRoll = st.rollNumber.toLowerCase().includes(query);
        const matchName = st.name.toLowerCase().includes(query);
        const matchSec = String(st.section).toLowerCase().includes(query);
        if (!matchRoll && !matchName && !matchSec) return false;
      }

      return true;
    });
  };

  const filteredStudents = getFilteredStudents();

  if (loading && !coordData) {
    return <PageSkeleton />;
  }

  const summary = coordData?.summary || {};

  const getSectionDisplayText = () => {
    if (coordSections.length === 0 || coordSections.length === availableSections.length) {
      return 'All Sections';
    }
    if (coordSections.length === 1) {
      return `Section ${coordSections[0]}`;
    }
    return `${coordSections.length} Sections Selected`;
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Year Coordinator Banner */}
      <div className="bg-gradient-to-r from-blue-950 via-indigo-900 to-slate-900 text-white p-6 rounded-2xl shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="bg-amber-400 text-slate-950 font-black text-xs px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              Year {coordData?.targetYear || assignedYear} Coordinator
            </span>
            {(user as any)?.empCode && (
              <span className="bg-white/10 text-white text-xs px-2.5 py-0.5 rounded-full font-mono">
                Emp Code: {(user as any).empCode}
              </span>
            )}
          </div>
          <h1 className="text-xl md:text-2xl font-black text-white tracking-tight">
            Year {coordData?.targetYear || assignedYear} Student Portal
          </h1>
          <p className="text-xs md:text-sm text-slate-300 mt-1">
            Comprehensive section analytics, achievement submission tracking (0, 1, 2+), and reporting.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {/* Section Filter Dropdown */}
          <div className="relative flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-xl border border-white/20" ref={dropdownRef}>
            <span className="text-xs font-bold text-slate-200 uppercase flex items-center gap-1">
              <Filter className="h-3.5 w-3.5 text-amber-400" /> Section:
            </span>
            
            <button
              type="button"
              onClick={() => setIsSectionDropdownOpen(!isSectionDropdownOpen)}
              className="bg-slate-900 text-white text-xs font-bold rounded-lg px-3 py-1 border border-white/20 flex items-center gap-2 focus:ring-2 focus:ring-amber-400 hover:bg-slate-800 transition-colors"
            >
              <span>{getSectionDisplayText()}</span>
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isSectionDropdownOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Dropdown Menu */}
            {isSectionDropdownOpen && (
              <div className="absolute right-0 top-full mt-2 w-56 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl z-50 p-2 text-white animate-in fade-in zoom-in-95 duration-150">
                <div className="flex items-center justify-between px-2 py-1.5 border-b border-slate-800 mb-1">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Select Sections</span>
                  {coordSections.length > 0 && (
                    <button
                      onClick={() => setCoordSections([])}
                      className="text-[10px] text-amber-400 hover:underline font-bold"
                    >
                      Clear All
                    </button>
                  )}
                </div>

                {/* Select All Option */}
                <label className="flex items-center gap-2.5 px-2.5 py-1.5 hover:bg-slate-800 rounded-lg cursor-pointer text-xs font-bold text-amber-300 transition-colors">
                  <input
                    type="checkbox"
                    checked={availableSections.length > 0 && (coordSections.length === availableSections.length || coordSections.length === 0)}
                    onChange={handleSelectAllSections}
                    className="w-4 h-4 rounded text-amber-500 focus:ring-amber-400 bg-slate-800 border-slate-600 cursor-pointer accent-amber-500"
                  />
                  <span>All Sections</span>
                </label>

                <div className="border-t border-slate-800 my-1"></div>

                {/* Section List */}
                <div className="max-h-48 overflow-y-auto space-y-0.5 custom-scrollbar pr-1">
                  {availableSections.length > 0 ? (
                    availableSections.map((sec: string) => {
                      const isChecked = coordSections.includes(sec);
                      return (
                        <label
                          key={sec}
                          className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg cursor-pointer text-xs font-semibold transition-colors ${
                            isChecked ? 'bg-indigo-950/80 text-white border border-indigo-500/30' : 'text-slate-300 hover:bg-slate-800/80'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => handleToggleSection(sec)}
                            className="w-4 h-4 rounded text-indigo-500 focus:ring-indigo-400 bg-slate-800 border-slate-600 cursor-pointer accent-indigo-500"
                          />
                          <span>Section {sec}</span>
                        </label>
                      );
                    })
                  ) : (
                    <div className="text-center py-2 text-xs text-slate-400 font-medium">
                      No sections available
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Download CSV Button */}
          <button
            onClick={downloadCSV}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-lg transition-all active:scale-95"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Download CSV Report
          </button>

          <button
            onClick={loadData}
            className="p-2.5 bg-white/10 hover:bg-white/20 rounded-xl text-white transition-all border border-white/20"
            title="Refresh Data"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-700/50 gap-2 flex-wrap">
        <button
          onClick={() => setActiveTab('tracker')}
          className={`pb-3 px-3 text-xs font-bold tracking-wide border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'tracker' ? 'border-primary text-primary' : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Users className="h-4 w-4" /> Section Submissions Tracker
        </button>
        <button
          onClick={() => setActiveTab('adminView')}
          className={`pb-3 px-3 text-xs font-bold tracking-wide border-b-2 transition-all flex items-center gap-2 cursor-pointer ${
            activeTab === 'adminView' ? 'border-amber-500 text-amber-400' : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Shield className="h-4 w-4 text-amber-400" /> Admin Dashboard (View-Only)
        </button>
      </div>

      {activeTab === 'adminView' ? (
        <div className="space-y-6 animate-fadeIn">
          <CounsellorAdminDuplicateDashboard />
        </div>
      ) : (
        <>
          {/* Summary KPI Cards Grid (4 Cards - Profile Completion removed per user request) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {/* Total Assigned Students */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Assigned Students</span>
            <p className="text-2xl font-black text-slate-900">{summary.totalStudents || 0}</p>
          </div>
          <div className="bg-blue-100 text-blue-700 p-3 rounded-xl">
            <Users className="h-5 w-5" />
          </div>
        </div>

        {/* 0 Achievements Uploaded */}
        <div className="bg-gradient-to-br from-rose-50 to-white p-4 rounded-xl border border-rose-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-rose-700 uppercase tracking-wider block">0 Achievements Uploaded</span>
            <p className="text-2xl font-black text-rose-700">{summary.zeroAchievementCount || 0}</p>
          </div>
          <div className="bg-rose-100 text-rose-700 p-3 rounded-xl">
            <AlertTriangle className="h-5 w-5" />
          </div>
        </div>

        {/* 1 Achievement Uploaded */}
        <div className="bg-gradient-to-br from-amber-50 to-white p-4 rounded-xl border border-amber-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider block">1 Achievement Uploaded</span>
            <p className="text-2xl font-black text-amber-700">{summary.oneAchievementCount || 0}</p>
          </div>
          <div className="bg-amber-100 text-amber-700 p-3 rounded-xl">
            <CheckSquare className="h-5 w-5" />
          </div>
        </div>

        {/* 2+ Achievements Uploaded */}
        <div className="bg-gradient-to-br from-emerald-50 to-white p-4 rounded-xl border border-emerald-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider block">2+ Achievements Uploaded</span>
            <p className="text-2xl font-black text-emerald-700">{summary.multiAchievementCount || 0}</p>
          </div>
          <div className="bg-emerald-100 text-emerald-700 p-3 rounded-xl">
            <Trophy className="h-5 w-5" />
          </div>
        </div>
      </div>

      {/* Student Table & Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-100 pb-4">
          {/* Categorization Tabs */}
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: `All Students (${summary.totalStudents || 0})` },
              { id: 'zero', label: `🔴 0 Achievements (${summary.zeroAchievementCount || 0})` },
              { id: 'one', label: `🟡 1 Achievement (${summary.oneAchievementCount || 0})` },
              { id: 'multi', label: `🟢 2+ Achievements (${summary.multiAchievementCount || 0})` },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setCoordFilterTab(tab.id as any)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  coordFilterTab === tab.id
                    ? 'bg-slate-900 text-white shadow-md'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search Bar */}
          <div className="w-full md:w-64 relative">
            <SearchIcon className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by Roll No or Name..."
              value={coordSearch}
              onChange={(e) => setCoordSearch(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-slate-600 font-bold uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">S.No</th>
                <th className="py-3 px-4">Roll Number</th>
                <th className="py-3 px-4">Student Name</th>
                <th className="py-3 px-4">Section</th>
                <th className="py-3 px-4">Achievements Uploaded</th>
                <th className="py-3 px-4">Contact Number</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredStudents.length > 0 ? (
                filteredStudents.map((st: any, idx: number) => (
                  <tr key={st.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-400">{idx + 1}</td>
                    <td className="py-3 px-4 font-mono font-bold text-slate-900">{st.rollNumber}</td>
                    <td className="py-3 px-4 font-bold text-slate-800">{st.name}</td>
                    <td className="py-3 px-4">
                      <span className="bg-slate-100 text-slate-700 font-extrabold px-2.5 py-0.5 rounded text-[11px]">
                        Sec {st.section}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      {st.totalAchievements === 0 ? (
                        <span className="bg-rose-100 text-rose-700 font-extrabold px-2.5 py-1 rounded-full text-[11px] inline-flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" /> 0 Achievements
                        </span>
                      ) : st.totalAchievements === 1 ? (
                        <span className="bg-amber-100 text-amber-700 font-extrabold px-2.5 py-1 rounded-full text-[11px] inline-flex items-center gap-1">
                          <CheckSquare className="h-3 w-3" /> 1 Achievement
                        </span>
                      ) : (
                        <span className="bg-emerald-100 text-emerald-700 font-extrabold px-2.5 py-1 rounded-full text-[11px] inline-flex items-center gap-1">
                          <Trophy className="h-3 w-3" /> {st.totalAchievements} Achievements
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">{st.contactNumber}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="text-center py-8 text-slate-400 font-semibold">
                    No students match the selected filter or search query.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}
    </div>
  );
};

export default YearCoordinatorDashboard;
