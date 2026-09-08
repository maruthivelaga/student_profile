import React, { useState, useEffect, useRef } from 'react';
import PageSkeleton from '../components/PageSkeleton';
import {
  FileSpreadsheet,
  RefreshCw,
  Users,
  CheckSquare,
  Trophy,
  AlertTriangle,
  Search as SearchIcon,
  BarChart3,
  ChevronDown,
  Filter
} from 'lucide-react';
import { apiFetch } from '../utils/api';

export const StudentAchievementMonitor: React.FC = () => {
  const [selectedYear, setSelectedYear] = useState<string>('ALL');
  const [selectedSections, setSelectedSections] = useState<string[]>([]);
  const [isSectionDropdownOpen, setIsSectionDropdownOpen] = useState<boolean>(false);
  const [filterTab, setFilterTab] = useState<'all' | 'zero' | 'one' | 'multi'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [monitorData, setMonitorData] = useState<any>(null);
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
      if (selectedYear && selectedYear !== 'ALL') params.append('year', selectedYear);
      if (selectedSections.length > 0) params.append('section', selectedSections.join(','));

      const res = await apiFetch(`/analytics/year-coordinator?${params.toString()}`);
      setMonitorData(res);
    } catch (err) {
      console.error('Failed to load achievement monitor analytics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedYear, selectedSections]);

  const availableSections: string[] = monitorData?.availableSections || [];

  const handleToggleSection = (sec: string) => {
    if (selectedSections.includes(sec)) {
      setSelectedSections(prev => prev.filter(s => s !== sec));
    } else {
      setSelectedSections(prev => [...prev, sec]);
    }
  };

  const handleSelectAllSections = () => {
    if (selectedSections.length === availableSections.length) {
      setSelectedSections([]);
    } else {
      setSelectedSections([...availableSections]);
    }
  };

  const downloadCSV = () => {
    if (!monitorData || !monitorData.students || monitorData.students.length === 0) return;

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

    const rows = monitorData.students.map((st: any, idx: number) => {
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

    const secLabel = selectedSections.length > 0 ? selectedSections.join('-') : 'ALL';
    const csvContent = [headers.join(','), ...rows.map((r: any) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Achievement_Monitor_Year_${selectedYear}_Section_${secLabel}_Report.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const getFilteredStudents = () => {
    if (!monitorData || !monitorData.students) return [];

    return monitorData.students.filter((st: any) => {
      if (filterTab === 'zero' && st.totalAchievements !== 0) return false;
      if (filterTab === 'one' && st.totalAchievements !== 1) return false;
      if (filterTab === 'multi' && st.totalAchievements < 2) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchRoll = st.rollNumber.toLowerCase().includes(q);
        const matchName = st.name.toLowerCase().includes(q);
        const matchSec = String(st.section).toLowerCase().includes(q);
        if (!matchRoll && !matchName && !matchSec) return false;
      }

      return true;
    });
  };

  const filteredStudents = getFilteredStudents();

  if (loading && !monitorData) {
    return <PageSkeleton />;
  }

  const summary = monitorData?.summary || {};

  const getSectionDisplayText = () => {
    if (selectedSections.length === 0 || selectedSections.length === availableSections.length) {
      return 'All Sections';
    }
    if (selectedSections.length === 1) {
      return `Section ${selectedSections[0]}`;
    }
    return `${selectedSections.length} Sections Selected`;
  };

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-900 text-white p-6 rounded-2xl shadow-xl flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="bg-amber-400 text-slate-950 font-black text-xs px-3 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1">
              <BarChart3 className="h-3.5 w-3.5" /> All-Year Achievement Monitor
            </span>
          </div>
          <h1 className="text-xl md:text-2xl font-black text-white tracking-tight">
            Year & Section Achievement Monitor
          </h1>
          <p className="text-xs md:text-sm text-slate-300 mt-1">
            Cross-year analytics, section level breakdowns (0, 1, 2+ submissions), and CSV export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {/* Year Filter */}
          <div className="flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-xl border border-white/20">
            <span className="text-xs font-bold text-slate-200 uppercase">Year:</span>
            <select
              value={selectedYear}
              onChange={(e) => {
                setSelectedYear(e.target.value);
                setSelectedSections([]);
              }}
              className="bg-slate-900 text-white text-xs font-bold rounded-lg px-2.5 py-1 border border-white/20 outline-none focus:ring-2 focus:ring-amber-400"
            >
              <option value="ALL">All Years</option>
              <option value="1">1st Year</option>
              <option value="2">2nd Year</option>
              <option value="3">3rd Year</option>
              <option value="4">4th Year</option>
            </select>
          </div>

          {/* Section Multi-Select Filter */}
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
                  {selectedSections.length > 0 && (
                    <button
                      onClick={() => setSelectedSections([])}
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
                    checked={availableSections.length > 0 && (selectedSections.length === availableSections.length || selectedSections.length === 0)}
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
                      const isChecked = selectedSections.includes(sec);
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

          {/* Export Button */}
          <button
            onClick={downloadCSV}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs px-4 py-2.5 rounded-xl shadow-lg transition-all active:scale-95"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Export CSV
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

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
        {/* Total Students */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Total Students</span>
            <p className="text-2xl font-black text-slate-900">{summary.totalStudents || 0}</p>
          </div>
          <div className="bg-blue-100 text-blue-700 p-3 rounded-xl">
            <Users className="h-5 w-5" />
          </div>
        </div>

        {/* 0 Achievements */}
        <div className="bg-gradient-to-br from-rose-50 to-white p-4 rounded-xl border border-rose-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-rose-700 uppercase tracking-wider block">0 Achievements Uploaded</span>
            <p className="text-2xl font-black text-rose-700">{summary.zeroAchievementCount || 0}</p>
          </div>
          <div className="bg-rose-100 text-rose-700 p-3 rounded-xl">
            <AlertTriangle className="h-5 w-5" />
          </div>
        </div>

        {/* 1 Achievement */}
        <div className="bg-gradient-to-br from-amber-50 to-white p-4 rounded-xl border border-amber-200 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider block">1 Achievement Uploaded</span>
            <p className="text-2xl font-black text-amber-700">{summary.oneAchievementCount || 0}</p>
          </div>
          <div className="bg-amber-100 text-amber-700 p-3 rounded-xl">
            <CheckSquare className="h-5 w-5" />
          </div>
        </div>

        {/* 2+ Achievements */}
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

      {/* Main Data Container */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 border-b border-slate-100 pb-4">
          {/* Tabs */}
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: `All Students (${summary.totalStudents || 0})` },
              { id: 'zero', label: `🔴 0 Achievements (${summary.zeroAchievementCount || 0})` },
              { id: 'one', label: `🟡 1 Achievement (${summary.oneAchievementCount || 0})` },
              { id: 'multi', label: `🟢 2+ Achievements (${summary.multiAchievementCount || 0})` },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setFilterTab(tab.id as any)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  filterTab === tab.id
                    ? 'bg-slate-900 text-white shadow-md'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search Box */}
          <div className="w-full md:w-64 relative">
            <SearchIcon className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by Roll No or Name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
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
                <th className="py-3 px-4">Year / Section</th>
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
                        Year {st.year} | Sec {st.section}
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
                    No students match the selected filters or search query.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default StudentAchievementMonitor;
