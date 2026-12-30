import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Award,
  CheckCircle2,
  Clock,
  XCircle,
  Search,
  ExternalLink,
  X,
  Filter,
  RefreshCw,
  FileText,
  GraduationCap,
  Code,
  Trophy,
  ShieldCheck,
  Building,
  UserCheck
} from 'lucide-react';
import { apiFetch } from '../utils/api';

interface AchievementItem {
  _id: string;
  type: string;
  title: string;
  issuer?: string;
  description?: string;
  date?: string;
  issueDate?: string;
  submittedAt?: string;
  fileUrl?: string;
  isProofMissing?: boolean;
  status: 'VERIFIED' | 'APPROVED' | 'PENDING' | 'REJECTED' | string;
  remarks?: string;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  /** Set when a staff member views this student's submissions, which are then read-only. */
  viewedStudentId?: string;
  initialCategory?: string;
  /** The Agent's summary of the category the window was opened at. */
  agentSummary?: React.ReactNode;
}

export const SubmittedAchievementsModal: React.FC<Props> = ({ isOpen, onClose, viewedStudentId, initialCategory = 'ALL', agentSummary }) => {
  const [achievements, setAchievements] = useState<AchievementItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState(initialCategory);
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'title'>('newest');

  const fetchAchievements = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await apiFetch(viewedStudentId ? `/agent/students/${viewedStudentId}/achievements` : '/achievements/student');
      setAchievements(res.achievements || []);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to load submitted achievements.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      void fetchAchievements();
    }
  }, [isOpen]);

  const stats = useMemo(() => {
    const total = achievements.length;
    const verified = achievements.filter((a) => ['VERIFIED', 'APPROVED'].includes(String(a.status).toUpperCase())).length;
    const pending = achievements.filter((a) => String(a.status).toUpperCase() === 'PENDING').length;
    const rejected = achievements.filter((a) => String(a.status).toUpperCase() === 'REJECTED').length;
    return { total, verified, pending, rejected };
  }, [achievements]);

  const filteredAchievements = useMemo(() => {
    return achievements
      .filter((item) => {
        const statusUpper = String(item.status || '').toUpperCase();
        if (statusFilter === 'VERIFIED') {
          if (!['VERIFIED', 'APPROVED'].includes(statusUpper)) return false;
        } else if (statusFilter === 'PENDING') {
          if (statusUpper !== 'PENDING') return false;
        } else if (statusFilter === 'REJECTED') {
          if (statusUpper !== 'REJECTED') return false;
        }

        if (categoryFilter !== 'ALL') {
          const typeUpper = String(item.type || '').toUpperCase();
          if (categoryFilter === 'CERTIFICATION' && !typeUpper.includes('CERT')) return false;
          if (categoryFilter === 'PROJECT' && typeUpper !== 'PROJECT') return false;
          if (categoryFilter === 'CO_CURRICULAR' && typeUpper !== 'CO_CURRICULAR') return false;
          if (categoryFilter === 'EXTRA_CURRICULAR' && typeUpper !== 'EXTRA_CURRICULAR') return false;
          if (categoryFilter === 'HACKATHON' && typeUpper !== 'HACKATHON' && typeUpper !== 'CODING') return false;
          if (categoryFilter === 'CLUB' && typeUpper !== 'CLUB' && typeUpper !== 'LEADERSHIP') return false;
          if (categoryFilter === 'SPORTS' && typeUpper !== 'SPORTS') return false;
        }

        if (searchTerm.trim()) {
          const query = searchTerm.toLowerCase();
          const matchTitle = (item.title || '').toLowerCase().includes(query);
          const matchIssuer = (item.issuer || '').toLowerCase().includes(query);
          const matchDesc = (item.description || '').toLowerCase().includes(query);
          const matchRemarks = (item.remarks || '').toLowerCase().includes(query);
          if (!matchTitle && !matchIssuer && !matchDesc && !matchRemarks) return false;
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'title') {
          return (a.title || '').localeCompare(b.title || '');
        }
        const timeA = a.date ? new Date(a.date).getTime() : 0;
        const timeB = b.date ? new Date(b.date).getTime() : 0;
        return sortBy === 'newest' ? timeB - timeA : timeA - timeB;
      });
  }, [achievements, statusFilter, categoryFilter, searchTerm, sortBy]);

  if (!isOpen) return null;

  const getItemIcon = (type: string) => {
    const typeUpper = String(type || '').toUpperCase();
    if (typeUpper.includes('CERT')) return <Award className="h-4.5 w-4.5 text-primary" />;
    if (typeUpper === 'PROJECT') return <FileText className="h-4.5 w-4.5 text-indigo-600" />;
    if (typeUpper === 'HACKATHON' || typeUpper === 'CODING') return <Code className="h-4.5 w-4.5 text-amber-600" />;
    if (typeUpper === 'CLUB' || typeUpper === 'LEADERSHIP') return <UserCheck className="h-4.5 w-4.5 text-purple-600" />;
    if (typeUpper === 'SPORTS') return <Trophy className="h-4.5 w-4.5 text-emerald-600" />;
    return <GraduationCap className="h-4.5 w-4.5 text-blue-600" />;
  };

  const getStatusBadge = (status: string) => {
    const sUpper = String(status || '').toUpperCase();
    if (['VERIFIED', 'APPROVED'].includes(sUpper)) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Verified
        </span>
      );
    }
    if (sUpper === 'REJECTED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-rose-50 text-rose-700 border border-rose-200">
          <XCircle className="h-3 w-3 text-rose-600" /> Rejected
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-700 border border-amber-200">
        <Clock className="h-3 w-3 text-amber-600" /> Pending Review
      </span>
    );
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 md:p-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 15 }}
          className="w-full max-w-5xl h-[90vh] bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col"
        >
          {/* Modal Header */}
          <div className="bg-slate-900 text-white px-6 py-5 flex items-center justify-between border-b border-slate-800">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-primary/20 border border-primary/30 flex items-center justify-center text-primary">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-base md:text-lg font-black tracking-wider uppercase text-white">Submitted Achievements & Certificates</h2>
                <p className="text-[10px] text-slate-400">View, search, and track all your uploaded certificates and achievement submissions with real-time verification status.</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="h-9 w-9 rounded-full bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 transition-all flex items-center justify-center"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Quick Stats Bar */}
          <div className="bg-slate-50 border-b border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700 shadow-xs">
                Total: <strong className="text-slate-900">{stats.total}</strong>
              </span>
              <span className="px-3 py-1 bg-emerald-50 border border-emerald-200 rounded-xl text-xs font-bold text-emerald-800">
                Verified: <strong>{stats.verified}</strong>
              </span>
              <span className="px-3 py-1 bg-amber-50 border border-amber-200 rounded-xl text-xs font-bold text-amber-800">
                Pending: <strong>{stats.pending}</strong>
              </span>
              <span className="px-3 py-1 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-800">
                Rejected: <strong>{stats.rejected}</strong>
              </span>
            </div>
            <button
              onClick={() => void fetchAchievements()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 font-bold text-xs rounded-xl border border-slate-200 transition-all"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>

          {/* Filters Bar */}
          <div className="p-4 md:px-6 bg-white border-b border-slate-200 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Search input */}
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search by title, provider, or keyword..."
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-primary"
                />
              </div>

              {/* Status filter */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:border-primary"
              >
                <option value="ALL">All Statuses</option>
                <option value="VERIFIED">Verified / Approved</option>
                <option value="PENDING">Pending Review</option>
                <option value="REJECTED">Rejected</option>
              </select>

              {/* Category filter */}
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:border-primary"
              >
                <option value="ALL">All Categories</option>
                <option value="CERTIFICATION">Certifications</option>
                <option value="PROJECT">Projects</option>
                <option value="CO_CURRICULAR">Co-Curricular</option>
                <option value="EXTRA_CURRICULAR">Extra-Curricular</option>
                <option value="HACKATHON">Coding Challenges</option>
                <option value="CLUB">Leadership & Clubs</option>
                <option value="SPORTS">Sports & Fitness</option>
              </select>

              {/* Sort By */}
              <select
                value={sortBy}
                onChange={(e: any) => setSortBy(e.target.value)}
                className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:border-primary"
              >
                <option value="newest">Sort: Newest First</option>
                <option value="oldest">Sort: Oldest First</option>
                <option value="title">Sort: Title (A-Z)</option>
              </select>
            </div>
          </div>

          {/* Achievement List Content */}
          <div className="flex-1 overflow-y-auto p-4 md:p-6 bg-slate-50/50 space-y-3">
            {categoryFilter === initialCategory && agentSummary}
            {loading ? (
              <div className="flex flex-col items-center justify-center py-20 text-slate-400 space-y-2">
                <RefreshCw className="h-6 w-6 animate-spin text-primary" />
                <span className="text-xs font-semibold">Loading submitted achievements...</span>
              </div>
            ) : error ? (
              <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 font-medium text-center">
                {error}
              </div>
            ) : filteredAchievements.length === 0 ? (
              <div className="py-16 text-center space-y-3 bg-white rounded-2xl border border-slate-200 p-6">
                <Filter className="h-8 w-8 text-slate-300 mx-auto" />
                <div className="space-y-1">
                  <h4 className="text-xs font-bold text-slate-700">No achievements found matching your filters</h4>
                  <p className="text-[10px] text-slate-400">Try clearing your search keyword or selecting a different status filter.</p>
                </div>
                {(searchTerm || statusFilter !== 'ALL' || categoryFilter !== 'ALL') && (
                  <button
                    onClick={() => {
                      setSearchTerm('');
                      setStatusFilter('ALL');
                      setCategoryFilter('ALL');
                    }}
                    className="px-4 py-2 bg-primary/10 text-primary font-bold text-xs rounded-xl hover:bg-primary/20 transition-all"
                  >
                    Clear All Filters
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredAchievements.map((item) => (
                  <div
                    key={item._id}
                    className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-all flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 bg-slate-100 rounded-xl shrink-0">
                            {getItemIcon(item.type)}
                          </div>
                          <div>
                            <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block">
                              {item.type ? item.type.replace('_', ' ') : 'ACHIEVEMENT'}
                            </span>
                            <h3 className="text-xs font-black text-slate-900 leading-snug">{item.title}</h3>
                          </div>
                        </div>
                        <div className="shrink-0">{getStatusBadge(item.status)}</div>
                      </div>

                      {item.issuer && (
                        <div className="flex items-center gap-1.5 text-xs text-slate-600 font-semibold">
                          <Building className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span>{item.issuer}</span>
                        </div>
                      )}

                      {item.description && (
                        <p className="text-[11px] text-slate-500 line-clamp-2">{item.description}</p>
                      )}

                      {item.remarks && (
                        <div className="bg-slate-50 border border-slate-200 p-2.5 rounded-xl text-[10px] text-slate-600 italic">
                          <strong className="text-slate-700 not-italic">Reviewer Note:</strong> "{item.remarks}"
                        </div>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 space-y-2">
                      <div className="flex items-center justify-between text-[10px] font-medium text-slate-500 gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span>
                            <strong className="text-slate-700 font-semibold">Submitted:</strong> {item.submittedAt ? new Date(item.submittedAt).toLocaleDateString() : (item.date ? new Date(item.date).toLocaleDateString() : 'N/A')}
                          </span>
                          {item.issueDate && (
                            <span className="text-slate-400 border-l border-slate-200 pl-2">
                              <strong className="text-slate-700 font-semibold">Issued / Event:</strong> {new Date(item.issueDate).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                        {item.isProofMissing ? (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-extrabold bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200">
                            ⚠️ Proof File Missing
                          </span>
                        ) : item.fileUrl ? (
                          <a
                            href={item.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-primary hover:underline"
                          >
                            View Certificate <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className="text-slate-400 italic">No document attached</span>
                        )}
                      </div>

                      {/* Inline Re-Upload / Update Proof Component */}
                      {!viewedStudentId && <div className="pt-2 flex items-center justify-between border-t border-dashed border-slate-200">
                        <label className="text-[10px] font-bold text-slate-600 flex items-center gap-1 cursor-pointer hover:text-primary transition-all">
                          <RefreshCw className="h-3 w-3 text-slate-400" />
                          <span>Update / Re-upload Proof File:</span>
                          <input
                            type="file"
                            accept=".pdf,image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              try {
                                const formData = new FormData();
                                formData.append('proofFile', file);
                                
                                // Determine endpoint based on item.endpoint or fallback type/title inspection
                                let endpoint = (item as any).endpoint;
                                if (!endpoint) {
                                  const typeUpper = String(item.type || '').toUpperCase();
                                  const titleUpper = String(item.title || '').toUpperCase();
                                  const issuerUpper = String(item.issuer || '').toUpperCase();

                                  if (typeUpper.includes('CAMBRIDGE') || titleUpper.includes('CAMBRIDGE') || issuerUpper.includes('CAMBRIDGE')) {
                                    endpoint = '/cambridge';
                                  } else if (typeUpper.includes('ACTIVITY') || typeUpper.includes('ACTIVITIES')) {
                                    endpoint = '/activities';
                                  } else if (typeUpper === 'PROJECT') {
                                    endpoint = '/projects';
                                  } else if (typeUpper === 'HACKATHON' || typeUpper === 'CODING') {
                                    endpoint = '/coding-challenges';
                                  } else if (typeUpper.includes('CO_CURRICULAR') || typeUpper.includes('CO-CURRICULAR')) {
                                    endpoint = '/co-curricular';
                                  } else if (typeUpper.includes('EXTRA')) {
                                    endpoint = '/extra-curricular';
                                  } else if (typeUpper.includes('LEADERSHIP') || typeUpper === 'CLUB') {
                                    endpoint = '/leadership-activities';
                                  } else if (typeUpper.includes('SPORTS') || typeUpper.includes('FITNESS')) {
                                    endpoint = '/physical-fitness';
                                  } else {
                                    endpoint = '/certifications';
                                  }
                                }

                                const res = await apiFetch(`${endpoint}/${item._id}`, {
                                  method: 'PUT',
                                  body: formData
                                });

                                if (res) {
                                  // Re-fetch submitted list & trigger StudentDashboard refresh to clear rejected alert
                                  await fetchAchievements();
                                  window.dispatchEvent(new Event('dashboard-refresh'));
                                } else {
                                  alert('Failed to update proof file. Please try again.');
                                }
                              } catch (err) {
                                alert('Error uploading file. Please try again.');
                              }
                            }}
                          />
                          <span className="ml-1 px-2.5 py-1 bg-primary text-white font-bold rounded-lg text-[9px] hover:bg-primary/90 transition-all shadow-sm">
                            📁 Choose File & Replace
                          </span>
                        </label>
                      </div>}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default SubmittedAchievementsModal;
