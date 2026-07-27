import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { UserCheck, Shield, KeyRound, AlertCircle, ArrowRight } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { authSuccess } from '../store/authSlice';

export const CounsellorLogin: React.FC = () => {
  const [empCode, setEmpCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const dispatch = useDispatch();

  const { accessToken, user } = useSelector((state: any) => state.auth);

  React.useEffect(() => {
    if (accessToken && user) {
      localStorage.setItem('activePortal', 'COUNSELLOR');
      navigate('/counsellor/dashboard', { replace: true });
    }
  }, [accessToken, user, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empCode.trim() || !password.trim()) {
      setError('Please enter your Empcode and Password.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await apiFetch('/auth/login', {
        method: 'POST',
        bodyData: {
          email: empCode.trim(),
          password: password.trim(),
        },
      });

      if (data.user.role !== 'COUNSELLOR' && data.user.role !== 'ADMIN' && data.user.role !== 'HOD' && data.user.role !== 'FACULTY') {
        setError('Access denied. This portal is strictly reserved for Counsellors & Staff.');
        setLoading(false);
        return;
      }

      localStorage.setItem('activePortal', 'COUNSELLOR');
      dispatch(authSuccess(data));
      if (data.counsellorInfo) {
        localStorage.setItem('counsellorInfo', JSON.stringify(data.counsellorInfo));
      }

      navigate('/counsellor/dashboard');
    } catch (err: any) {
      setError(err.message || 'Login failed. Please check your Empcode and Password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4 relative overflow-hidden font-sans">
      {/* Background Decor */}
      <div className="absolute -top-40 -right-40 w-96 h-96 bg-primary/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md bg-slate-800/90 border border-slate-700/60 backdrop-blur-xl rounded-2xl shadow-2xl p-8 relative z-10 space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 bg-primary/10 border border-primary/20 rounded-2xl mb-1">
            <UserCheck className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-xl font-black text-white tracking-wide uppercase">VFSTR Counsellor Portal</h1>
          <p className="text-xs text-slate-400">Sign in to review and monitor your allotted batch students</p>
        </div>

        {error && (
          <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-3 text-xs text-rose-300 flex items-center gap-2 animate-fadeIn">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-4">
          <div>
            <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300 block mb-1.5">
              Empcode (Username)
            </label>
            <div className="relative">
              <Shield className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={empCode}
                onChange={(e) => setEmpCode(e.target.value)}
                placeholder="e.g. 1234"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-900/60 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all font-mono"
                required
              />
            </div>
          </div>

          <div>
            <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-300 block mb-1.5">
              Password (Phone Number)
            </label>
            <div className="relative">
              <KeyRound className="absolute left-3.5 top-3 h-4 w-4 text-slate-400" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="e.g. 9876543210"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-900/60 border border-slate-700 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all font-mono"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-primary hover:bg-primary/90 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Authenticating...' : 'Sign In to Counsellor Portal'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="border-t border-slate-700/60 pt-4 flex justify-between items-center text-[11px] text-slate-400">
          <Link to="/login" className="hover:text-primary transition-colors">
            Student Login
          </Link>
          <Link to="/login" className="hover:text-primary transition-colors">
            Faculty / HOD Login
          </Link>
        </div>
      </div>
    </div>
  );
};

export default CounsellorLogin;
