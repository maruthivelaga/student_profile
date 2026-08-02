import React, { useState, useEffect, useMemo } from 'react';
import PageSkeleton from '../components/PageSkeleton';
import * as XLSX from 'xlsx';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell
} from 'recharts';
import {
  Building2,
  Eye,
  GraduationCap,
  PlusCircle,
  Users,
  Award,
  TrendingUp,
  Briefcase,
  Shield,
  BookOpen,
  Code,
  FolderClosed,
  Activity,
  Star,
  Target,
  Search,
  Download,
  ArrowUpDown,
  AlertTriangle,
  X,
  ExternalLink,
  FileText,
  Filter
} from 'lucide-react';
import { motion } from 'framer-motion';
import { apiFetch, getCachedData } from '../utils/api';
import InstitutionExecutiveKpiSummary from '../components/InstitutionExecutiveKpiSummary';

// Sparkline SVG generator with gradient area fills
const Sparkline: React.FC<{ color: string; id: string }> = ({ color, id }) => (
  <svg className="w-full h-6 opacity-90 mt-1" viewBox="0 0 100 20" preserveAspectRatio="none">
    <defs>
      <linearGradient id={`grad-${id}`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={color} stopOpacity="0.3" />
        <stop offset="100%" stopColor={color} stopOpacity="0.0" />
      </linearGradient>
    </defs>
    <path
      d="M0,15 Q15,4 30,12 T60,6 T90,14 T100,8"
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M0,15 Q15,4 30,12 T60,6 T90,14 T100,8 L100,20 L0,20 Z"
      fill={`url(#grad-${id})`}
    />
  </svg>
);

interface CreateUserFormProps {
  onSubmit: (userData: any) => Promise<void>;
  loading: boolean;
  message: string;
}

const CreateUserForm: React.FC<CreateUserFormProps> = React.memo(({ onSubmit, loading, message }) => {
  const [newUser, setNewUser] = useState({
    name: '',
    email: '',
    password: 'password123',
    role: 'FACULTY',
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit(newUser).then(() => {
      setNewUser({ name: '', email: '', password: 'password123', role: 'FACULTY' });
    });
  };

  return (
    <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="bg-white p-6 md:p-8 rounded-2xl max-w-lg mx-auto border border-slate-100 shadow-sm space-y-5">
      <h3 className="text-sm font-bold text-slate-800 border-b border-slate-100 pb-3">Provision Institutional Staff</h3>

      {message && <div className="p-3 bg-slate-50 border border-slate-200 text-xs text-primary rounded-xl font-semibold">{message}</div>}

      <form onSubmit={handleSubmit} className="space-y-4">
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
          disabled={loading}
          className="w-full py-2.5 bg-primary hover:bg-primary/95 text-white font-semibold text-xs rounded-xl"
        >
          {loading ? 'Provisioning...' : 'Provision Staff Account'}
        </button>
      </form>
    </motion.div>
  );
});

const InstCgpaDistributionChart: React.FC<{ data: any[] }> = React.memo(({ data }) => (
  <ResponsiveContainer width="100%" height="100%">
    <BarChart data={data} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
      <XAxis dataKey="name" stroke="#64748b" fontSize={9} />
      <YAxis stroke="#64748b" fontSize={9} />
      <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '8px' }} />
      <Bar
        dataKey="count"
        fill="#8b5cf6"
        radius={[6, 6, 0, 0]}
        isAnimationActive={true}
        animationDuration={2000}
        animationEasing="ease-in-out"
      >
        {data.map((_: any, index: number) => (
          <Cell key={`cell-${index}`} fill={index % 2 === 0 ? '#8b5cf6' : '#a78bfa'} />
        ))}
      </Bar>
    </BarChart>
  </ResponsiveContainer>
));

const InstAttendanceTrendChart: React.FC<{ data: any[] }> = React.memo(({ data }) => (
  <ResponsiveContainer width="100%" height="100%">
    <LineChart data={data} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
      <XAxis dataKey="sem" stroke="#64748b" fontSize={9} />
      <YAxis domain={[50, 100]} stroke="#64748b" fontSize={9} />
      <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '8px' }} />
      <Line
        type="monotone"
        dataKey="pct"
        stroke="#3b82f6"
        strokeWidth={3}
        dot={{ r: 4, fill: '#1d4ed8', strokeWidth: 2, stroke: '#ffffff' }}
        activeDot={{ r: 6 }}
        isAnimationActive={true}
        animationDuration={2000}
        animationEasing="ease-in-out"
      />
    </LineChart>
  </ResponsiveContainer>
));

export const InstitutionDashboard: React.FC = () => {
  const [filterYear, setFilterYear] = useState('');
  const [filterDept, setFilterDept] = useState('');

  // Table sorting & search states
  const [searchText, setSearchText] = useState('');
  const [sortField, setSortField] = useState('rollNumber');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const cachedInstData = useMemo(() => getCachedData('/analytics/institution/dashboard?'), []);

  const [loading, setLoading] = useState(!cachedInstData);
  const [data, setData] = useState<any>(cachedInstData || null);

  // Student detail modal state
  const [activeStudent, setActiveStudent] = useState<any | null>(null);
  const [docPreview, setDocPreview] = useState<{ url: string; title: string } | null>(null);

  // Admin user creation state
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [createUserMsg, setCreateUserMsg] = useState('');
  const [createUserLoading, setCreateUserLoading] = useState(false);

  // Power BI Drilldown states
  const [pbMetric, setPbMetric] = useState<string | null>(null);
  const [pbPath, setPbPath] = useState<string[]>([]); // [range, department, year]
  const [pbData, setPbData] = useState<any[]>([]);
  const [pbLevel, setPbLevel] = useState<string>('distribution');
  const [pbLoading, setPbLoading] = useState(false);
  const [compareMetric, setCompareMetric] = useState<string>('CGPA');
  const [selectedCertMap, setSelectedCertMap] = useState<Record<string, number>>({});

  const getFileUrl = (item: any): string => {
    if (!item) return '';
    if (item.certificateFile) return item.certificateFile;
    if (item.proofDocument) return item.proofDocument;
    if (item.certificateUrl) return item.certificateUrl;
    if (item.fileUrl) return item.fileUrl;
    if (item.appointmentLetter) return item.appointmentLetter;
    if (item.reportUrl) return item.reportUrl;
    if (Array.isArray(item.supportingDocuments) && item.supportingDocuments.length > 0) return item.supportingDocuments[0];
    if (item.demoUrl) return item.demoUrl;
    if (item.repositoryUrl) return item.repositoryUrl;
    return '';
  };

  const isEventOrCertMetric = (metric: string | null) => {
    if (!metric) return false;
    return ['certifications', 'projects', 'extracurricular', 'cocurricular', 'sports', 'managerial', 'nss', 'higherStudies', 'coding'].includes(metric);
  };

  const getStudentSubmissionsForMetric = (stud: any, metric: string | null) => {
    if (!stud || !metric) return [];
    if (metric === 'certifications') {
      return [...(stud.certifications || []), ...(stud.achievements?.filter((a: any) => a.type === 'CERTIFICATION') || [])];
    }
    if (metric === 'projects') {
      return [...(stud.projects || []), ...(stud.achievements?.filter((a: any) => a.type === 'PROJECT') || [])];
    }
    if (metric === 'extracurricular') {
      return [...(stud.extraCurriculars || []), ...(stud.achievements?.filter((a: any) => String(a.type || '').toUpperCase().includes('EXTRA')) || [])];
    }
    if (metric === 'cocurricular') {
      return [...(stud.coCurriculars || []), ...(stud.achievements?.filter((a: any) => String(a.type || '').toUpperCase().includes('CO_')) || [])];
    }
    if (metric === 'sports') {
      return [...(stud.sportsActivities || []), ...(stud.achievements?.filter((a: any) => String(a.type || '').toUpperCase().includes('SPORT')) || [])];
    }
    if (metric === 'managerial') {
      return [...(stud.leadershipActivities || []), ...(stud.achievements?.filter((a: any) => String(a.type || '').toUpperCase().includes('LEADER')) || [])];
    }
    if (metric === 'nss') {
      return (stud.extraCurriculars || []).filter((c: any) => String(c.activityName || c.description || '').match(/nss|ncc/i));
    }
    if (metric === 'higherStudies') {
      return (stud.certifications || []).filter((c: any) => String(c.title || c.issuer || '').match(/gre|ielts|toefl|gate/i));
    }
    return [
      ...(stud.certifications || []),
      ...(stud.projects || []),
      ...(stud.extraCurriculars || []),
      ...(stud.coCurriculars || []),
      ...(stud.sportsActivities || []),
      ...(stud.leadershipActivities || []),
      ...(stud.achievements || []),
    ];
  };

  // Pagination states
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 50;

  useEffect(() => {
    setCurrentPage(1);
  }, [searchText, pbMetric, pbPath, sortField, sortOrder]);

  const fetchPbDrilldown = async (metric: string, path: string[]) => {
    setPbLoading(true);
    try {
      const pathRange = path.length > 0 ? path[0] : '';
      let query = `/analytics/institution/drilldown?metric=${metric}`;
      
      if (pathRange) {
        query += `&range=${encodeURIComponent(pathRange)}&directStudents=true`;
      }

      const pathYear = path.length > 2 ? path[2] : filterYear;
      if (pathYear) query += `&year=${pathYear}`;
      if (filterDept) query += `&department=${encodeURIComponent(filterDept)}`;
      
      const res = await apiFetch(query);
      setPbData(res.data || []);
      setPbLevel(res.level || (pathRange ? 'student' : 'distribution'));
    } catch (err) {
      console.error('Error fetching PB drilldown:', err);
    } finally {
      setPbLoading(false);
    }
  };

  // Fetch student list directly from a distribution row (bypasses dept/year levels)
  const fetchDirectStudentList = async (rangeValue: string) => {
    if (!pbMetric) return;
    setPbPath([rangeValue]);
  };

  useEffect(() => {
    if (pbMetric) {
      fetchPbDrilldown(pbMetric, pbPath);
    } else {
      setPbData([]);
      setPbLevel('distribution');
    }
  }, [pbMetric, pbPath, filterYear, filterDept]);

  const handleBreadcrumbClick = (index: number) => {
    if (index === -1) {
      setPbPath([]);
    } else {
      setPbPath(pbPath.slice(0, index + 1));
    }
  };

  const handleItemClick = (itemValue: string) => {
    setPbPath([...pbPath, itemValue]);
  };

  const handleExitDrilldown = () => {
    setPbMetric(null);
    setPbPath([]);
    setSearchText('');
  };

  const getMetricLabel = (metric: string) => {
    switch (metric) {
      case 'placementReady': return 'Placement Readiness';
      case 'cgpa': return 'Academic CGPA';
      case 'attendance': return 'Attendance Analysis';
      case 'backlogs': return 'Backlog Analysis';
      case 'certifications': return 'Certifications';
      case 'internships': return 'Internship Analytics';
      case 'projects': return 'Project Analytics';
      case 'coding': return 'Coding Challenges';
      case 'placementDashboard': return 'Placement Performance';
      case 'risk': return 'Risk Analysis';
      case 'higherStudies': return 'Higher Studies Readiness';
      case 'extracurricular': return 'Extra-Curricular Activities';
      case 'cocurricular': return 'Co-Curricular Activities';
      case 'sports': return 'Sports Participants';
      case 'managerial': return 'Managerial & Leadership';
      case 'nss': return 'NSS / NCC Services';
      default: return metric;
    }
  };

  const fetchInstData = async (isInitial = false) => {
    try {
      let query = '/analytics/institution/dashboard?';
      const params = new URLSearchParams();
      if (filterYear) params.append('year', filterYear);
      if (filterDept) params.append('department', filterDept);
      query += params.toString();

      if (isInitial) {
        setLoading(true);
      }
      const res = await apiFetch(query);
      setData(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const cached = getCachedData(`/analytics/institution/dashboard?${new URLSearchParams({...(filterYear ? {year: filterYear} : {}), ...(filterDept ? {department: filterDept} : {})}).toString()}`);
    if (cached) {
      setData(cached);
      setLoading(false);
      fetchInstData(false); // refresh in background
    } else {
      fetchInstData(true);
    }
    const interval = setInterval(() => fetchInstData(false), 60000);
    return () => clearInterval(interval);
  }, [filterYear, filterDept]);


  const handleSort = (field: string) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
  };

  const renderSortHeader = (field: string, label: string) => {
    const isSorted = sortField === field;
    return (
      <button 
        onClick={() => handleSort(field)}
        className="flex items-center gap-1 hover:text-primary transition-colors focus:outline-none font-bold"
      >
        <span>{label}</span>
        <ArrowUpDown className={`h-3 w-3 ${isSorted ? 'text-primary' : 'text-slate-450'}`} />
      </button>
    );
  };

  const getFilteredAndSortedData = () => {
    let result = [...pbData];

    if (pbMetric === 'attendance') {
      const lower = searchText.trim().toLowerCase();
      const belowMatch = lower.match(/(?:below|<)\s*(\d+(?:\.\d+)?)/i);
      const numericBelowMatch = lower.match(/^(\d+(?:\.\d+)?)$/);
      const rangeMatch = lower.match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/);

      if (belowMatch) {
        const maxVal = parseFloat(belowMatch[1]);
        result = result.filter(stud => (stud.attendancePct || 0) < maxVal);
      } else if (rangeMatch) {
        const minVal = parseFloat(rangeMatch[1]);
        const maxVal = parseFloat(rangeMatch[2]);
        result = result.filter(stud => (stud.attendancePct || 0) >= minVal && (stud.attendancePct || 0) <= maxVal);
      } else if (numericBelowMatch && !lower.includes('roll')) {
        const maxVal = parseFloat(numericBelowMatch[1]);
        if (maxVal <= 100) {
          result = result.filter(stud => (stud.attendancePct || 0) < maxVal);
        } else if (searchText) {
          result = result.filter(stud => 
            stud.rollNumber?.toLowerCase().includes(lower) ||
            stud.name?.toLowerCase().includes(lower) ||
            stud.email?.toLowerCase().includes(lower)
          );
        }
      } else if (searchText) {
        result = result.filter(stud => 
          stud.rollNumber?.toLowerCase().includes(lower) ||
          stud.name?.toLowerCase().includes(lower) ||
          stud.email?.toLowerCase().includes(lower)
        );
      }
    } else if (searchText) {
      const lower = searchText.toLowerCase();
      result = result.filter(stud => 
        stud.rollNumber?.toLowerCase().includes(lower) ||
        stud.name?.toLowerCase().includes(lower) ||
        stud.email?.toLowerCase().includes(lower)
      );
    }

    result.sort((a, b) => {
      let aVal = a[sortField];
      let bVal = b[sortField];

      if (sortField === 'cgpa') {
        aVal = a.cgpa || 0;
        bVal = b.cgpa || 0;
      } else if (sortField === 'attendancePct') {
        aVal = a.attendancePct || 0;
        bVal = b.attendancePct || 0;
      } else if (sortField === 'overallScore') {
        aVal = a.overallScore || 0;
        bVal = b.overallScore || 0;
      }

      if (aVal === undefined || aVal === null) return 1;
      if (bVal === undefined || bVal === null) return -1;

      if (typeof aVal === 'string') {
        return sortOrder === 'asc' 
          ? aVal.localeCompare(bVal)
          : bVal.localeCompare(aVal);
      } else {
        return sortOrder === 'asc' 
          ? (aVal > bVal ? 1 : -1)
          : (bVal > aVal ? 1 : -1);
      }
    });

    return result;
  };

  const sortedStudents = getFilteredAndSortedData();
  const totalPages = Math.ceil(sortedStudents.length / pageSize) || 1;

  const paginatedStudents = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedStudents.slice(start, start + pageSize);
  }, [sortedStudents, currentPage, pageSize]);

  const formatExcelPreviewLink = (subs: any[]) => {
    if (!subs || subs.length === 0) return 'No File';
    const origin = window.location.origin;
    if (subs.length === 1) {
      const rawUrl = getFileUrl(subs[0]);
      if (!rawUrl) return 'No File';
      const fullUrl = rawUrl.startsWith('http') ? rawUrl : `${origin}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
      return `=HYPERLINK("${fullUrl}", "Preview Certificate")`;
    }
    
    const links = subs.map((sub: any, i: number) => {
      const rawUrl = getFileUrl(sub);
      if (!rawUrl) return null;
      const fullUrl = rawUrl.startsWith('http') ? rawUrl : `${origin}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
      return `HYPERLINK("${fullUrl}", "Preview Certificate ${i + 1}")`;
    }).filter(Boolean);

    if (links.length === 0) return 'No File';
    return `=${links.join(' & ", " & ')}`;
  };

  const exportToExcel = (studentsToExport: any[], categoryName: string) => {
    const isCertMetric = isEventOrCertMetric(pbMetric);
    const excelData = studentsToExport.map(s => {
      const subs = getStudentSubmissionsForMetric(s, pbMetric);
      const certTitles = subs.map((sub: any) => sub.title || sub.certificateName || sub.activityName || sub.name || 'Certificate').join(' | ');
      const previewLinkText = formatExcelPreviewLink(subs);

      if (isCertMetric) {
        return {
          'Roll Number': s.rollNumber,
          'Name': s.name,
          'Department': s.department || '',
          'Year': s.year ? `Year ${s.year}` : '',
          'Section': s.section || '',
          'Uploaded Submissions Count': subs.length,
          'Certificate Titles': certTitles || 'None',
          'Certificate Document Preview': previewLinkText,
          'Email': s.email || ''
        };
      }

      return {
        'Roll Number': s.rollNumber,
        'Name': s.name,
        'Department': s.department || '',
        'Year': s.year ? `Year ${s.year}` : '',
        'Section': s.section || '',
        'CGPA': s.cgpa?.toFixed(2) || '0.00',
        'Attendance %': `${s.attendancePct || 0}%`,
        'Placement Readiness %': `${s.overallScore || 0}%`,
        'Email': s.email || '',
        'Current Status': s.isPlaced ? `Placed (${s.placedCompany})` : 'Not Placed'
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(excelData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Students');
    
    worksheet['!cols'] = isCertMetric ? [
      { wch: 15 },
      { wch: 25 },
      { wch: 20 },
      { wch: 10 },
      { wch: 10 },
      { wch: 22 },
      { wch: 45 },
      { wch: 30 },
      { wch: 30 }
    ] : [
      { wch: 15 },
      { wch: 25 },
      { wch: 20 },
      { wch: 10 },
      { wch: 10 },
      { wch: 10 },
      { wch: 15 },
      { wch: 20 },
      { wch: 30 },
      { wch: 20 }
    ];

    XLSX.writeFile(workbook, `Student_Registry_${categoryName.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  const exportToPDF = (studentsToExport: any[], categoryName: string) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    const origin = window.location.origin;

    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>${categoryName} - Certificates Report</title>
        <style>
          body { font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; margin: 20px; color: #0f172a; background: #fff; }
          .header { text-align: center; border-bottom: 2px solid #0d9488; padding-bottom: 12px; margin-bottom: 20px; }
          .header h1 { margin: 0; font-size: 20px; color: #0f172a; text-transform: uppercase; letter-spacing: 1px; }
          .header p { margin: 4px 0 0 0; font-size: 12px; color: #64748b; font-weight: 600; }
          .meta-bar { display: flex; justify-content: space-between; font-size: 11px; color: #475569; font-weight: 600; background: #f8fafc; padding: 10px 14px; border-radius: 8px; margin-bottom: 16px; border: 1px solid #e2e8f0; }
          table { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 10px; }
          th { background: #0d9488; color: #ffffff; text-align: left; padding: 8px 10px; font-weight: 700; font-size: 10px; text-transform: uppercase; letter-spacing: 0.5px; }
          td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
          tr:nth-child(even) { background-color: #f8fafc; }
          .badge { display: inline-block; padding: 2px 8px; background: #ccfbf1; color: #0f766e; border-radius: 6px; font-weight: 800; font-size: 10.5px; border: 1px solid #99f6e4; }
          .cert-list { margin: 0; padding-left: 16px; }
          .cert-item { margin-bottom: 6px; }
          .cert-title { font-weight: 700; color: #0f172a; font-size: 11px; }
          .cert-link { display: inline-block; margin-top: 2px; color: #0284c7; font-weight: 700; text-decoration: underline; font-size: 10.5px; }
          .footer { margin-top: 24px; text-align: center; font-size: 10px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 8px; }
          @media print {
            body { margin: 0; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>VFSTR AEPS System - ${categoryName} Report</h1>
          <p>Comprehensive Student Certificates & Submissions Summary</p>
        </div>
        <div class="meta-bar">
          <span>Report Date: ${new Date().toLocaleDateString()} ${new Date().toLocaleTimeString()}</span>
          <span>Total Filtered Students: ${studentsToExport.length}</span>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width: 4%;">#</th>
              <th style="width: 14%;">Roll Number</th>
              <th style="width: 18%;">Student Name</th>
              <th style="width: 16%;">Department</th>
              <th style="width: 10%;">Year / Sec</th>
              <th style="width: 13%;">Submissions</th>
              <th style="width: 25%;">Uploaded Certificates & Document Links</th>
            </tr>
          </thead>
          <tbody>
            ${studentsToExport.map((s, idx) => {
              const subs = getStudentSubmissionsForMetric(s, pbMetric);
              return `
                <tr>
                  <td>${idx + 1}</td>
                  <td><strong>${s.rollNumber}</strong></td>
                  <td><strong>${s.name}</strong></td>
                  <td>${s.department || 'N/A'}</td>
                  <td>Year ${s.year || '-'} (${s.section || '-'})</td>
                  <td><span class="badge">${subs.length} Uploaded</span></td>
                  <td>
                    ${subs.length > 0 ? `
                      <ol class="cert-list">
                        ${subs.map((sub: any) => {
                          const rawUrl = getFileUrl(sub);
                          const fullUrl = rawUrl ? (rawUrl.startsWith('http') ? rawUrl : `${origin}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`) : '';
                          const title = sub.title || sub.certificateName || sub.activityName || sub.name || 'Certificate';
                          return `
                            <li class="cert-item">
                              <span class="cert-title">${title}</span>
                              ${sub.level || sub.category ? `<span style="color:#64748b; font-size:9.5px;"> (${sub.level || sub.category})</span>` : ''}
                              ${fullUrl ? `<br/><a href="${fullUrl}" target="_blank" class="cert-link">Preview Certificate</a>` : ''}
                            </li>
                          `;
                        }).join('')}
                      </ol>
                    ` : '<span style="color:#94a3b8; font-style:italic;">No files uploaded</span>'}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
        <div class="footer">
          VFSTR AEPS System &bull; Executive Student Registry Report
        </div>
        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
            }, 400);
          };
        </script>
      </body>
      </html>
    `;

    printWindow.document.write(htmlContent);
    printWindow.document.close();
  };

  const handleCreateUserSubmit = async (newUser: any) => {
    setCreateUserLoading(true);
    setCreateUserMsg('');
    try {
      const res = await apiFetch('/auth/admin/create-user', {
        method: 'POST',
        bodyData: newUser,
      });
      setCreateUserMsg(`✅ User "${res.user.name}" created successfully! Password: password123`);
    } catch (err: any) {
      setCreateUserMsg(`❌ Failed: ${err.message}`);
    } finally {
      setCreateUserLoading(false);
    }
  };

  if (loading && !data) {
    return <PageSkeleton />;
  }

  const summary = data?.summary || {};
  const comparison = data?.departmentsComparison || [];

  const cgpaDistribution = data?.cgpaDistribution || [];
  const attendanceTrend = data?.attendanceTrend || [];
  const activityPercentage = data?.activityPercentage || [];
  const academicPerformanceMix = data?.academicPerformanceMix || [];
  const crtPerformanceDistribution = data?.crtPerformanceDistribution || [];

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

      {/* Global Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Academic Year Filter */}
        <div className="space-y-1">
          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Academic Year</label>
          <select
            value={filterYear}
            onChange={(e) => setFilterYear(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer focus:outline-none focus:border-primary transition-all"
          >
            <option value="">All Years</option>
            <option value="1">1st Year</option>
            <option value="2">2nd Year</option>
            <option value="3">3rd Year</option>
            <option value="4">4th Year</option>
          </select>
        </div>

        {/* Branch / Department Filter */}
        <div className="space-y-1">
          <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Branch</label>
          <select
            value={filterDept}
            onChange={(e) => setFilterDept(e.target.value)}
            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer focus:outline-none focus:border-primary transition-all"
          >
            <option value="">All Branches</option>
            {comparison.map((dept: any) => (
              <option key={dept.department} value={dept.department}>
                {dept.department}
              </option>
            ))}
          </select>
        </div>

      </div>

      <InstitutionExecutiveKpiSummary
        year={filterYear}
        branch={filterDept}
      />

      {showCreateUser ? (
        <CreateUserForm
          onSubmit={handleCreateUserSubmit}
          loading={createUserLoading}
          message={createUserMsg}
        />
      ) : pbMetric ? (
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-6">
          {/* Panel Header with Card Filters */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <Target className="h-4.5 w-4.5 text-primary" />
                {getMetricLabel(pbMetric)} Drill-Down Analysis
              </h2>
              {/* Breadcrumb Trail */}
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 font-semibold">
                <button 
                  onClick={() => handleBreadcrumbClick(-1)} 
                  className="hover:text-primary transition-colors hover:underline"
                >
                  Institution
                </button>
                {pbPath.map((segment, idx) => (
                  <React.Fragment key={idx}>
                    <span className="text-slate-400">/</span>
                    <button
                      disabled={idx === pbPath.length - 1}
                      onClick={() => handleBreadcrumbClick(idx)}
                      className={`transition-colors ${idx === pbPath.length - 1 ? 'text-slate-800 font-bold' : 'hover:text-primary hover:underline'}`}
                    >
                      {segment}
                    </button>
                  </React.Fragment>
                ))}
              </div>
            </div>

            {/* Quick Card Filters for Year & Branch */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl shadow-2xs">
                <Filter className="h-3.5 w-3.5 text-slate-400" />
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Year:</span>
                <select
                  value={filterYear}
                  onChange={(e) => setFilterYear(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
                >
                  <option value="">All Years</option>
                  <option value="1">1st Year</option>
                  <option value="2">2nd Year</option>
                  <option value="3">3rd Year</option>
                  <option value="4">4th Year</option>
                </select>
              </div>

              <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl shadow-2xs">
                <Building2 className="h-3.5 w-3.5 text-slate-400" />
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Branch:</span>
                <select
                  value={filterDept}
                  onChange={(e) => setFilterDept(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer max-w-[140px] truncate"
                >
                  <option value="">All Branches</option>
                  {comparison.map((dept: any) => (
                    <option key={dept.department} value={dept.department}>
                      {dept.department}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={handleExitDrilldown}
                className="px-3.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all shadow-2xs"
              >
                Exit Drill-Down
              </button>
            </div>
          </div>

          {pbLoading ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-3">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent"></div>
              <span className="text-xs text-slate-400 font-medium">Fetching registry drill-down data...</span>
            </div>
          ) : pbLevel === 'student' ? (
            <div className="space-y-4">
              {/* Distribution Graphs for Attendance Drill-Down */}
              {pbMetric === 'attendance' && pbData.length > 0 && (
                <div className="bg-slate-50/70 p-4 border border-slate-200 rounded-2xl space-y-3">
                  <div className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
                    <TrendingUp className="h-4 w-4 text-blue-600" />
                    Current Semester Attendance Overview Graphs
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Doughnut Chart */}
                    <div className="bg-white p-3 rounded-xl border border-slate-200 h-56 flex flex-col justify-between">
                      <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest text-center">
                        Doughnut Share
                      </h4>
                      <div className="h-44 w-full relative flex items-center justify-center">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={pbData}
                              cx="50%"
                              cy="50%"
                              innerRadius={45}
                              outerRadius={65}
                              paddingAngle={3}
                              dataKey="count"
                            >
                              {pbData.map((_, index) => {
                                const hexColors = ['#10b981', '#0d9488', '#3b82f6', '#f59e0b', '#ef4444'];
                                return <Cell key={`cell-${index}`} fill={hexColors[index % hexColors.length]} />;
                              })}
                            </Pie>
                            <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '8px' }} />
                          </PieChart>
                        </ResponsiveContainer>
                        <div className="absolute text-center flex flex-col items-center justify-center">
                          <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">Total</span>
                          <span className="text-lg font-black text-slate-800 leading-none">
                            {pbData.reduce((acc, curr) => acc + curr.count, 0)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Bar Chart */}
                    <div className="bg-white p-3 rounded-xl border border-slate-200 h-56 flex flex-col justify-between">
                      <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest text-center">
                        Bar Distribution
                      </h4>
                      <div className="h-44 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={pbData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                            <XAxis dataKey="name" stroke="#64748b" fontSize={9} />
                            <YAxis stroke="#64748b" fontSize={9} />
                            <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '8px' }} />
                            <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                              {pbData.map((_, index) => {
                                const hexColors = ['#10b981', '#0d9488', '#3b82f6', '#f59e0b', '#ef4444'];
                                return <Cell key={`cell-${index}`} fill={hexColors[index % hexColors.length]} />;
                              })}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Dynamic Attendance Preset & Below Threshold Filter Bar */}
              {pbMetric === 'attendance' && (
                <div className="bg-blue-50/80 border border-blue-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
                      <Target className="h-4 w-4 text-blue-600" />
                      Dynamic Attendance Range & Threshold Filter
                    </span>
                    <span className="text-[10px] text-blue-700 font-bold">
                      Select preset range or type any custom threshold (e.g. Below 65%)
                    </span>
                  </div>

                  {/* Preset Pills */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { label: 'All Students', val: '' },
                      { label: '95-100%', val: '95-100%' },
                      { label: '90-95%', val: '90-95%' },
                      { label: '85-90%', val: '85-90%' },
                      { label: '75-85%', val: '75-85%' },
                      { label: 'Below 75%', val: 'Below 75%' },
                      { label: 'Below 65%', val: 'Below 65%' },
                      { label: 'Below 50%', val: 'Below 50%' },
                    ].map(pill => (
                      <button
                        key={pill.label}
                        onClick={() => setSearchText(pill.val)}
                        className={`px-3 py-1 text-xs font-bold rounded-lg border transition-all ${
                          searchText === pill.val
                            ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                            : 'bg-white text-blue-900 border-blue-200 hover:bg-blue-100'
                        }`}
                      >
                        {pill.label}
                      </button>
                    ))}
                  </div>

                  {/* Custom Threshold Input */}
                  <div className="flex flex-col sm:flex-row items-center gap-2 pt-1">
                    <label className="text-[11px] font-bold text-slate-700 whitespace-nowrap">Custom Threshold / Range:</label>
                    <input
                      type="text"
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      placeholder="Type e.g. Below 60%, <65, 80-90% or Roll No..."
                      className="w-full sm:w-80 px-3 py-1.5 bg-white border border-blue-300 rounded-lg text-xs font-semibold text-slate-800 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600"
                    />
                    {searchText && (
                      <button
                        onClick={() => setSearchText('')}
                        className="px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-lg text-xs font-bold transition-all"
                      >
                        Reset Filter
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Search & Export Controls Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/90 p-4 rounded-2xl border border-slate-200 shadow-xs">
                <div className="relative flex-1 max-w-md">
                  <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Search by Roll Number, Name or Email..."
                    className="w-full pl-9 pr-4 py-2 bg-white border border-slate-250 rounded-xl text-xs font-semibold text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary shadow-2xs"
                  />
                </div>
                <div className="flex items-center gap-2.5">
                  <button
                    onClick={() => exportToPDF(sortedStudents, pbPath[pbPath.length - 1] || getMetricLabel(pbMetric))}
                    title="Download 1 consolidated PDF report containing all student certificates & document links"
                    className="flex items-center justify-center gap-2 px-4 py-2 bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white font-extrabold text-xs rounded-xl transition-all shadow-md active:scale-95 cursor-pointer"
                  >
                    <FileText className="h-4 w-4" /> Export All Certificates (PDF)
                  </button>
                  <button
                    onClick={() => exportToExcel(sortedStudents, pbPath[pbPath.length - 1] || getMetricLabel(pbMetric))}
                    title="Export complete student details & certificate links to Excel"
                    className="flex items-center justify-center gap-2 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl transition-all shadow-xs active:scale-95 cursor-pointer"
                  >
                    <Download className="h-4 w-4 text-emerald-400" /> Export Excel
                  </button>
                </div>
              </div>

              {/* Student count badge */}
              <div className="flex items-center gap-2 px-1 mb-1">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Showing</span>
                <span className="px-2 py-0.5 bg-primary/10 text-primary font-black text-xs rounded-full">{sortedStudents.length} Students</span>
              </div>

              {/* Student registry drill-down table */}
              <div className="overflow-x-auto border border-slate-150 rounded-xl bg-white shadow-sm">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50/75 border-b border-slate-200 text-slate-500 font-bold text-[11px] uppercase tracking-wider">
                      <th className="py-3.5 px-4 whitespace-nowrap min-w-[120px]">{renderSortHeader('rollNumber', 'Roll Number')}</th>
                      <th className="py-3.5 px-4 whitespace-nowrap min-w-[160px]">{renderSortHeader('name', 'Student Name')}</th>
                      <th className="py-3.5 px-4 whitespace-nowrap min-w-[90px] font-bold text-slate-500">Dept</th>
                      <th className="py-3.5 px-4 whitespace-nowrap min-w-[80px] font-bold text-slate-500">Year</th>
                      <th className="py-3.5 px-4 whitespace-nowrap min-w-[80px] font-bold text-slate-500">Section</th>
                      {isEventOrCertMetric(pbMetric) ? (
                        <>
                          <th className="py-3.5 px-4 whitespace-nowrap min-w-[160px] font-bold text-[#0d9488]">Uploaded Submissions</th>
                          <th className="py-3.5 px-4 min-w-[260px] max-w-[320px] font-bold text-slate-700">Certificate / Event Titles</th>
                          <th className="py-3.5 px-4 whitespace-nowrap min-w-[240px] text-right font-bold text-slate-700">Action / Certificate Preview</th>
                        </>
                      ) : (
                        <>
                          {pbMetric !== 'attendance' && <th className="py-3.5 px-4 whitespace-nowrap min-w-[90px]">{renderSortHeader('cgpa', 'CGPA')}</th>}
                          {pbMetric !== 'cgpa' && <th className="py-3.5 px-4 whitespace-nowrap min-w-[160px]">{renderSortHeader('attendancePct', 'Current Sem Attendance')}</th>}
                          <th className="py-3.5 px-4 whitespace-nowrap min-w-[120px]">{renderSortHeader('overallScore', 'Placement %')}</th>
                          <th className="py-3.5 px-4 whitespace-nowrap min-w-[150px] font-bold text-slate-500">Status / Backlogs</th>
                          <th className="py-3.5 px-4 whitespace-nowrap min-w-[100px] text-right font-bold text-slate-500">Action</th>
                        </>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700 font-semibold">
                    {paginatedStudents.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-12 text-center text-slate-400 italic font-medium">No students match the current filters or search term.</td>
                      </tr>
                    ) : (
                      paginatedStudents.map((stud) => {
                        const isCertMetric = isEventOrCertMetric(pbMetric);
                        const submissions = getStudentSubmissionsForMetric(stud, pbMetric);
                        const selectedIdx = selectedCertMap[stud._id] || 0;
                        const activeSub = submissions[selectedIdx] || submissions[0];
                        const fileUrl = getFileUrl(activeSub);

                        return (
                          <tr key={stud._id} className="hover:bg-slate-50/50 transition-colors">
                            <td className="py-3 px-4 whitespace-nowrap font-bold text-slate-700">{stud.rollNumber}</td>
                            <td className="py-3 px-4 whitespace-nowrap font-extrabold text-slate-900">{stud.name}</td>
                            <td className="py-3 px-4 whitespace-nowrap text-slate-600 font-bold">{stud.department || '—'}</td>
                            <td className="py-3 px-4 whitespace-nowrap text-slate-600 font-bold">{stud.year ? `Year ${stud.year}` : '—'}</td>
                            <td className="py-3 px-4 whitespace-nowrap"><span className="px-2 py-0.5 bg-slate-100 rounded text-slate-650 font-bold">{stud.section || '—'}</span></td>
                            
                            {isCertMetric ? (
                              <>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-black rounded-lg border border-[#0d9488]/30 bg-teal-50 text-teal-800 shadow-2xs">
                                    <Award className="h-3.5 w-3.5 text-[#0d9488]" />
                                    {submissions.length} {submissions.length === 1 ? 'Submission' : 'Submissions'}
                                  </span>
                                </td>
                                <td className="py-3 px-4 min-w-[260px] max-w-[320px]">
                                  {submissions.length > 1 ? (
                                    <div className="space-y-1">
                                      <span className="text-[9px] font-extrabold text-slate-500 uppercase tracking-wider block whitespace-nowrap">
                                        SELECT CERTIFICATE ({submissions.length}):
                                      </span>
                                      <select
                                        value={selectedIdx}
                                        onChange={(e) => setSelectedCertMap(prev => ({ ...prev, [stud._id]: Number(e.target.value) }))}
                                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 focus:outline-none focus:border-primary shadow-xs truncate cursor-pointer"
                                      >
                                        {submissions.map((sub: any, idx: number) => {
                                          const title = sub.title || sub.certificateName || sub.activityName || sub.name || `Certificate ${idx + 1}`;
                                          return (
                                            <option key={sub._id || idx} value={idx}>
                                              {idx + 1}. {title}
                                            </option>
                                          );
                                        })}
                                      </select>
                                    </div>
                                  ) : submissions.length === 1 ? (
                                    <div className="min-w-0 max-w-[300px]">
                                      <span className="text-xs font-bold text-slate-800 truncate block" title={activeSub?.title || activeSub?.certificateName || activeSub?.activityName}>
                                        {activeSub?.title || activeSub?.certificateName || activeSub?.activityName || '1 Certificate'}
                                      </span>
                                      {activeSub?.level || activeSub?.category ? (
                                        <span className="text-[10px] text-slate-500 font-semibold block truncate">{activeSub.level || activeSub.category}</span>
                                      ) : null}
                                    </div>
                                  ) : (
                                    <span className="text-xs text-slate-400 italic font-medium">No files uploaded</span>
                                  )}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap text-right">
                                  <div className="flex items-center justify-end gap-2">
                                    {fileUrl ? (
                                      <button
                                        onClick={() => setDocPreview({
                                          url: fileUrl,
                                          title: `${stud.name} - ${activeSub?.title || activeSub?.certificateName || activeSub?.activityName || 'Certificate'}`
                                        })}
                                        title="Preview Selected Certificate / Proof Document"
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0d9488] hover:bg-[#0d9488]/90 text-white font-extrabold text-[11px] rounded-lg transition-all shadow-xs active:scale-95 shrink-0"
                                      >
                                        <Eye className="h-3.5 w-3.5" /> Preview Certificate
                                      </button>
                                    ) : null}
                                    <button
                                      onClick={() => setActiveStudent(stud)}
                                      title="View Full Profile"
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px] rounded-lg transition-all shrink-0"
                                    >
                                      Full Profile
                                    </button>
                                  </div>
                                </td>
                              </>
                            ) : (
                              <>
                                {pbMetric !== 'attendance' && <td className="py-3 px-4 whitespace-nowrap text-slate-850 font-bold">{stud.cgpa?.toFixed(2) || '0.00'}</td>}
                                {pbMetric !== 'cgpa' && (
                                  <td className="py-3 px-4 whitespace-nowrap">
                                    <span className={`px-2.5 py-1 text-xs font-black rounded-lg border ${
                                      (stud.attendancePct || 0) >= 85 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                                      (stud.attendancePct || 0) >= 75 ? 'bg-blue-50 text-blue-700 border-blue-200' :
                                      'bg-rose-50 text-rose-700 border-rose-200 font-extrabold'
                                    }`}>
                                      {(stud.attendancePct || 0).toFixed(1)}%
                                    </span>
                                  </td>
                                )}
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <div className="flex items-center gap-2">
                                    <span className="font-bold text-slate-750">{stud.overallScore || 0}%</span>
                                    <div className="w-12 bg-slate-100 h-1.5 rounded-full overflow-hidden shrink-0">
                                      <div 
                                        className="h-full rounded-full" 
                                        style={{ 
                                          width: `${stud.overallScore || 0}%`,
                                          backgroundColor: 
                                            (stud.overallScore || 0) === 100 ? '#10b981' :
                                            (stud.overallScore || 0) >= 90 ? '#0d9488' :
                                            (stud.overallScore || 0) >= 80 ? '#3b82f6' :
                                            (stud.overallScore || 0) >= 70 ? '#f59e0b' : '#ef4444'
                                        }} 
                                      />
                                    </div>
                                  </div>
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <div className="space-y-1">
                                    {stud.isPlaced ? (
                                      <span className="inline-block text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.75 rounded-full border border-emerald-200">
                                        Placed ({stud.placedCompany})
                                      </span>
                                    ) : (
                                      <span className="inline-block text-[10px] font-bold text-blue-700 bg-blue-50 px-2.5 py-0.75 rounded-full border border-blue-200">
                                        Not Placed
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap text-right">
                                  <button
                                    onClick={() => setActiveStudent(stud)}
                                    title="View Student Full Profile & Details"
                                    className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px] rounded-lg transition-all"
                                  >
                                    <Eye className="h-3.5 w-3.5" /> Full Profile
                                  </button>
                                </td>
                              </>
                            )}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Table Pagination Bar */}
              {sortedStudents.length > 0 && (
                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white px-4 py-3 border border-slate-200 rounded-xl shadow-xs">
                  <div className="text-xs text-slate-500 font-semibold">
                    Showing <span className="font-extrabold text-slate-900">{(currentPage - 1) * pageSize + 1}</span> to <span className="font-extrabold text-slate-900">{Math.min(currentPage * pageSize, sortedStudents.length)}</span> of <span className="font-extrabold text-slate-900">{sortedStudents.length}</span> Students
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                      disabled={currentPage === 1}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-xs rounded-lg transition-all"
                    >
                      ← Previous
                    </button>
                    <span className="text-xs font-bold text-slate-700 px-2">
                      Page <span className="text-primary font-black">{currentPage}</span> of {totalPages}
                    </span>
                    <button
                      onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                      disabled={currentPage === totalPages}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 disabled:opacity-40 disabled:cursor-not-allowed font-bold text-xs rounded-lg transition-all"
                    >
                      Next →
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Category distribution checklist on the left */}
              <div className="lg:col-span-1 space-y-3">
                <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest border-b border-slate-100 pb-2 mb-1">
                  Ranges & Categories
                </h3>
                <div className="space-y-3">
                  {pbData.map((item, idx) => {
                    const colors = [
                      { bg: 'bg-emerald-50/70 border-emerald-200 hover:border-emerald-450', text: 'text-emerald-800', progress: 'bg-[#10b981]' },
                      { bg: 'bg-teal-50/70 border-teal-200 hover:border-teal-450', text: 'text-teal-800', progress: 'bg-[#0d9488]' },
                      { bg: 'bg-blue-50/70 border-blue-200 hover:border-blue-450', text: 'text-blue-800', progress: 'bg-[#3b82f6]' },
                      { bg: 'bg-amber-50/70 border-amber-200 hover:border-amber-450', text: 'text-amber-800', progress: 'bg-[#f59e0b]' },
                      { bg: 'bg-rose-50/70 border-rose-200 hover:border-rose-450', text: 'text-rose-800', progress: 'bg-[#ef4444]' }
                    ];
                    const design = colors[idx % colors.length];

                    return (
                      <div
                        key={idx}
                        onClick={() => handleItemClick(item.value || item.name)}
                        className={`p-4 rounded-xl border cursor-pointer hover:shadow-md transition-all duration-200 flex flex-col justify-between space-y-2.5 ${design.bg}`}
                      >
                        <div className="flex items-center justify-between">
                          <span className={`text-xs font-black uppercase tracking-wider ${design.text}`}>{item.name}</span>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); fetchDirectStudentList(item.value || item.name); }}
                            title="Click to view student list directly"
                            className={`text-xs font-black ${design.text} underline underline-offset-2 decoration-dotted hover:opacity-70 transition-opacity focus:outline-none`}
                          >
                            {item.count} Students →
                          </button>
                        </div>
                        <div className="space-y-1">
                          <div className="w-full bg-slate-200/60 h-2 rounded-full overflow-hidden">
                            <div className={`h-full rounded-full ${design.progress}`} style={{ width: `${item.pct}%` }} />
                          </div>
                          <span className="text-[9.5px] text-slate-500 font-bold block text-right">{item.pct}% of total filtered students</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Graphic distributions on the right */}
              <div className="lg:col-span-2 space-y-4 bg-slate-50/50 p-5 border border-slate-100 rounded-2xl">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {/* Doughnut Chart */}
                  <div className="h-64 flex flex-col justify-between">
                    <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest text-center">
                      Doughnut Share
                    </h3>
                    <div className="h-52 w-full mt-2 relative flex items-center justify-center">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={pbData}
                            cx="50%"
                            cy="50%"
                            innerRadius={55}
                            outerRadius={75}
                            paddingAngle={3}
                            dataKey="count"
                          >
                            {pbData.map((_, index) => {
                              const hexColors = ['#10b981', '#0d9488', '#3b82f6', '#f59e0b', '#ef4444'];
                              return <Cell key={`cell-${index}`} fill={hexColors[index % hexColors.length]} />;
                            })}
                          </Pie>
                          <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '8px' }} />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="absolute text-center flex flex-col items-center justify-center">
                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Total</span>
                        <span className="text-xl font-black text-slate-800 leading-none mt-0.5">
                          {pbData.reduce((acc, curr) => acc + curr.count, 0)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Bar Chart */}
                  <div className="h-64 flex flex-col justify-between">
                    <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest text-center">
                      Bar Distribution
                    </h3>
                    <div className="h-52 w-full mt-2">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={pbData} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                          <XAxis dataKey="name" stroke="#64748b" fontSize={9} />
                          <YAxis stroke="#64748b" fontSize={9} />
                          <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '8px' }} />
                          <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                            {pbData.map((_, index) => {
                              const hexColors = ['#10b981', '#0d9488', '#3b82f6', '#f59e0b', '#ef4444'];
                              return <Cell key={`cell-${index}`} fill={hexColors[index % hexColors.length]} />;
                            })}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Interactive Department comparison matrix tool */}
          <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm hover:shadow-md transition-shadow mt-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-3 mb-6">
                <h3 className="text-xs font-bold text-slate-850 uppercase tracking-wider flex items-center gap-2">
                  <Building2 className="h-4.5 w-4.5 text-primary" /> Department Comparison Matrix
                </h3>
                {/* Metric Selector Tabs */}
                <div className="flex flex-wrap gap-1.5">
                  {['CGPA', 'Attendance', 'Placement Rate', 'Projects', 'Certifications', 'Research'].map((m) => (
                    <button
                      key={m}
                      onClick={() => setCompareMetric(m)}
                      className={`px-2.5 py-1 text-[10px] font-bold rounded-lg border transition-all ${
                        compareMetric === m
                          ? 'bg-primary border-primary text-white shadow-sm'
                          : 'bg-white border-slate-200 text-slate-650 hover:bg-slate-50'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>
              
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={comparison} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
                    <XAxis dataKey="department" stroke="#64748b" fontSize={9} tickFormatter={(d) => d.length > 20 ? d.split(' ').map((w: string) => w[0]).join('') : d} />
                    <YAxis stroke="#64748b" fontSize={10} domain={compareMetric === 'CGPA' ? [0, 10] : compareMetric === 'Attendance' || compareMetric === 'Placement Rate' ? [0, 100] : [0, 'auto']} />
                    <Tooltip contentStyle={{ backgroundColor: '#ffffff', borderColor: '#e2e8f0', color: '#0f172a', borderRadius: '8px' }} />
                    <Bar
                      dataKey={
                        compareMetric === 'CGPA' ? 'avgCGPA' :
                        compareMetric === 'Attendance' ? 'avgAttendance' :
                        compareMetric === 'Placement Rate' ? 'placementRatePct' :
                        compareMetric === 'Projects' ? 'avgProjects' :
                        compareMetric === 'Certifications' ? 'avgCertifications' :
                        'avgResearch'
                      }
                      name={compareMetric}
                      fill={
                        compareMetric === 'CGPA' ? '#8b5cf6' :
                        compareMetric === 'Attendance' ? '#3b82f6' :
                        compareMetric === 'Placement Rate' ? '#10b981' :
                        compareMetric === 'Projects' ? '#f59e0b' :
                        compareMetric === 'Certifications' ? '#ec4899' :
                        '#06b6d4'
                      }
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
          </div>

          <div className="border-l-4 border-l-purple-500 pl-3 mb-2 mt-6">
            <h2 className="text-sm font-black text-slate-800 uppercase tracking-wider">Institution-Wide Analytics & Benchmarks</h2>
            <p className="text-[10px] text-slate-500">Compare metrics against the institution-wide distributions, activities, and risk parameters.</p>
          </div>

          {/* Row 1: Compact KPI Blocks */}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {/* 1. Consolidated Backlogs Box */}
            <div 
              onClick={() => { setPbMetric('backlogs'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border-2 flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'backlogs' ? 'border-primary bg-primary/5' : 'border-rose-200'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-rose-700 uppercase tracking-wider block">BACKLOGS</span>
                  <p className="text-xl font-extrabold text-slate-800">{summary.studentsWithBacklogs || ((summary.totalIGrades || 0) + (summary.totalRGrades || 0))}</p>
                </div>
                <div className="bg-rose-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <AlertTriangle className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9.5px] text-slate-500 font-bold block">I Grade: {summary.totalIGrades || 0} | R Grade: {summary.totalRGrades || 0}</span>
                <Sparkline color="#ef4444" id="backlogs" />
              </div>
            </div>

            {/* 2. Extra-Curricular */}
            <div 
              onClick={() => { setPbMetric('extracurricular'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border-2 flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'extracurricular' ? 'border-primary bg-primary/5 shadow-md' : 'border-pink-200'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-pink-755 uppercase tracking-wider block">EXTRA-CURRICULAR</span>
                  <p className="text-xl font-extrabold text-slate-800">{summary.totalExtraCurricular || 0}</p>
                </div>
                <div className="bg-pink-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <Star className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9px] text-slate-400 block">Participants</span>
                <Sparkline color="#ec4899" id="extra" />
              </div>
            </div>

            {/* 3. Co-Curricular */}
            <div 
              onClick={() => { setPbMetric('cocurricular'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border-2 flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'cocurricular' ? 'border-primary bg-primary/5 shadow-md' : 'border-teal-200'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-teal-755 uppercase tracking-wider block">CO-CURRICULAR</span>
                  <p className="text-xl font-extrabold text-slate-800">{summary.totalCoCurricular || 0}</p>
                </div>
                <div className="bg-teal-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <Activity className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9px] text-slate-400 block">Participants</span>
                <Sparkline color="#0d9488" id="co" />
              </div>
            </div>
          </div>

          {/* Row 2: Larger Centered Placement Readiness Gauge */}
          <div className="grid grid-cols-2 md:grid-cols-[1fr_1.8fr_1fr_1fr] gap-4 items-center mt-4">

            {/* 7. Sports Participants */}
            <div 
              onClick={() => { setPbMetric('sports'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border-2 flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'sports' ? 'border-primary bg-primary/5 shadow-md' : 'border-purple-200'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-purple-750 uppercase tracking-wider block">SPORTS PARTICIPANTS</span>
                  <p className="text-xl font-extrabold text-slate-800">{summary.totalSports || 0}</p>
                </div>
                <div className="bg-purple-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <Star className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9px] text-slate-400 block">Participants</span>
                <Sparkline color="#8b5cf6" id="sports" />
              </div>
            </div>

            {/* 8. Placement Readiness Meter - Centered, Highlighted and Expanded */}
            <div 
              onClick={() => { setPbMetric('placementReady'); setPbPath([]); }}
              className={`bg-white p-5 rounded-2xl border-2 shadow-md flex flex-col justify-between min-h-[175px] col-span-2 md:col-span-1 hover:shadow-lg cursor-pointer transition-all ${pbMetric === 'placementReady' ? 'border-primary bg-primary/5' : 'border-amber-300'}`}
            >
              <div className="flex flex-col items-center justify-between h-full py-1">
                <span className="text-[10px] font-black text-amber-700 uppercase tracking-wider block text-center mb-1">Placement Readiness</span>
                <div className="relative w-full h-20 flex items-center justify-center">
                  <svg viewBox="0 0 100 55" className="w-36 h-20">
                    {/* Semicircle gauge segments */}
                    <path d="M 10 50 A 40 40 0 0 1 21.72 21.72" fill="none" stroke="#ef4444" strokeWidth="8" strokeLinecap="round" />
                    <path d="M 21.72 21.72 A 40 40 0 0 1 50 10" fill="none" stroke="#f97316" strokeWidth="8" />
                    <path d="M 50 10 A 40 40 0 0 1 78.28 21.72" fill="none" stroke="#eab308" strokeWidth="8" />
                    <path d="M 78.28 21.72 A 40 40 0 0 1 90 50" fill="none" stroke="#10b981" strokeWidth="8" strokeLinecap="round" />
                    
                    {/* Needle */}
                    <g transform="translate(50, 50)">
                      <line x1="0" y1="0" x2="32" y2="0" stroke="#1e293b" strokeWidth="4" strokeLinecap="round" transform={`rotate(${((summary.placementReadiness || 0) / 100) * 180 - 180})`} />
                      <circle cx="0" cy="0" r="5" fill="#0f172a" />
                    </g>
                  </svg>
                  <div className="absolute bottom-1 text-center">
                    <span className="text-base font-black text-slate-800">{summary.placementReadiness || 0}%</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-[7.5px] text-slate-500 font-bold px-1 mt-2 leading-tight">
                  <span className="text-red-500 truncate">🔴 &lt;50% Focus</span>
                  <span className="text-orange-500 truncate">🟠 50-70% Avg</span>
                  <span className="text-yellow-600 truncate">🟡 70-85% Good</span>
                  <span className="text-green-600 truncate">🟢 &gt;85% Excel</span>
                </div>
              </div>
            </div>

            {/* 9. Managerial */}
            <div 
              onClick={() => { setPbMetric('managerial'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border-2 flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'managerial' ? 'border-primary bg-primary/5 shadow-md' : 'border-blue-200'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-blue-755 uppercase tracking-wider block">MANAGERIAL</span>
                  <p className="text-xl font-extrabold text-slate-800">{summary.totalManagerial || 0}</p>
                </div>
                <div className="bg-blue-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <Briefcase className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9px] text-slate-400 block">Participants</span>
                <Sparkline color="#3b82f6" id="managerial" />
              </div>
            </div>

            {/* 10. NSS / NCC */}
            <div 
              onClick={() => { setPbMetric('nss'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border-2 flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'nss' ? 'border-primary bg-primary/5 shadow-md' : 'border-emerald-200'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-emerald-755 uppercase tracking-wider block">NSS / NCC</span>
                  <p className="text-xl font-extrabold text-slate-800">{summary.totalNssNcc || 0}</p>
                </div>
                <div className="bg-emerald-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <Shield className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9px] text-slate-400 block">Participants</span>
                <Sparkline color="#10b981" id="nss" />
              </div>
            </div>
          </div>

          {/* Row 3: Compact KPI Blocks */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4 mt-4">
            {/* 11. Star Coder */}
            <div 
              onClick={() => { setPbMetric('coding'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border-2 flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'coding' ? 'border-primary bg-primary/5' : 'border-rose-200'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-rose-755 uppercase tracking-wider block">STAR CODER</span>
                  <p className="text-xl font-extrabold text-slate-800">{summary.totalStarCoders || 0}</p>
                </div>
                <div className="bg-rose-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <Code className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9px] text-slate-400 block">Star Coders</span>
                <Sparkline color="#f43f5e" id="starcoder" />
              </div>
            </div>

            {/* 12. GRE / IELTS */}
            <div 
              onClick={() => { setPbMetric('higherStudies'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border-2 flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'higherStudies' ? 'border-primary bg-primary/5' : 'border-purple-200'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-purple-755 uppercase tracking-wider block">GRE / IELTS</span>
                  <p className="text-xl font-extrabold text-slate-800">{summary.totalGreIelts || 0}</p>
                </div>
                <div className="bg-purple-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <BookOpen className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9px] text-slate-400 block">Qualified Students</span>
                <Sparkline color="#8b5cf6" id="gre" />
              </div>
            </div>

            {/* 13. Certifications */}
            <div 
              onClick={() => { setPbMetric('certifications'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border-2 flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'certifications' ? 'border-primary bg-primary/5' : 'border-orange-200'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-orange-755 uppercase tracking-wider block">CERTIFICATIONS</span>
                  <p className="text-xl font-extrabold text-slate-800">{summary.totalCertifications || 0}</p>
                </div>
                <div className="bg-orange-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <Award className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9px] text-slate-500 font-bold block">
                  {summary.totalCertificationParticipants !== undefined || summary.totalCertificationsParticipants !== undefined
                    ? `${summary.totalCertificationParticipants ?? summary.totalCertificationsParticipants} Participants`
                    : 'Total Certifications'}
                </span>
                <Sparkline color="#f97316" id="certs" />
              </div>
            </div>

            {/* 14. CRT Performance */}
            <div 
              onClick={() => { setPbMetric('placementDashboard'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border-2 flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'placementDashboard' ? 'border-primary bg-primary/5' : 'border-blue-200'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-blue-755 uppercase tracking-wider block">CRT PERFORMANCE (Avg)</span>
                  <p className="text-xl font-extrabold text-slate-800">{summary.avgCrtPerformance || 0}%</p>
                </div>
                <div className="bg-blue-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <TrendingUp className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9px] text-slate-400 block">Average Score</span>
                <Sparkline color="#3b82f6" id="crt" />
              </div>
            </div>

            {/* 15. Projects */}
            <div 
              onClick={() => { setPbMetric('projects'); setPbPath([]); }}
              className={`bg-white p-4 rounded-xl border-2 flex flex-col justify-between min-h-[110px] hover:shadow-md cursor-pointer transition-all ${pbMetric === 'projects' ? 'border-primary bg-primary/5' : 'border-emerald-200'}`}
            >
              <div className="flex items-start justify-between">
                <div className="space-y-1">
                  <span className="text-[9px] font-bold text-emerald-755 uppercase tracking-wider block">PROJECTS</span>
                  <p className="text-xl font-extrabold text-slate-800">{summary.totalProjects || 0}</p>
                </div>
                <div className="bg-emerald-600 text-white p-2 rounded-full h-8 w-8 flex items-center justify-center shrink-0">
                  <FolderClosed className="h-4.5 w-4.5" />
                </div>
              </div>
              <div className="space-y-1 mt-2">
                <span className="text-[9px] text-slate-400 block">Total Projects</span>
                <Sparkline color="#10b981" id="projects" />
              </div>
            </div>
          </div>

          {/* Main Charts Area */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 my-6">
            {/* CGPA Distribution */}
            <div className="bg-white p-5 rounded-xl border border-purple-100 shadow-sm hover:shadow-md transition-shadow">
              <h3 className="text-xs font-bold text-[#8b5cf6] uppercase tracking-wider mb-4 text-center">CGPA Distribution</h3>
              <div className="h-48 w-full">
                <InstCgpaDistributionChart data={cgpaDistribution} />
              </div>
            </div>

            {/* Attendance Trend */}
            <div className="bg-white p-5 rounded-xl border border-blue-100 shadow-sm hover:shadow-md transition-shadow">
              <h3 className="text-xs font-bold text-blue-600 uppercase tracking-wider mb-4 text-center">Attendance Trend</h3>
              <div className="h-48 w-full">
                <InstAttendanceTrendChart data={attendanceTrend} />
              </div>
            </div>
          </div>

          {/* Row 2 of Charts */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 my-6">

            {/* Activity Percentage */}
            <div className="bg-white p-5 rounded-xl border border-blue-100 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
              <h3 className="text-xs font-bold text-blue-600 uppercase tracking-wider mb-2 text-center">Activity Percentage</h3>
              <div className="flex items-center justify-between gap-2 h-40">
                <div className="w-[50%] h-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={activityPercentage}
                        outerRadius={55}
                        dataKey="value"
                        isAnimationActive={true}
                        animationDuration={2000}
                        animationEasing="ease-in-out"
                      >
                        {activityPercentage.map((entry: any, index: number) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="w-[50%] space-y-1.5 text-[9px]">
                  {activityPercentage.map((item: any, idx: number) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }}></span>
                      <span className="text-slate-600 truncate font-semibold">{item.name}</span>
                      <span className="font-extrabold text-slate-800 ml-auto">{item.value}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Academic Performance Mix */}
            <div className="bg-white p-5 rounded-xl border border-pink-100 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between">
              <h3 className="text-xs font-bold text-[#ec4899] uppercase tracking-wider mb-2 text-center">Academic Performance Mix</h3>
              <div className="flex items-center justify-between gap-2 h-40">
                <div className="w-[50%] h-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={academicPerformanceMix}
                        outerRadius={55}
                        dataKey="value"
                        isAnimationActive={true}
                        animationDuration={2000}
                        animationEasing="ease-in-out"
                      >
                        {academicPerformanceMix.map((entry: any, index: number) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="w-[50%] space-y-1.5 text-[9px]">
                  {academicPerformanceMix.map((item: any, idx: number) => (
                    <div key={idx} className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: item.color }}></span>
                      <span className="text-slate-600 truncate font-semibold">{item.name}</span>
                      <span className="font-extrabold text-slate-800 ml-auto">{item.value}%</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* CRT Performance Distribution */}
            <div className="bg-white p-5 rounded-xl border border-orange-100 shadow-sm hover:shadow-md transition-shadow">
              <h3 className="text-xs font-bold text-orange-500 uppercase tracking-wider mb-4 text-center">CRT Performance Distribution</h3>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={crtPerformanceDistribution} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f8fafc" />
                    <XAxis dataKey="range" stroke="#64748b" fontSize={9} />
                    <YAxis stroke="#64748b" fontSize={9} />
                    <Tooltip contentStyle={{ fontSize: '10px', borderRadius: '8px' }} />
                    <Bar
                      dataKey="count"
                      fill="#f97316"
                      radius={[6, 6, 0, 0]}
                      isAnimationActive={true}
                      animationDuration={2000}
                      animationEasing="ease-in-out"
                    >
                      {crtPerformanceDistribution.map((_: any, index: number) => (
                        <Cell key={`cell-${index}`} fill={index % 2 === 0 ? '#f97316' : '#fdba74'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Bottom Section - Risk Analysis Table & Overall Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 my-6">
            {/* Risk Analysis Table */}
            <div className="lg:col-span-2 bg-white p-5 rounded-xl border border-slate-100 shadow-sm">
              <div className="border-l-4 border-l-red-500 pl-3 mb-4">
                <h3 className="text-xs font-black text-red-500 uppercase tracking-wider">Risk Analysis - Students Requiring Attention</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                      <th className="py-2.5 px-3">PARAMETER</th>
                      <th className="py-2.5 px-3">CONDITION</th>
                      <th className="py-2.5 px-3">HIGH RISK (🔴)</th>
                      <th className="py-2.5 px-3">MODERATE RISK (🟡)</th>
                      <th className="py-2.5 px-3">GOOD (🟢)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    <tr 
                      className="hover:bg-slate-50 cursor-pointer transition-colors" 
                      onClick={() => { setPbMetric('risk'); setPbPath(['Low Attendance']); }}
                    >
                      <td className="py-2.5 px-3 font-semibold">Attendance</td>
                      <td className="py-2.5 px-3 font-medium text-slate-500">&lt; 75%</td>
                      <td className="py-2.5 px-3 text-red-600 font-bold">
                        {data?.riskAnalysis?.attendance?.highCount ?? 0} ({data?.riskAnalysis?.attendance?.highPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-yellow-600 font-semibold">
                        {data?.riskAnalysis?.attendance?.modCount ?? 0} ({data?.riskAnalysis?.attendance?.modPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-green-600 font-semibold">
                        {data?.riskAnalysis?.attendance?.goodCount ?? 0} ({data?.riskAnalysis?.attendance?.goodPct ?? '0.0'}%)
                      </td>
                    </tr>
                    <tr 
                      className="hover:bg-slate-50 cursor-pointer transition-colors" 
                      onClick={() => { setPbMetric('risk'); setPbPath(['Low Academic Performance']); }}
                    >
                      <td className="py-2.5 px-3 font-semibold">CGPA</td>
                      <td className="py-2.5 px-3 font-medium text-slate-500">&lt; 6.5</td>
                      <td className="py-2.5 px-3 text-red-600 font-bold">
                        {data?.riskAnalysis?.cgpa?.highCount ?? 0} ({data?.riskAnalysis?.cgpa?.highPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-yellow-600 font-semibold">
                        {data?.riskAnalysis?.cgpa?.modCount ?? 0} ({data?.riskAnalysis?.cgpa?.modPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-green-600 font-semibold">
                        {data?.riskAnalysis?.cgpa?.goodCount ?? 0} ({data?.riskAnalysis?.cgpa?.goodPct ?? '0.0'}%)
                      </td>
                    </tr>
                    <tr 
                      className="hover:bg-slate-50 cursor-pointer transition-colors" 
                      onClick={() => { setPbMetric('backlogs'); setPbPath([]); }}
                    >
                      <td className="py-2.5 px-3 font-semibold">I Grades</td>
                      <td className="py-2.5 px-3 font-medium text-slate-500">&gt; 2</td>
                      <td className="py-2.5 px-3 text-red-600 font-bold">
                        {data?.riskAnalysis?.igrades?.highCount ?? 0} ({data?.riskAnalysis?.igrades?.highPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-yellow-600 font-semibold">
                        {data?.riskAnalysis?.igrades?.modCount ?? 0} ({data?.riskAnalysis?.igrades?.modPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-green-600 font-semibold">
                        {data?.riskAnalysis?.igrades?.goodCount ?? 0} ({data?.riskAnalysis?.igrades?.goodPct ?? '0.0'}%)
                      </td>
                    </tr>
                    <tr 
                      className="hover:bg-slate-50 cursor-pointer transition-colors" 
                      onClick={() => { setPbMetric('risk'); setPbPath(['High Backlogs']); }}
                    >
                      <td className="py-2.5 px-3 font-semibold font-semibold">R Grades</td>
                      <td className="py-2.5 px-3 font-medium text-slate-500">&gt; 1</td>
                      <td className="py-2.5 px-3 text-red-600 font-bold">
                        {data?.riskAnalysis?.rgrades?.highCount ?? 0} ({data?.riskAnalysis?.rgrades?.highPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-yellow-600 font-semibold">
                        {data?.riskAnalysis?.rgrades?.modCount ?? 0} ({data?.riskAnalysis?.rgrades?.modPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-green-600 font-semibold">
                        {data?.riskAnalysis?.rgrades?.goodCount ?? 0} ({data?.riskAnalysis?.rgrades?.goodPct ?? '0.0'}%)
                      </td>
                    </tr>
                    <tr 
                      className="hover:bg-slate-50 cursor-pointer transition-colors" 
                      onClick={() => { setPbMetric('placementDashboard'); setPbPath([]); }}
                    >
                      <td className="py-2.5 px-3 font-semibold font-semibold">CRT Performance</td>
                      <td className="py-2.5 px-3 font-medium text-slate-500">&lt; 50%</td>
                      <td className="py-2.5 px-3 text-red-600 font-bold">
                        {data?.riskAnalysis?.crt?.highCount ?? 0} ({data?.riskAnalysis?.crt?.highPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-yellow-600 font-semibold">
                        {data?.riskAnalysis?.crt?.modCount ?? 0} ({data?.riskAnalysis?.crt?.modPct ?? '0.0'}%)
                      </td>
                      <td className="py-2.5 px-3 text-green-600 font-semibold">
                        {data?.riskAnalysis?.crt?.goodCount ?? 0} ({data?.riskAnalysis?.crt?.goodPct ?? '0.0'}%)
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <span className="text-[10px] text-slate-400 block mt-4 italic">
                Note: All percentages are calculated based on total strength.
              </span>
            </div>

            {/* Overall Summary Row */}
            <div className="bg-white p-5 rounded-xl border border-slate-100 shadow-sm flex flex-col justify-between">
              <div>
                <h3 className="text-xs font-black text-slate-800 uppercase tracking-wider mb-4 text-center border-b border-slate-100 pb-2">Overall Summary</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex items-center gap-2.5">
                    <Users className="h-5 w-5 text-blue-500" />
                    <div>
                      <span className="text-[9px] text-slate-400 font-bold uppercase block">TOTAL STUDENTS</span>
                      <p className="text-sm font-extrabold text-slate-800">{summary.totalStudents || 0}</p>
                    </div>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex items-center gap-2.5">
                    <Target className="h-5 w-5 text-emerald-500" />
                    <div>
                      <span className="text-[9px] text-slate-400 font-bold uppercase block">PLACEMENT READY</span>
                      <p className="text-sm font-extrabold text-slate-800">{summary.placementReadiness || 0}%</p>
                      <span className="text-[8px] text-slate-400 font-semibold">{summary.placementReadyCount || 0} Students</span>
                    </div>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex items-center gap-2.5">
                    <GraduationCap className="h-5 w-5 text-purple-500" />
                    <div>
                      <span className="text-[9px] text-slate-400 font-bold uppercase block">HIGHER STUDIES</span>
                      <p className="text-sm font-extrabold text-slate-800">{summary.higherStudiesPct || 0}%</p>
                      <span className="text-[8px] text-slate-400 font-semibold">{summary.totalGreIelts || 0} Students</span>
                    </div>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex items-center gap-2.5">
                    <TrendingUp className="h-5 w-5 text-cyan-500" />
                    <div>
                      <span className="text-[9px] text-slate-400 font-bold uppercase block">EMPLOYABILITY INDEX</span>
                      <p className="text-sm font-extrabold text-slate-800">{summary.employabilityIndex || 0}%</p>
                      <span className={`text-[8px] font-bold ${(summary.employabilityIndex || 0) >= 85 ? 'text-green-500' : (summary.employabilityIndex || 0) >= 70 ? 'text-yellow-600' : 'text-red-500'}`}>{summary.employabilityLabel || 'Poor'}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="text-right text-[10px] text-slate-400 mt-4 font-medium">
                Last Updated: {data?.lastUpdated ? new Date(data.lastUpdated).toLocaleString() : new Date().toLocaleString()}
              </div>
            </div>
          </div>

        </>
      )}

      {/* Student Details overlay Modal drawer */}
      {activeStudent && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto relative border border-slate-100 shadow-xl flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-4">
                <div className="h-12 w-12 bg-primary/10 text-primary font-bold rounded-xl border border-primary/20 flex items-center justify-center text-xl shrink-0">
                  {(activeStudent.name || 'S').charAt(0)}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-800">{activeStudent.name}</h3>
                  <span className="text-[10px] text-slate-400">
                    Roll No: {activeStudent.rollNumber} | {activeStudent.department || 'N/A'} | Year {activeStudent.year || 'N/A'}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setActiveStudent(null)}
                className="h-8 w-8 flex items-center justify-center rounded-full border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-all"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Academic & Placement */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-600">
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-4 space-y-2">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Academic Overview</span>
                  <p>Cumulative GPA: <span className="font-semibold text-slate-800">{activeStudent.cgpa}</span></p>
                  <p>Attendance Rate: <span className="font-semibold text-slate-800">{activeStudent.attendancePct}%</span></p>
                  <p>Active Backlogs: <span className="font-semibold text-slate-800">{activeStudent.activeBacklogs}</span></p>
                  <p>Placement Score: <span className="font-semibold text-slate-800">{activeStudent.overallScore || 0}%</span></p>
                  {(activeStudent.backlogSubjects && activeStudent.backlogSubjects.length > 0) && (
                    <div className="mt-2.5 pt-2.5 border-t border-slate-200 space-y-1.5">
                      <span className="text-[10px] font-black text-rose-600 uppercase tracking-widest block">Failed / Backlog Subjects ({activeStudent.backlogSubjects.length})</span>
                      <div className="grid grid-cols-1 gap-1.5 max-h-36 overflow-y-auto">
                        {activeStudent.backlogSubjects.map((sub: any, idx: number) => (
                          <div key={idx} className="flex items-center justify-between px-2.5 py-1.5 bg-rose-50 border border-rose-200 rounded-lg text-xs">
                            <div className="min-w-0 pr-2">
                              <span className="font-bold text-slate-900 block truncate">{sub.code} - {sub.name}</span>
                              <span className="text-[9.5px] text-slate-500 font-semibold">Semester {sub.semester}</span>
                            </div>
                            <span className="px-2 py-0.5 bg-rose-600 text-white font-black text-[9.5px] rounded shrink-0">Grade: {sub.grade}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-100 p-4 space-y-2">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Placement Overview</span>
                  <p>Status: <span className="font-semibold text-slate-800">{activeStudent.isPlaced ? 'Placed' : 'Not Placed'}</span></p>
                  {activeStudent.isPlaced && (
                    <>
                      <p>Company: <span className="font-semibold text-slate-800">{activeStudent.placedCompany}</span></p>
                      <p>Package: <span className="font-semibold text-slate-800">{activeStudent.salaryPackage} LPA</span></p>
                    </>
                  )}
                  <p>Email: <span className="font-semibold text-slate-800 break-all">{activeStudent.email || 'N/A'}</span></p>
                  <p>Section: <span className="font-semibold text-slate-800">{activeStudent.section || 'N/A'}</span></p>
                </div>
              </div>

              {/* Certifications */}
              {(activeStudent.certifications && activeStudent.certifications.length > 0) && (
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-2">
                    <Award className="h-3.5 w-3.5 text-indigo-500" />
                    Certifications ({activeStudent.certifications.length})
                  </div>
                  <div className="space-y-2">
                    {activeStudent.certifications.map((cert: any, i: number) => {
                      const fileUrl = getFileUrl(cert);
                      return (
                        <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-indigo-100 bg-indigo-50/60 px-4 py-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-900 truncate">{cert.certificateName || cert.title || 'Certificate'}</div>
                            <div className="text-[10px] text-slate-500">{cert.provider || cert.issuer || ''}{cert.certificateCategory ? ` • ${cert.certificateCategory}` : ''}</div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {fileUrl ? (
                              <button
                                onClick={() => setDocPreview({ url: fileUrl, title: cert.certificateName || cert.title || 'Certificate' })}
                                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-indigo-700 transition-colors"
                              >
                                <Eye className="h-3 w-3" /> Preview
                              </button>
                            ) : (
                              <span className="text-[10px] text-slate-400 italic">No File</span>
                            )}
                            <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${
                              cert.status === 'VERIFIED' || cert.status === 'APPROVED' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' :
                              cert.status === 'REJECTED' ? 'bg-rose-50 border-rose-200 text-rose-700' :
                              'bg-amber-50 border-amber-200 text-amber-700'
                            }`}>{cert.status || 'PENDING'}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Achievements */}
              {(activeStudent.achievements && activeStudent.achievements.length > 0) && (
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-2">
                    <Star className="h-3.5 w-3.5 text-amber-500" />
                    Achievements ({activeStudent.achievements.length})
                  </div>
                  <div className="space-y-2">
                    {activeStudent.achievements.map((ach: any, i: number) => {
                      const fileUrl = getFileUrl(ach);
                      return (
                        <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-amber-100 bg-amber-50/60 px-4 py-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-900 truncate">{ach.title || 'Achievement'}</div>
                            <div className="text-[10px] text-slate-500">{ach.type || ''}{ach.issuer || ach.organizationName ? ` • ${ach.issuer || ach.organizationName}` : ''}</div>
                          </div>
                          {fileUrl ? (
                            <button
                              onClick={() => setDocPreview({ url: fileUrl, title: ach.title || 'Achievement' })}
                              className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-amber-700 transition-colors shrink-0"
                            >
                              <Eye className="h-3 w-3" /> Preview
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic font-medium">No File</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Projects */}
              {(activeStudent.projects && activeStudent.projects.length > 0) && (
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-2">
                    <FolderClosed className="h-3.5 w-3.5 text-blue-500" />
                    Projects ({activeStudent.projects.length})
                  </div>
                  <div className="space-y-2">
                    {activeStudent.projects.map((proj: any, i: number) => {
                      const fileUrl = getFileUrl(proj);
                      return (
                        <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-900 truncate">{proj.title || 'Project'}</div>
                            <div className="text-[10px] text-slate-500">{proj.type || proj.projectType || ''}{proj.description ? ` • ${proj.description.substring(0, 60)}` : ''}</div>
                          </div>
                          {fileUrl ? (
                            <button
                              onClick={() => setDocPreview({ url: fileUrl, title: proj.title || 'Project' })}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-blue-700 transition-colors shrink-0"
                            >
                              <Eye className="h-3 w-3" /> Preview
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic font-medium">No File</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Extra-Curriculars */}
              {(activeStudent.extraCurriculars && activeStudent.extraCurriculars.length > 0) && (
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-2">
                    <Star className="h-3.5 w-3.5 text-pink-500" />
                    Extra-Curricular Activities ({activeStudent.extraCurriculars.length})
                  </div>
                  <div className="space-y-2">
                    {activeStudent.extraCurriculars.map((item: any, i: number) => {
                      const fileUrl = getFileUrl(item);
                      return (
                        <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-pink-100 bg-pink-50/60 px-4 py-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-900 truncate">{item.activityName || item.title || 'Extra-Curricular'}</div>
                            <div className="text-[10px] text-slate-500">{item.category || item.level || ''}{item.organizationName ? ` • ${item.organizationName}` : ''}</div>
                          </div>
                          {fileUrl ? (
                            <button
                              onClick={() => setDocPreview({ url: fileUrl, title: item.activityName || item.title || 'Proof Document' })}
                              className="inline-flex items-center gap-1 rounded-lg bg-pink-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-pink-700 transition-colors shrink-0"
                            >
                              <Eye className="h-3 w-3" /> Preview
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic font-medium">No File</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Co-Curriculars */}
              {(activeStudent.coCurriculars && activeStudent.coCurriculars.length > 0) && (
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-2">
                    <Activity className="h-3.5 w-3.5 text-teal-500" />
                    Co-Curricular Activities ({activeStudent.coCurriculars.length})
                  </div>
                  <div className="space-y-2">
                    {activeStudent.coCurriculars.map((item: any, i: number) => {
                      const fileUrl = getFileUrl(item);
                      return (
                        <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-teal-100 bg-teal-50/60 px-4 py-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-900 truncate">{item.activityName || item.title || 'Co-Curricular'}</div>
                            <div className="text-[10px] text-slate-500">{item.category || item.level || ''}{item.organizationName ? ` • ${item.organizationName}` : ''}</div>
                          </div>
                          {fileUrl ? (
                            <button
                              onClick={() => setDocPreview({ url: fileUrl, title: item.activityName || item.title || 'Proof Document' })}
                              className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-teal-700 transition-colors shrink-0"
                            >
                              <Eye className="h-3 w-3" /> Preview
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic font-medium">No File</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Sports & Fitness */}
              {(activeStudent.sportsActivities && activeStudent.sportsActivities.length > 0) && (
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-2">
                    <Star className="h-3.5 w-3.5 text-purple-500" />
                    Sports & Fitness ({activeStudent.sportsActivities.length})
                  </div>
                  <div className="space-y-2">
                    {activeStudent.sportsActivities.map((item: any, i: number) => {
                      const fileUrl = getFileUrl(item);
                      return (
                        <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-purple-100 bg-purple-50/60 px-4 py-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-900 truncate">{item.activityName || item.title || 'Sports Activity'}</div>
                            <div className="text-[10px] text-slate-500">{item.level || item.category || ''}</div>
                          </div>
                          {fileUrl ? (
                            <button
                              onClick={() => setDocPreview({ url: fileUrl, title: item.activityName || item.title || 'Proof Document' })}
                              className="inline-flex items-center gap-1 rounded-lg bg-purple-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-purple-700 transition-colors shrink-0"
                            >
                              <Eye className="h-3 w-3" /> Preview
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic font-medium">No File</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Leadership & Managerial Activities */}
              {(activeStudent.leadershipActivities && activeStudent.leadershipActivities.length > 0) && (
                <div>
                  <div className="text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2 flex items-center gap-2">
                    <Briefcase className="h-3.5 w-3.5 text-blue-600" />
                    Leadership & Managerial ({activeStudent.leadershipActivities.length})
                  </div>
                  <div className="space-y-2">
                    {activeStudent.leadershipActivities.map((item: any, i: number) => {
                      const fileUrl = getFileUrl(item);
                      return (
                        <div key={i} className="flex items-center justify-between gap-3 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-2.5">
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-slate-900 truncate">{item.role || item.title || 'Leadership Role'}</div>
                            <div className="text-[10px] text-slate-500">{item.organizationName || item.category || ''}</div>
                          </div>
                          {fileUrl ? (
                            <button
                              onClick={() => setDocPreview({ url: fileUrl, title: item.role || item.title || 'Appointment Letter' })}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[10px] font-bold text-white hover:bg-blue-700 transition-colors shrink-0"
                            >
                              <Eye className="h-3 w-3" /> Preview
                            </button>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic font-medium">No File</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Empty state for no records */}
              {(!activeStudent.certifications?.length && !activeStudent.achievements?.length && !activeStudent.projects?.length && !activeStudent.extraCurriculars?.length && !activeStudent.coCurriculars?.length && !activeStudent.sportsActivities?.length && !activeStudent.leadershipActivities?.length) && (
                <div className="rounded-xl border border-dashed border-slate-200 py-6 text-center text-xs text-slate-400 italic">
                  No certifications, achievements, projects or activities found for this student in the current view.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Document Preview Lightbox */}
      {docPreview && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/80 p-4 backdrop-blur-sm">
          <div className="relative flex h-[88vh] w-full max-w-4xl flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 bg-slate-900 text-white">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-indigo-400" />
                <h3 className="text-sm font-bold truncate max-w-md">{docPreview.title}</h3>
              </div>
              <div className="flex items-center gap-3">
                <a
                  href={docPreview.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 transition-colors"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open Full Screen
                </a>
                <button
                  onClick={() => setDocPreview(null)}
                  className="rounded-xl bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-slate-100 p-3 overflow-hidden flex items-center justify-center">
              {docPreview.url.match(/\.(jpg|jpeg|png|webp|gif)$/i) ? (
                <img src={docPreview.url} alt={docPreview.title} className="max-h-full max-w-full object-contain rounded-xl shadow-md" />
              ) : (
                <iframe src={docPreview.url} title={docPreview.title} className="h-full w-full rounded-xl border border-slate-200 bg-white" />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default InstitutionDashboard;
