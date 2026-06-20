import React, { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { Building2, Layers, Eye, GraduationCap, PlusCircle, Users, Award, TrendingUp } from 'lucide-react';
import { motion } from 'framer-motion';
import { apiFetch } from '../utils/api';

export const InstitutionDashboard: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);

  // Drilldown states
  const [selectedDept, setSelectedDept] = useState('');
  const [selectedYear, setSelectedYear] = useState('');
  const [selectedSection, setSelectedSection] = useState('');
  const [drilldownStudents, setDrilldownStudents] = useState<any[]>([]);
  const [drilldownLoading, setDrilldownLoading] = useState(false);

  // Student detail modal state
  const [activeStudent, setActiveStudent] = useState<any | null>(null);

  // Admin user creation state
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    password: 'password123',
    role: 'FACULTY',
  });
  const [createUserMsg, setCreateUserMsg] = useState('');
  const [createUserLoading, setCreateUserLoading] = useState(false);

  const fetchInstData = async () => {
    try {
      const res = await apiFetch('/analytics/institution/dashboard');
      setData(res);
      // Select first department as default if available
      if (res.departmentsComparison && res.departmentsComparison.length > 0) {
        setSelectedDept(res.departmentsComparison[0].department);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInstData();
  }, []);

  const handleDrilldownQuery = async () => {
    if (!selectedDept || !selectedYear || !selectedSection) return;
    setDrilldownLoading(true);
    try {
      const res = await apiFetch(
        `/analytics/institution/dashboard?department=${encodeURIComponent(selectedDept)}&year=${selectedYear}&section=${selectedSection}`
      );
      setDrilldownStudents(res.drilldownStudents || []);
    } catch (err) {
      console.error(err);
    } finally {
      setDrilldownLoading(false);
    }
  };

  useEffect(() => {
    if (selectedDept && selectedYear && selectedSection) {
      handleDrilldownQuery();
    } else {
      setDrilldownStudents([]);
    }
  }, [selectedDept, selectedYear, selectedSection]);

  const handleCreateUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateUserLoading(true);
    setCreateUserMsg('');
    try {
      const res = await apiFetch('/auth/admin/create-user', {
        method: 'POST',
        bodyData: newUser,
      });
      setCreateUserMsg(`✅ User "${res.user.name}" created successfully! Password: password123`);
      setNewUser({ name: '', email: '', password: 'password123', role: 'FACULTY' });
    } catch (err: any) {
      setCreateUserMsg(`❌ Failed: ${err.message}`);
    } finally {
      setCreateUserLoading(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
      </div>
    );
  }

  const summary = data?.summary || {};
  const comparison = data?.departmentsComparison || [];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#0b1a50] text-white p-4 rounded-xl flex items-center justify-between shadow-md">
        <div className="flex items-center gap-3">
          <GraduationCap className="h-7 w-7 text-white" />
          <h1 className="text-base md:text-lg font-bold uppercase tracking-wider text-white">Executive Institution Analytics</h1>
        </div>
        <button
          onClick={() => setShowCreateUser(!showCreateUser)}
          className="flex items-center gap-2 px-3 py-1.5 bg-primary hover:bg-primary/95 text-white font-semibold text-xs rounded-lg transition-all"
        >
          <PlusCircle className="h-4 w-4" /> {showCreateUser ? 'Show Dashboard' : 'Provision Staff'}
        </button>
      </div>

      {showCreateUser ? (
        /* Create staff user overlay form */
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="bg-white p-6 md:p-8 rounded-2xl max-w-lg mx-auto border border-slate-100 shadow-sm space-y-5">
          <h3 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-3">Provision Institutional Staff</h3>

          {createUserMsg && <div className="p-3 bg-slate-50 border border-slate-200 text-xs text-primary rounded-xl font-semibold">{createUserMsg}</div>}

          <form onSubmit={handleCreateUserSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-500">Name</label>
              <input
                type="text"
                value={newUser.name}
                onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                required
                placeholder="Dr. Rajesh Kumar"
                className="w-full px-4 py-2.5 bg-slate-50 border border-border rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-500">Email</label>
              <input
                type="email"
                value={newUser.email}
                onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                required
                placeholder="rajesh.faculty@institution.edu"
                className="w-full px-4 py-2.5 bg-slate-50 border border-border rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-500">Role</label>
              <select
                value={newUser.role}
                onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}
                className="w-full px-4 py-2.5 bg-slate-50 border border-border rounded-xl text-xs text-slate-800 cursor-pointer focus:outline-none"
              >
                <option value="FACULTY">Faculty</option>
                <option value="HOD">HOD</option>
                <option value="PLACEMENT_OFFICER">Placement Officer</option>
                <option value="ADMIN">Admin</option>
              </select>
            </div>
            <span className="text-[10px] text-slate-400 block italic">Temporary password will default to: password123</span>

            <button
              type="submit"
              disabled={createUserLoading}
              className="w-full py-2.5 bg-primary hover:bg-primary/95 text-white font-semibold text-xs rounded-xl"
            >
              {createUserLoading ? 'Provisioning...' : 'Provision Staff Account'}
            </button>
          </form>
        </motion.div>
      ) : (
        <>
          {/* Summary KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white p-4 rounded-xl border border-blue-200 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-blue-755 uppercase tracking-wider block font-black">Total Enrolled</span>
                <p className="text-xl font-extrabold text-slate-800 mt-2">{summary.totalStudents || 0}</p>
              </div>
              <div className="bg-blue-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                <Users className="h-4.5 w-4.5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-purple-200 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-purple-755 uppercase tracking-wider block font-black">Campus Avg CGPA</span>
                <p className="text-xl font-extrabold text-slate-800 mt-2">{summary.avgCGPA || '0.00'}</p>
              </div>
              <div className="bg-purple-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                <GraduationCap className="h-4.5 w-4.5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-teal-200 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-teal-755 uppercase tracking-wider block font-black">Placement Rate</span>
                <p className="text-xl font-extrabold text-slate-800 mt-2">{summary.placementRatePct || 0}%</p>
              </div>
              <div className="bg-teal-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                <TrendingUp className="h-4.5 w-4.5" />
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-amber-200 shadow-sm flex items-center justify-between hover:shadow-md transition-shadow">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-amber-755 uppercase tracking-wider block font-black">Achievements Logged</span>
                <p className="text-xl font-extrabold text-slate-800 mt-2">{summary.totalAchievements || 0}</p>
              </div>
              <div className="bg-amber-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                <Award className="h-4.5 w-4.5" />
              </div>
            </div>
          </div>

          {/* Department comparisons */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Department wise GPA and Average Salary Comparison */}
            <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
              <h3 className="text-xs font-bold text-slate-850 mb-6 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-3">
                <Building2 className="h-4.5 w-4.5 text-primary" /> Dept GPA & Average Salary Comparison
              </h3>
              <div className="h-64 w-full">
                {comparison.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={comparison} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
                      <XAxis dataKey="department" stroke="#64748b" fontSize={9} tickFormatter={(dept) => dept.split(' ').map((w: string) => w[0]).join('')} />
                      <YAxis yAxisId="left" stroke="#3b82f6" fontSize={11} domain={[0, 10]} />
                      <YAxis yAxisId="right" orientation="right" stroke="#8b5cf6" fontSize={11} domain={[0, 'auto']} />
                      <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px' }} />
                      <Legend fontSize={10} />
                      <Bar
                        yAxisId="left"
                        dataKey="avgCGPA"
                        name="Average CGPA"
                        fill="#3b82f6"
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={true}
                        animationDuration={2000}
                        animationEasing="ease-in-out"
                      />
                      <Bar
                        yAxisId="right"
                        dataKey="avgSalaryLPA"
                        name="Avg Salary (LPA)"
                        fill="#8b5cf6"
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={true}
                        animationDuration={2000}
                        animationEasing="ease-in-out"
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-450 italic">No comparison statistics available.</div>
                )}
              </div>
            </div>

            {/* Attendance & Placement Rate Comparison */}
            <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow">
              <h3 className="text-xs font-bold text-slate-850 mb-6 uppercase tracking-wider flex items-center gap-2 border-b border-slate-100 pb-3">
                <Layers className="h-4.5 w-4.5 text-primary" /> Attendance & Placement Rate %
              </h3>
              <div className="h-64 w-full">
                {comparison.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={comparison} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
                      <XAxis dataKey="department" stroke="#64748b" fontSize={9} tickFormatter={(dept) => dept.split(' ').map((w: string) => w[0]).join('')} />
                      <YAxis stroke="#64748b" fontSize={11} domain={[0, 100]} />
                      <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px' }} />
                      <Legend fontSize={10} />
                      <Bar
                        dataKey="avgAttendance"
                        name="Avg Attendance %"
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={true}
                        animationDuration={2000}
                        animationEasing="ease-in-out"
                      />
                      <Bar
                        dataKey="placementRatePct"
                        name="Placement Rate %"
                        fill="#f59e0b"
                        radius={[4, 4, 0, 0]}
                        isAnimationActive={true}
                        animationDuration={2000}
                        animationEasing="ease-in-out"
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-450 italic">No placement distributions recorded.</div>
                )}
              </div>
            </div>
          </div>

          {/* Drilldown Area */}
          <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm space-y-6">
            <h3 className="text-xs font-bold text-slate-800 flex items-center gap-2 border-b border-slate-100 pb-3 uppercase tracking-wider">
              <Layers className="h-4.5 w-4.5 text-primary" /> Class Drill-Down Registry (Dept → Year → Section → Student)
            </h3>

            {/* Drilldown Dropdown Selectors */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="flex flex-col gap-1">
                <span className="text-[9px] font-bold text-slate-400 uppercase">1. Department</span>
                <select
                  value={selectedDept}
                  onChange={(e) => {
                    setSelectedDept(e.target.value);
                    setDrilldownStudents([]);
                  }}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none"
                >
                  <option value="">Choose Department</option>
                  <option value="Computer Science & Engineering">Computer Science & Engineering</option>
                  <option value="Electronics & Communication Engineering">Electronics & Communication Engineering</option>
                  <option value="Information Technology">Information Technology</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[9px] font-bold text-slate-400 uppercase">2. Year</span>
                <select
                  value={selectedYear}
                  onChange={(e) => {
                    setSelectedYear(e.target.value);
                    setDrilldownStudents([]);
                  }}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none"
                >
                  <option value="">Choose Year</option>
                  <option value="1">1st Year</option>
                  <option value="2">2nd Year</option>
                  <option value="3">3rd Year</option>
                  <option value="4">4th Year</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[9px] font-bold text-slate-400 uppercase">3. Section</span>
                <select
                  value={selectedSection}
                  onChange={(e) => {
                    setSelectedSection(e.target.value);
                    setDrilldownStudents([]);
                  }}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none"
                >
                  <option value="">Choose Section</option>
                  <option value="A">Section A</option>
                  <option value="B">Section B</option>
                  <option value="C">Section C</option>
                </select>
              </div>
            </div>

            {/* Drilldown results */}
            <div className="pt-2">
              {drilldownLoading ? (
                <div className="flex justify-center py-8">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent"></div>
                </div>
              ) : drilldownStudents.length === 0 ? (
                <p className="text-xs text-slate-500 italic py-4 text-center">
                  Select a Department, Year, and Section to load the drilldown student registry.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-400 font-bold">
                        <th className="py-2.5">Roll Number</th>
                        <th className="py-2.5">Name</th>
                        <th className="py-2.5">CGPA</th>
                        <th className="py-2.5">Attendance</th>
                        <th className="py-2.5">Eligibility</th>
                        <th className="py-2.5 text-right">View Detail</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-700">
                      {drilldownStudents.map((stud) => (
                        <tr key={stud._id} className="hover:bg-slate-50">
                          <td className="py-3 font-semibold text-slate-650">{stud.rollNumber}</td>
                          <td className="py-3 text-slate-800 font-bold">{stud.name}</td>
                          <td className="py-3 text-slate-600">{stud.cgpa}</td>
                          <td className="py-3 text-slate-600">{stud.attendancePct}%</td>
                          <td className="py-3">
                            {stud.isEligible ? (
                              <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                                Eligible
                              </span>
                            ) : (
                              <span className="text-[9px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full border border-rose-200">
                                Ineligible
                              </span>
                            )}
                          </td>
                          <td className="py-3 text-right">
                            <button
                              onClick={() => setActiveStudent(stud)}
                              className="p-1 hover:bg-slate-100 text-slate-400 hover:text-slate-700 rounded-lg transition-all"
                            >
                              <Eye className="h-4.5 w-4.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Student Details overlay Modal drawer */}
      {activeStudent && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white p-6 md:p-8 rounded-2xl w-full max-w-2xl max-h-[85vh] overflow-y-auto space-y-6 relative border border-slate-100 shadow-xl">
            <button
              onClick={() => setActiveStudent(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-650 transition-all text-xs font-bold"
            >
              Close
            </button>
            <div className="flex items-center gap-4 border-b border-slate-200 pb-4">
              <div className="h-12 w-12 bg-primary/10 text-primary font-bold rounded-xl border border-primary/20 flex items-center justify-center text-xl">
                {activeStudent.name.charAt(0)}
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-800">{activeStudent.name}</h3>
                <span className="text-[10px] text-slate-400">Roll No: {activeStudent.rollNumber} | Year: {selectedYear} | Sec: {selectedSection}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-slate-600">
              <div className="space-y-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Academic Overview</span>
                <p>Cumulative GPA: <span className="font-semibold text-slate-800">{activeStudent.cgpa}</span></p>
                <p>Attendance Rate: <span className="font-semibold text-slate-800">{activeStudent.attendancePct}%</span></p>
                <p>Active Backlogs: <span className="font-semibold text-slate-800">{activeStudent.activeBacklogs}</span></p>
              </div>

              <div className="space-y-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Placement Overview</span>
                <p>Status: <span className="font-semibold text-slate-800">{activeStudent.isPlaced ? 'Placed' : 'Not Placed'}</span></p>
                {activeStudent.isPlaced && (
                  <>
                    <p>Company: <span className="font-semibold text-slate-800">{activeStudent.placedCompany}</span></p>
                    <p>Package: <span className="font-semibold text-slate-800">{activeStudent.salaryPackage} LPA</span></p>
                  </>
                )}
                <p>Skills Profiled: <span className="font-semibold text-slate-800">{activeStudent.skillsCount || 0} skills</span></p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InstitutionDashboard;
