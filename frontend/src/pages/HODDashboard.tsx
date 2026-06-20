import React, { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ScatterChart, Scatter, ZAxis } from 'recharts';
import { Filter, Users, Award, GraduationCap, AlertTriangle } from 'lucide-react';
import { apiFetch } from '../utils/api';

export const HODDashboard: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  // Filters
  const [department, setDepartment] = useState('Computer Science & Engineering');
  const [year, setYear] = useState('');

  const loadHODData = async () => {
    try {
      setLoading(true);
      let query = `?department=${encodeURIComponent(department)}`;
      if (year) query += `&year=${year}`;

      const res = await apiFetch(`/analytics/hod/dashboard${query}`);
      setData(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHODData();
  }, [department, year]);

  if (loading && !data) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
      </div>
    );
  }

  const summary = data?.summary || {};
  const charts = data?.charts || {};

  // Formulate data for Year Distribution Chart
  const yearDistData = Object.keys(charts.studentCountByYear || {}).map(y => ({
    name: `${y} Year`,
    students: charts.studentCountByYear[y],
  }));

  // Formulate data for Performance Level Chart
  const perfData = [
    { name: 'Poor (<5.0)', count: charts.studentsOverPerformance?.poor || 0 },
    { name: 'Average (5.0-7.0)', count: charts.studentsOverPerformance?.average || 0 },
    { name: 'Good (7.0-8.5)', count: charts.studentsOverPerformance?.good || 0 },
    { name: 'Excellent (>=8.5)', count: charts.studentsOverPerformance?.excellent || 0 },
  ];

  // Formulate data for CGPA vs Attendance correlation Scatter plot
  const correlationData = (charts.cgpaVsAttendance || []).map((item: any) => ({
    x: item.attendance,
    y: item.cgpa,
    z: 1,
    rollNumber: item.rollNumber,
    name: item.name
  }));

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#0b1a50] text-white p-4 rounded-xl flex items-center justify-between shadow-md">
        <div className="flex items-center gap-3">
          <GraduationCap className="h-7 w-7 text-white" />
          <h1 className="text-base md:text-lg font-bold uppercase tracking-wider text-white">HOD Intelligence Panel</h1>
        </div>
        <p className="hidden md:block text-xs text-white/80 max-w-sm text-right">Department performance analytics, comparative metrics, and academic distribution.</p>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex flex-wrap gap-4 items-center justify-between">
        <div className="flex items-center gap-2">
          <Filter className="h-4.5 w-4.5 text-primary" />
          <span className="text-xs font-bold text-slate-700">Filters</span>
        </div>

        <div className="flex flex-wrap gap-3">
          <select
            value={department}
            onChange={(e) => setDepartment(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 border border-border rounded-lg text-xs text-slate-800 cursor-pointer focus:outline-none"
          >
            <option value="Computer Science & Engineering">Computer Science & Eng</option>
            <option value="Electronics & Communication Engineering">Electronics & Comm Eng</option>
            <option value="Information Technology">Information Technology</option>
          </select>

          <select
            value={year}
            onChange={(e) => setYear(e.target.value)}
            className="px-3 py-1.5 bg-slate-50 border border-border rounded-lg text-xs text-slate-800 cursor-pointer focus:outline-none"
          >
            <option value="">All Academic Years</option>
            <option value="1">1st Year</option>
            <option value="2">2nd Year</option>
            <option value="3">3rd Year</option>
            <option value="4">4th Year</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex h-32 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
        </div>
      ) : (
        <>
          {/* KPI Cards Grid */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="bg-white p-4 rounded-xl border border-blue-200 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-blue-755 uppercase tracking-wider block">Dept Students</span>
                <p className="text-xl font-extrabold text-slate-800 mt-2">{summary.totalStudents || 0}</p>
              </div>
              <div className="bg-blue-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                <Users className="h-4.5 w-4.5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-purple-200 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-purple-755 uppercase tracking-wider block">Average CGPA</span>
                <p className="text-xl font-extrabold text-slate-800 mt-2">{summary.avgCGPA || '0.00'}</p>
              </div>
              <div className="bg-purple-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                <GraduationCap className="h-4.5 w-4.5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-teal-200 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-teal-755 uppercase tracking-wider block">Average Attendance</span>
                <p className="text-xl font-extrabold text-slate-800 mt-2">{summary.avgAttendance || 0}%</p>
              </div>
              <div className="bg-teal-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                <Users className="h-4.5 w-4.5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-amber-200 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-amber-755 uppercase tracking-wider block">Achievements Logged</span>
                <p className="text-xl font-extrabold text-slate-800 mt-2">{summary.totalAchievements || 0}</p>
              </div>
              <div className="bg-amber-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                <Award className="h-4.5 w-4.5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-rose-200 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow col-span-2 md:col-span-1">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-rose-755 uppercase tracking-wider block">Active Backlogs</span>
                <p className="text-xl font-extrabold text-slate-800 mt-2">{summary.totalBacklogs || 0}</p>
              </div>
              <div className="bg-rose-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-4.5 w-4.5" />
              </div>
            </div>
          </div>

          {/* Charts Area */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Year Wise student count */}
            <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
              <h3 className="text-xs font-bold text-slate-850 mb-6 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-3">
                <Users className="h-4.5 w-4.5 text-primary" /> Student Batch Distribution
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={yearDistData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
                    <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px' }} />
                    <Bar
                      dataKey="students"
                      fill="#3b82f6"
                      radius={[6, 6, 0, 0]}
                      isAnimationActive={true}
                      animationDuration={2000}
                      animationEasing="ease-in-out"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Performance Level */}
            <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
              <h3 className="text-xs font-bold text-slate-850 mb-6 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-3">
                <Award className="h-4.5 w-4.5 text-primary" /> Academic Grade Distribution
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={perfData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
                    <XAxis dataKey="name" stroke="#64748b" fontSize={10} />
                    <YAxis stroke="#64748b" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px' }} />
                    <Bar
                      dataKey="count"
                      fill="#10b981"
                      radius={[6, 6, 0, 0]}
                      isAnimationActive={true}
                      animationDuration={2000}
                      animationEasing="ease-in-out"
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Scatter Plot Correlation */}
          <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow mt-6">
            <h3 className="text-xs font-bold text-slate-850 mb-4 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-3">
              <Award className="h-4.5 w-4.5 text-[#ec4899]" /> CGPA vs Attendance Correlation Analysis
            </h3>
            <p className="text-[11px] text-slate-500 mb-4">This scatter plot visualizes the correlation between student Attendance (X-axis) and CGPA (Y-axis). The ideal quadrant is top-right (high attendance, high grades).</p>
            <div className="h-72 w-full">
              {correlationData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: -20 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
                    <XAxis type="number" dataKey="x" name="Attendance" unit="%" stroke="#64748b" fontSize={11} domain={[50, 100]} />
                    <YAxis type="number" dataKey="y" name="CGPA" stroke="#64748b" fontSize={11} domain={[0, 10]} />
                    <ZAxis type="number" dataKey="z" range={[60, 60]} />
                    <Tooltip 
                      cursor={{ strokeDasharray: '3 3' }} 
                      contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px', fontSize: '11px' }}
                      formatter={(value, name) => {
                        if (name === "CGPA") return [`${value}`, "CGPA"];
                        if (name === "Attendance") return [`${value}%`, "Attendance"];
                        return [value, name];
                      }}
                      labelFormatter={() => ''}
                    />
                    <Scatter 
                      name="Students" 
                      data={correlationData} 
                      fill="#ec4899"
                      isAnimationActive={true}
                      animationDuration={2000}
                    />
                  </ScatterChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex h-full items-center justify-center text-xs text-slate-450 italic">No correlation data available for the selected filters.</div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default HODDashboard;
