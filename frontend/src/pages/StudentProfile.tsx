import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { User, Mail, Phone, Globe, Award, Upload, Plus, X, FileText, ExternalLink, Calendar, GraduationCap, Image as ImageIcon } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { updateStudentDetails } from '../store/authSlice';
import type { RootState } from '../store';
import StudentPhoto from '../components/StudentPhoto';

/** `viewedStudentId` is set when a staff member views a student's profile, which is then read-only. */
export const StudentProfile: React.FC<{ viewedStudentId?: string; focusId?: string; agentSummary?: React.ReactNode }> = ({ viewedStudentId, focusId, agentSummary }) => {
  const auth = useSelector((state: RootState) => state.auth);
  const [viewedUser, setViewedUser] = useState<{ name: string; email: string } | null>(null);
  const readOnly = !!viewedStudentId;
  const user = readOnly ? viewedUser : auth.user;
  const studentInfo = readOnly ? null : auth.studentInfo;
  const profileUrl = readOnly ? `/agent/students/${viewedStudentId}/profile` : '/students/profile';
  const dispatch = useDispatch();

  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState('');
  const [profile, setProfile] = useState<any>(null);
  const [student, setStudent] = useState<any>(null);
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
    hackerearth: '',
    portfolio: '',
  });
  const [codingMetrics, setCodingMetrics] = useState({
    codechefChallenges: 0,
    codechefRank: 0,
    hackerrankBadges: 0,
    hackerearthBadges: 0,
    leetcodeProblemsSolved: 0,
    leetcodeRank: 0,
  });
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [tenthMarks, setTenthMarks] = useState('');
  const [interMarks, setInterMarks] = useState('');
  const [vsatRank, setVsatRank] = useState('');
  const [eamcetRank, setEamcetRank] = useState('');
  const [uploadingDoc, setUploadingDoc] = useState<string | null>(null);
  const [profileDocuments, setProfileDocuments] = useState<Record<string, { status: string; remarks?: string }>>({});

  const updateDocumentStatuses = (documents: any[] = []) => {
    setProfileDocuments(Object.fromEntries(documents.map(doc => [doc.docType, {
      status: doc.status || 'PENDING', remarks: doc.remarks || '',
    }])));
  };

  const fetchProfile = async () => {
    try {
      const data = await apiFetch(profileUrl, { cache: 'no-store' });
      if (readOnly) setViewedUser(data.user);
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
        hackerearth: data.profile.profiles?.hackerearth || '',
        portfolio: data.profile.profiles?.portfolio || '',
      });
      setCodingMetrics({
        codechefChallenges: data.profile.codingMetrics?.codechefChallenges || 0,
        codechefRank: data.profile.codingMetrics?.codechefRank || 0,
        hackerrankBadges: data.profile.codingMetrics?.hackerrankBadges || 0,
        hackerearthBadges: data.profile.codingMetrics?.hackerearthBadges || 0,
        leetcodeProblemsSolved: data.profile.codingMetrics?.leetcodeProblemsSolved || 0,
        leetcodeRank: data.profile.codingMetrics?.leetcodeRank || 0,
      });
      setDateOfBirth(data.profile.dateOfBirth || '');
      setTenthMarks(data.profile.tenthMarks || '');
      setInterMarks(data.profile.interMarks || '');
      setVsatRank(data.profile.vsatRank || '');
      setEamcetRank(data.profile.eamcetRank || '');
      updateDocumentStatuses(data.profileDocuments);
    } catch (err) {
      console.error('Failed to load profile', err);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const loaded = !!student;
  useEffect(() => {
    if (loaded && focusId) document.getElementById(focusId)?.scrollIntoView({ block: 'start' });
  }, [loaded, focusId]);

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
          codingMetrics,
          dateOfBirth,
          tenthMarks,
          interMarks,
          vsatRank,
          eamcetRank,
        },
      });

      setProfile(data.profile);
      setStudent(data.student);
      updateDocumentStatuses(data.profileDocuments);
      setMsg('✅ Profile updated successfully!');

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

  type ProfileDocType = 'tenthMarks' | 'interMarks' | 'vsatRank' | 'eamcetRank' | 'jeeMains';

  const handleDocumentUpload = async (docType: ProfileDocType, file: File | null) => {
    if (!file) return;
    setUploadingDoc(docType);
    setMsg('');

    const formData = new FormData();
    formData.append('docType', docType);
    formData.append('document', file);
    if (docType !== 'jeeMains') {
      formData.append('marksOrRank', { tenthMarks, interMarks, vsatRank, eamcetRank }[docType]);
    }

    try {
      const data = await apiFetch('/students/upload-document', {
        method: 'POST',
        bodyData: formData,
        isMultipart: true,
      });
      setProfile(data.profile);
      updateDocumentStatuses(data.profileDocuments);
      setMsg('✅ Document image uploaded and sent for counsellor verification!');
    } catch (err: any) {
      setMsg(`❌ Document upload failed: ${err.message}`);
    } finally {
      setUploadingDoc(null);
    }
  };

  const renderVerification = (docType: ProfileDocType | 'dateOfBirth') => {
    const currentValue = { dateOfBirth, tenthMarks, interMarks, vsatRank, eamcetRank, jeeMains: '' }[docType].trim();
    const savedValue = docType === 'jeeMains' ? '' : String(profile?.[docType] || '');
    const unsaved = currentValue !== savedValue;
    const docStatus = profileDocuments[docType];
    if (!docStatus && !unsaved) return null;
    return <div className="space-y-1">
      <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${
        !unsaved && docStatus?.status === 'APPROVED' ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
          : !unsaved && docStatus?.status === 'REJECTED' ? 'bg-rose-50 text-rose-700 border-rose-200'
          : 'bg-amber-50 text-amber-700 border-amber-200'
      }`}>
        {unsaved ? 'Save changes for review' : docStatus?.status === 'APPROVED' ? 'Verified'
          : docStatus?.status === 'REJECTED' ? 'Rejected' : 'Pending Verification'}
      </span>
      {!unsaved && docStatus?.remarks && <p className="text-[11px] text-slate-600">Counsellor Note: {docStatus.remarks}</p>}
    </div>;
  };

  const renderDocUpload = (docType: ProfileDocType, label: string, currentUrl?: string) => {
    const isUploading = uploadingDoc === docType;
    const isPdf = currentUrl?.toLowerCase().endsWith('.pdf');

    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-semibold text-slate-600">{label}</label>
            {renderVerification(docType)}
          </div>
          {currentUrl && (
            <a
              href={currentUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline"
            >
              <span>View Uploaded</span>
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
        <div className="flex items-center gap-3">
          {currentUrl && !isPdf && (
            <a href={currentUrl} target="_blank" rel="noreferrer" className="shrink-0">
              <img
                src={currentUrl}
                alt={label}
                className="h-10 w-10 rounded-lg object-cover border border-slate-200 bg-white"
              />
            </a>
          )}
          {!readOnly && <label className="flex-1 flex items-center justify-center gap-2 px-3 py-2 bg-white border border-dashed border-slate-300 hover:border-primary/60 rounded-xl cursor-pointer transition-colors text-xs text-slate-600 font-medium">
            <ImageIcon className="h-4 w-4 text-slate-400 shrink-0" />
            <span className="truncate">
              {isUploading ? 'Uploading...' : currentUrl ? 'Replace Image' : 'Upload Image'}
            </span>
            <input
              type="file"
              accept="image/*,.pdf"
              disabled={loading || uploadingDoc !== null}
              onChange={(e) => {
                const file = e.target.files ? e.target.files[0] : null;
                handleDocumentUpload(docType, file);
                e.target.value = '';
              }}
              className="hidden"
            />
          </label>}
        </div>
      </div>
    );
  };

  const addTechSkill = () => {
    if (newTech.trim() && !technicalSkills.includes(newTech.trim())) {
      setTechnicalSkills([...technicalSkills, newTech.trim()]);
      setNewTech('');
    }
  };

  const removeTechSkill = (skill: string) => {
    setTechnicalSkills(technicalSkills.filter((item) => item !== skill));
  };

  const addSoftSkill = () => {
    if (newSoft.trim() && !softSkills.includes(newSoft.trim())) {
      setSoftSkills([...softSkills, newSoft.trim()]);
      setNewSoft('');
    }
  };

  const removeSoftSkill = (skill: string) => {
    setSoftSkills(softSkills.filter((item) => item !== skill));
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="bg-white p-6 rounded-xl border border-slate-100 shadow-sm flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <StudentPhoto
            rollNumber={student?.rollNumber || studentInfo?.rollNumber}
            displayName={user?.name || 'Student'}
            className="h-16 w-16 rounded-2xl border border-primary/20 text-3xl"
          />
          <div>
            <h1 className="text-xl font-bold text-slate-800 tracking-tight">{user?.name}</h1>
            <p className="text-xs text-slate-500 mt-1">
              Roll Number: <span className="font-semibold text-primary">{student?.rollNumber}</span> | Year: {student?.year} | Section: {student?.section}
            </p>
            <p className="text-xs text-slate-400 mt-0.5">{student?.department}</p>
            {student?.initialConcession !== undefined && Number(student?.initialConcession) > 0 ? (
              student?.scholarshipEligible !== false ? (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 mt-2 bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-lg text-xs font-extrabold shadow-2xs">
                  <Award className="h-4 w-4 text-emerald-600" />
                  <span>🎓 Scholarship Eligible ({student.initialConcession}% Concession)</span>
                </div>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-3 py-1 mt-2 bg-rose-50 text-rose-800 border border-rose-300 rounded-lg text-xs font-extrabold shadow-2xs">
                  <Award className="h-4 w-4 text-rose-600" />
                  <span>⚠️ Scholarship Suspended (SGPA &lt; 7.0 or Active Backlogs)</span>
                </div>
              )
            ) : student ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 mt-2 bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-[11px] font-bold">
                <span>No Concession</span>
              </div>
            ) : null}
          </div>
        </div>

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

      <fieldset disabled={readOnly} className="min-w-0">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-fadeIn">
        <div className="md:col-span-1 space-y-6">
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
                <Upload className="h-4 w-4" /> View Current Resume
              </a>
            ) : (
              <p className="text-xs text-slate-400 italic">No resume uploaded yet.</p>
            )}

            {!readOnly && <form onSubmit={handleFileUpload} className="space-y-3 pt-2">
              <label className="flex flex-col items-center justify-center border border-dashed border-slate-300 hover:border-primary/50 cursor-pointer rounded-xl p-4 transition-all bg-slate-50">
                <Upload className="h-5 w-5 text-slate-400 mb-1" />
                <span className="text-[10px] text-slate-600 font-bold">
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
            </form>}
          </div>

          <div id="profile-skills" className="scroll-mt-24 bg-white p-5 rounded-xl border border-slate-100 shadow-sm space-y-6">
            {focusId === 'profile-skills' && agentSummary}
            <div>
              <h3 className="text-xs font-bold text-slate-800 flex items-center gap-2 border-b border-slate-100 pb-3 mb-4 uppercase tracking-wider">
                <Award className="h-4.5 w-4.5 text-primary" /> Skills Mapping
              </h3>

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
                  <button type="button" onClick={addTechSkill} aria-label="Add technical skill" title="Add technical skill" className="p-2 bg-primary hover:bg-primary/90 rounded-lg text-white">
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {technicalSkills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-50 border border-indigo-200 text-indigo-700 rounded-full text-[10px] font-medium"
                    >
                      {skill}
                      <X className="h-3 w-3 cursor-pointer text-indigo-500 hover:text-indigo-800" onClick={() => removeTechSkill(skill)} />
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-3 mt-6">
                <span className="text-[10px] font-bold text-slate-450 uppercase tracking-wider">Soft Skills</span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newSoft}
                    onChange={(e) => setNewSoft(e.target.value)}
                    placeholder="Communication..."
                    className="flex-1 px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-primary text-slate-800"
                  />
                  <button type="button" onClick={addSoftSkill} aria-label="Add soft skill" title="Add soft skill" className="p-2 bg-primary hover:bg-primary/90 rounded-lg text-white">
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {softSkills.map((skill) => (
                    <span
                      key={skill}
                      className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-full text-[10px] font-medium"
                    >
                      {skill}
                      <X className="h-3 w-3 cursor-pointer text-emerald-500 hover:text-emerald-800" onClick={() => removeSoftSkill(skill)} />
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="md:col-span-2">
          <form id="profile-personal" onSubmit={handleUpdateProfile} className="scroll-mt-24 bg-white p-5 md:p-6 rounded-xl border border-slate-100 shadow-sm space-y-6">
            <h3 className="text-xs font-bold text-slate-800 flex items-center gap-2 border-b border-slate-100 pb-3 uppercase tracking-wider">
              <User className="h-4.5 w-4.5 text-primary" /> Profile Settings & Portfolios
            </h3>
            {focusId === 'profile-personal' && agentSummary}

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

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-650">LinkedIn URL</label>
                  {profiles.linkedin?.trim() && (
                    <a
                      href={profiles.linkedin.trim().startsWith('http') ? profiles.linkedin.trim() : `https://${profiles.linkedin.trim()}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 hover:underline"
                      title="Open LinkedIn Profile"
                    >
                      <span>Check Profile</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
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
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-650">GitHub URL</label>
                  {profiles.github?.trim() && (
                    <a
                      href={profiles.github.trim().startsWith('http') ? profiles.github.trim() : `https://${profiles.github.trim()}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-800 hover:text-indigo-600 hover:underline"
                      title="Open GitHub Profile"
                    >
                      <span>Check Profile</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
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

              <div className="space-y-1.5 md:col-span-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-655">Personal Portfolio URL</label>
                  {profiles.portfolio?.trim() && (
                    <a
                      href={profiles.portfolio.trim().startsWith('http') ? profiles.portfolio.trim() : `https://${profiles.portfolio.trim()}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:text-emerald-800 hover:underline"
                      title="Open Portfolio Website"
                    >
                      <span>Visit Website</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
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

            {/* Personal & Academic Entrance Details */}
            <div className="border-t border-slate-200 pt-5 mt-6 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <GraduationCap className="h-4 w-4 text-indigo-600" /> Personal & Academic Entrance Details
                </h4>
                <span className="text-[10px] text-slate-400 font-medium">Marks, Ranks & Proof Images</span>
              </div>
              <p className="text-xs text-slate-500">Saved details and uploaded proofs require counsellor verification. Changing a value or replacing a proof sends it for review again.</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5 md:col-span-2">
                  <label className="text-xs font-semibold text-slate-650">Date of Birth</label>
                  {renderVerification('dateOfBirth')}
                  <div className="relative max-w-xs">
                    <Calendar className="absolute left-3 top-3 h-4 w-4 text-slate-400 pointer-events-none" />
                    <input
                      type="date"
                      value={dateOfBirth}
                      onChange={(e) => setDateOfBirth(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500">Your counsellor can use the 10th marks memo to verify your date of birth.</p>
                </div>

                {/* 10th Marks & Image */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">10th Marks / Percentage</label>
                    <input
                      type="text"
                      value={tenthMarks}
                      onChange={(e) => setTenthMarks(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary"
                      placeholder="e.g. 95.6% or 580/600"
                    />
                  </div>
                  {renderDocUpload('tenthMarks', '10th Marks Memo Image', profile?.tenthMarksImageUrl)}
                </div>

                {/* Inter Marks & Image */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">Inter Marks / Percentage</label>
                    <input
                      type="text"
                      value={interMarks}
                      onChange={(e) => setInterMarks(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary"
                      placeholder="e.g. 96.2% or 962/1000"
                    />
                  </div>
                  {renderDocUpload('interMarks', 'Inter Marks Memo Image', profile?.interMarksImageUrl)}
                </div>

                {/* VSAT Rank & Image */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">VSAT Rank</label>
                    <input
                      type="text"
                      value={vsatRank}
                      onChange={(e) => setVsatRank(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary"
                      placeholder="e.g. 1250"
                    />
                  </div>
                  {renderDocUpload('vsatRank', 'VSAT Rank Card Image', profile?.vsatRankImageUrl)}
                </div>

                {/* EAMCET Rank & Image */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700">EAMCET Rank</label>
                    <input
                      type="text"
                      value={eamcetRank}
                      onChange={(e) => setEamcetRank(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary"
                      placeholder="e.g. 8420"
                    />
                  </div>
                  {renderDocUpload('eamcetRank', 'EAMCET Rank Card Image', profile?.eamcetRankImageUrl)}
                </div>

                {/* JEE Mains Image */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-3 md:col-span-2">
                  {renderDocUpload('jeeMains', 'JEE Mains Score Card Image', profile?.jeeMainsImageUrl)}
                </div>
              </div>
            </div>

            {/* Coding Platforms & Metrics Section */}
            <div className="border-t border-slate-200 pt-5 mt-6 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                  <Award className="h-4 w-4 text-indigo-600" /> Coding Platforms & Achievement Metrics
                </h4>
                <span className="text-[10px] text-slate-400 font-medium">Updated self-reported statistics</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* LeetCode */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-amber-600 uppercase tracking-wider flex items-center gap-1.5">
                      ⚡ LeetCode
                    </span>
                    {profiles.leetcode?.trim() && (
                      <a
                        href={profiles.leetcode.trim().startsWith('http') ? profiles.leetcode.trim() : `https://${profiles.leetcode.trim()}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-100 hover:bg-amber-200 text-amber-800 rounded-md text-[10px] font-bold transition-colors"
                      >
                        <span>Check Profile</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600">LeetCode Profile URL</label>
                    <input
                      type="url"
                      value={profiles.leetcode}
                      onChange={(e) => setProfiles({ ...profiles, leetcode: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary"
                      placeholder="https://leetcode.com/username"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600">No. of Problems Solved</label>
                      <input
                        type="number"
                        min="0"
                        value={codingMetrics.leetcodeProblemsSolved}
                        onChange={(e) => setCodingMetrics({ ...codingMetrics, leetcodeProblemsSolved: Math.max(0, parseInt(e.target.value || '0', 10)) })}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-indigo-700 focus:outline-none focus:border-primary"
                        placeholder="e.g. 150"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600">Global Rank / Rating</label>
                      <input
                        type="number"
                        min="0"
                        value={codingMetrics.leetcodeRank}
                        onChange={(e) => setCodingMetrics({ ...codingMetrics, leetcodeRank: Math.max(0, parseInt(e.target.value || '0', 10)) })}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-amber-700 focus:outline-none focus:border-primary"
                        placeholder="e.g. 15420"
                      />
                    </div>
                  </div>
                </div>

                {/* CodeChef */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-yellow-700 uppercase tracking-wider flex items-center gap-1.5">
                      🍳 CodeChef
                    </span>
                    {profiles.codechef?.trim() && (
                      <a
                        href={profiles.codechef.trim().startsWith('http') ? profiles.codechef.trim() : `https://${profiles.codechef.trim()}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-yellow-100 hover:bg-yellow-200 text-yellow-800 rounded-md text-[10px] font-bold transition-colors"
                      >
                        <span>Check Profile</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600">CodeChef Profile URL</label>
                    <input
                      type="url"
                      value={profiles.codechef}
                      onChange={(e) => setProfiles({ ...profiles, codechef: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary"
                      placeholder="https://codechef.com/users/username"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600">No. of Challenges</label>
                      <input
                        type="number"
                        min="0"
                        value={codingMetrics.codechefChallenges}
                        onChange={(e) => setCodingMetrics({ ...codingMetrics, codechefChallenges: Math.max(0, parseInt(e.target.value || '0', 10)) })}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-yellow-800 focus:outline-none focus:border-primary"
                        placeholder="e.g. 25"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-slate-600">Global Rank / Rating</label>
                      <input
                        type="number"
                        min="0"
                        value={codingMetrics.codechefRank}
                        onChange={(e) => setCodingMetrics({ ...codingMetrics, codechefRank: Math.max(0, parseInt(e.target.value || '0', 10)) })}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-yellow-900 focus:outline-none focus:border-primary"
                        placeholder="e.g. 3500"
                      />
                    </div>
                  </div>
                </div>

                {/* HackerRank */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-emerald-600 uppercase tracking-wider flex items-center gap-1.5">
                      🟢 HackerRank
                    </span>
                    {profiles.hackerrank?.trim() && (
                      <a
                        href={profiles.hackerrank.trim().startsWith('http') ? profiles.hackerrank.trim() : `https://${profiles.hackerrank.trim()}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 rounded-md text-[10px] font-bold transition-colors"
                      >
                        <span>Check Profile</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600">HackerRank Profile URL</label>
                    <input
                      type="url"
                      value={profiles.hackerrank}
                      onChange={(e) => setProfiles({ ...profiles, hackerrank: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary"
                      placeholder="https://hackerrank.com/username"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600">No. of Badges</label>
                    <input
                      type="number"
                      min="0"
                      value={codingMetrics.hackerrankBadges}
                      onChange={(e) => setCodingMetrics({ ...codingMetrics, hackerrankBadges: Math.max(0, parseInt(e.target.value || '0', 10)) })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-emerald-700 focus:outline-none focus:border-primary"
                      placeholder="e.g. 5"
                    />
                  </div>
                </div>

                {/* HackerEarth */}
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-blue-600 uppercase tracking-wider flex items-center gap-1.5">
                      🌐 HackerEarth
                    </span>
                    {profiles.hackerearth?.trim() && (
                      <a
                        href={profiles.hackerearth.trim().startsWith('http') ? profiles.hackerearth.trim() : `https://${profiles.hackerearth.trim()}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 bg-blue-100 hover:bg-blue-200 text-blue-800 rounded-md text-[10px] font-bold transition-colors"
                      >
                        <span>Check Profile</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600">HackerEarth Profile URL</label>
                    <input
                      type="url"
                      value={profiles.hackerearth}
                      onChange={(e) => setProfiles({ ...profiles, hackerearth: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary"
                      placeholder="https://hackerearth.com/@username"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600">No. of Badges</label>
                    <input
                      type="number"
                      min="0"
                      value={codingMetrics.hackerearthBadges}
                      onChange={(e) => setCodingMetrics({ ...codingMetrics, hackerearthBadges: Math.max(0, parseInt(e.target.value || '0', 10)) })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-blue-700 focus:outline-none focus:border-primary"
                      placeholder="e.g. 3"
                    />
                  </div>
                </div>
              </div>
            </div>

            {!readOnly && <button
              type="submit"
              disabled={loading || uploadingDoc !== null}
              className="w-full py-2.5 bg-primary hover:bg-primary/95 text-white font-semibold text-xs rounded-xl transition-all hover:shadow-glow-primary active:scale-[0.98] disabled:opacity-50"
            >
              {loading ? 'Processing...' : 'Save Profile Settings'}
            </button>}
          </form>
        </div>
      </div>
      </fieldset>
    </div>
  );
};

export default StudentProfile;
