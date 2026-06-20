import React, { useState, useEffect } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { User, Mail, Phone, Globe, Award, Upload, Plus, X, FileText } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { updateStudentDetails } from '../store/authSlice';
import type { RootState } from '../store';

export const StudentProfile: React.FC = () => {
  const { user } = useSelector((state: RootState) => state.auth);
  const dispatch = useDispatch();

  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [profile, setProfile] = useState<any>(null);
  const [student, setStudent] = useState<any>(null);

  // Form states
  const [contactNumber, setContactNumber] = useState('');
  const [technicalSkills, setTechnicalSkills] = useState<string[]>([]);
  const [softSkills, setSoftSkills] = useState<string[]>([]);
  const [newTech, setNewTech] = useState('');
  const [newSoft, setNewSoft] = useState('');
  const [profiles, setProfiles] = useState({
    github: '',
    linkedin: '',
    leetcode: '',
    hackerrank: '',
    codechef: '',
    portfolio: '',
  });

  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const fetchProfile = async () => {
    try {
      const data = await apiFetch('/students/profile');
      setProfile(data.profile);
      setStudent(data.student);

      setContactNumber(data.student.contactNumber || '');
      setTechnicalSkills(data.profile.skills?.technical || []);
      setSoftSkills(data.profile.skills?.soft || []);
      setProfiles({
        github: data.profile.profiles?.github || '',
        linkedin: data.profile.profiles?.linkedin || '',
        leetcode: data.profile.profiles?.leetcode || '',
        hackerrank: data.profile.profiles?.hackerrank || '',
        codechef: data.profile.profiles?.codechef || '',
        portfolio: data.profile.profiles?.portfolio || '',
      });
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMsg('');
    try {
      const data = await apiFetch('/students/profile', {
        method: 'PUT',
        bodyData: {
          contactNumber,
          skills: {
            technical: technicalSkills,
            soft: softSkills,
          },
          profiles,
        },
      });
      setProfile(data.profile);
      setStudent(data.student);
      setMsg('✅ Profile updated successfully!');

      // Update store details
      dispatch(updateStudentDetails({
        id: data.student._id,
        rollNumber: data.student.rollNumber,
        branch: data.student.branch,
        department: data.student.department,
        year: data.student.year,
        section: data.student.section,
      }));
    } catch (err: any) {
      setMsg(`❌ Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;

    setLoading(true);
    setMsg('');
    const formData = new FormData();
    formData.append('resume', selectedFile);

    try {
      const data = await apiFetch('/students/upload-resume', {
        method: 'POST',
        bodyData: formData,
        isMultipart: true,
      });
      setProfile(data.profile);
      setMsg('✅ Resume uploaded successfully!');
      setSelectedFile(null);
    } catch (err: any) {
      setMsg(`❌ Resume upload failed: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const addTechSkill = () => {
    if (newTech.trim() && !technicalSkills.includes(newTech.trim())) {
      setTechnicalSkills([...technicalSkills, newTech.trim()]);
      setNewTech('');
    }
  };

  const removeTechSkill = (skill: string) => {
    setTechnicalSkills(technicalSkills.filter(s => s !== skill));
  };

  const addSoftSkill = () => {
    if (newSoft.trim() && !softSkills.includes(newSoft.trim())) {
      setSoftSkills([...softSkills, newSoft.trim()]);
      setNewSoft('');
    }
  };

  const removeSoftSkill = (skill: string) => {
    setSoftSkills(softSkills.filter(s => s !== skill));
  };

  return (
    <div className="space-y-6 max-w-5xl">
      {/* Header Profile Completion Card */}
      <div className="bg-white p-6 rounded-xl border border-slate-100 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <div className="h-16 w-16 bg-primary/10 text-primary font-bold rounded-2xl border border-primary/20 flex items-center justify-center text-3xl">
            {user?.name?.charAt(0)}
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-800 tracking-tight">{user?.name}</h1>
            <p className="text-xs text-slate-500 mt-1">
              Roll Number: <span className="font-semibold text-primary">{student?.rollNumber}</span> | Year: {student?.year} | Section: {student?.section}
            </p>
            <p className="text-xs text-slate-400 mt-0.5">{student?.department}</p>
          </div>
        </div>

        {/* Profile completion gauge */}
        <div className="flex items-center gap-4 bg-slate-50 px-5 py-3 rounded-xl border border-slate-200">
          <div className="relative h-14 w-14 flex items-center justify-center">
            <svg className="absolute w-full h-full transform -rotate-90">
              <circle cx="28" cy="28" r="24" className="stroke-slate-200" strokeWidth="4" fill="transparent" />
              <circle
                cx="28"
                cy="28"
                r="24"
                className="stroke-primary transition-all duration-500"
                strokeWidth="4"
                fill="transparent"
                strokeDasharray={2 * Math.PI * 24}
                strokeDashoffset={2 * Math.PI * 24 * (1 - (profile?.profileCompletion || 0) / 100)}
              />
            </svg>
            <span className="text-xs font-bold text-slate-800 z-10">{profile?.profileCompletion || 0}%</span>
          </div>
          <div>
            <p className="text-xs font-bold text-slate-700">Profile Completion</p>
            <span className="text-[10px] text-slate-400">Keep it updated for recruiters</span>
          </div>
        </div>
      </div>

      {msg && (
        <div className="p-4 bg-primary/10 border border-primary/20 rounded-xl text-xs font-semibold text-primary">
          {msg}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Left Side: Skills & Resume */}
        <div className="md:col-span-1 space-y-6">
          {/* Resume Upload Panel */}
          <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm space-y-4">
            <h3 className="text-xs font-bold text-slate-800 flex items-center gap-2 border-b border-slate-100 pb-3 uppercase tracking-wider">
              <FileText className="h-4.5 w-4.5 text-primary" /> Resume Repository
            </h3>
            {profile?.resumeUrl ? (
              <a
                href={profile.resumeUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 px-4 py-2 bg-indigo-50 border border-indigo-250 hover:bg-indigo-100/50 rounded-xl text-xs text-indigo-700 transition-all font-semibold"
              >
                <Award className="h-4 w-4" /> View Current Resume
              </a>
            ) : (
              <p className="text-xs text-slate-450 italic">No resume uploaded yet.</p>
            )}

            <form onSubmit={handleFileUpload} className="space-y-3 pt-2">
              <label className="flex flex-col items-center justify-center border border-dashed border-slate-305 hover:border-primary/50 cursor-pointer rounded-xl p-4 transition-all bg-slate-50">
                <Upload className="h-5 w-5 text-slate-400 mb-1" />
                <span className="text-[10px] text-slate-650 font-bold">
                  {selectedFile ? selectedFile.name : 'Upload PDF Resume'}
                </span>
                <input
                  type="file"
                  accept=".pdf"
                  onChange={(e) => setSelectedFile(e.target.files ? e.target.files[0] : null)}
                  className="hidden"
                />
              </label>
              {selectedFile && (
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2 bg-primary hover:bg-primary/95 text-white font-semibold text-xs rounded-xl transition-all"
                >
                  Upload File
                </button>
              )}
            </form>
          </div>

          {/* Skill Tag Configurator */}
          <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm space-y-6">
            <div>
              <h3 className="text-xs font-bold text-slate-800 flex items-center gap-2 border-b border-slate-100 pb-3 mb-4 uppercase tracking-wider">
                <Award className="h-4.5 w-4.5 text-primary" /> Skills Mapping
              </h3>

              {/* Technical */}
              <div className="space-y-3">
                <span className="text-[10px] font-bold text-slate-450 uppercase tracking-wider">Technical Skills</span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newTech}
                    onChange={(e) => setNewTech(e.target.value)}
                    placeholder="React, Java..."
                    className="flex-1 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-primary text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={addTechSkill}
                    className="p-2 bg-primary hover:bg-primary/90 rounded-lg text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {technicalSkills.map((s) => (
                    <span
                      key={s}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-full text-[10px] font-medium"
                    >
                      {s}
                      <X className="h-3 w-3 cursor-pointer text-indigo-500 hover:text-indigo-800" onClick={() => removeTechSkill(s)} />
                    </span>
                  ))}
                </div>
              </div>

              {/* Soft Skills */}
              <div className="space-y-3 mt-6">
                <span className="text-[10px] font-bold text-slate-455 uppercase tracking-wider">Soft Skills</span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newSoft}
                    onChange={(e) => setNewSoft(e.target.value)}
                    placeholder="Communication..."
                    className="flex-1 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-primary text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={addSoftSkill}
                    className="p-2 bg-primary hover:bg-primary/90 rounded-lg text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {softSkills.map((s) => (
                    <span
                      key={s}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-full text-[10px] font-medium"
                    >
                      {s}
                      <X className="h-3 w-3 cursor-pointer text-emerald-500 hover:text-emerald-800" onClick={() => removeSoftSkill(s)} />
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Side: Personal details and Social Platform Inputs */}
        <div className="md:col-span-2">
          <form onSubmit={handleUpdateProfile} className="bg-white p-5 md:p-6 rounded-xl border border-slate-100 shadow-sm space-y-6">
            <h3 className="text-xs font-bold text-slate-800 flex items-center gap-2 border-b border-slate-100 pb-3 uppercase tracking-wider">
              <User className="h-4.5 w-4.5 text-primary" /> Profile Settings & Portfolios
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="space-y-1">
                <span className="text-[10px] text-slate-400 uppercase font-semibold">Contact Email</span>
                <div className="flex items-center gap-2.5 px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-550">
                  <Mail className="h-4.5 w-4.5 shrink-0" />
                  <span>{user?.email}</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-650">Contact Number</label>
                <div className="relative">
                  <Phone className="absolute left-3 top-3 h-4.5 w-4.5 text-slate-400" />
                  <input
                    type="text"
                    value={contactNumber}
                    onChange={(e) => setContactNumber(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    placeholder="9876543210"
                  />
                </div>
              </div>

              {/* Social URLs */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-650">LinkedIn URL</label>
                <div className="relative">
                  <svg className="absolute left-3 top-3 h-4.5 w-4.5 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" /><rect x="2" y="9" width="4" height="12" /><circle cx="4" cy="4" r="2" /></svg>
                  <input
                    type="url"
                    value={profiles.linkedin}
                    onChange={(e) => setProfiles({ ...profiles, linkedin: e.target.value })}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    placeholder="https://linkedin.com/in/username"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-650">GitHub URL</label>
                <div className="relative">
                  <svg className="absolute left-3 top-3 h-4.5 w-4.5 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4" /><path d="M9 18c-4.51 2-5-2-7-2" /></svg>
                  <input
                    type="url"
                    value={profiles.github}
                    onChange={(e) => setProfiles({ ...profiles, github: e.target.value })}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    placeholder="https://github.com/username"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-650">LeetCode URL</label>
                <div className="relative">
                  <Globe className="absolute left-3 top-3 h-4.5 w-4.5 text-slate-400" />
                  <input
                    type="url"
                    value={profiles.leetcode}
                    onChange={(e) => setProfiles({ ...profiles, leetcode: e.target.value })}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    placeholder="https://leetcode.com/username"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-655">HackerRank URL</label>
                <div className="relative">
                  <Globe className="absolute left-3 top-3 h-4.5 w-4.5 text-slate-400" />
                  <input
                    type="url"
                    value={profiles.hackerrank}
                    onChange={(e) => setProfiles({ ...profiles, hackerrank: e.target.value })}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    placeholder="https://hackerrank.com/username"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-655">CodeChef URL</label>
                <div className="relative">
                  <Globe className="absolute left-3 top-3 h-4.5 w-4.5 text-slate-400" />
                  <input
                    type="url"
                    value={profiles.codechef}
                    onChange={(e) => setProfiles({ ...profiles, codechef: e.target.value })}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    placeholder="https://codechef.com/users/username"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-655">Personal Portfolio URL</label>
                <div className="relative">
                  <Globe className="absolute left-3 top-3 h-4.5 w-4.5 text-slate-400" />
                  <input
                    type="url"
                    value={profiles.portfolio}
                    onChange={(e) => setProfiles({ ...profiles, portfolio: e.target.value })}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    placeholder="https://username.dev"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 bg-primary hover:bg-primary/95 text-white font-semibold text-xs rounded-xl transition-all hover:shadow-glow-primary active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? 'Processing...' : 'Save Profile Settings'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default StudentProfile;
