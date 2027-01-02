import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { UserCheck, Shield, KeyRound, AlertCircle, ArrowRight } from 'lucide-react';
import { apiFetch } from '../utils/api';
import { authSuccess } from '../store/authSlice';
import LoginPageLayout from '../components/LoginPageLayout';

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
    <LoginPageLayout>
        <div className="flex flex-col items-center mb-8">
          <div className="flex items-center justify-center bg-primary/10 p-3 rounded-2xl mb-3 border border-primary/20">
            <UserCheck className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-800">VFSTR AEPS SYSTEM</h1>
          <p className="text-xs text-slate-400 mt-1">Counsellor Portal · Review and monitor your allotted batch students</p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3 animate-fadeIn">
            <AlertCircle className="h-5 w-5 text-rose-500 shrink-0 mt-0.5" />
            <span className="text-xs text-rose-700">{error}</span>
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-5">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600 block">
              Empcode (Username)
            </label>
            <div className="relative">
              <Shield className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={empCode}
                onChange={(e) => setEmpCode(e.target.value)}
                placeholder="e.g. 1234"
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600 block">
              Password (Phone Number)
            </label>
            <div className="relative">
              <KeyRound className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="e.g. 9876543210"
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all"
                required
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-primary hover:bg-primary/95 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all hover:shadow-glow-primary active:scale-[0.98] disabled:opacity-50"
          >
            {loading ? 'Authenticating...' : 'Sign In to Counsellor Portal'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="mt-6 pt-6 border-t border-slate-100 flex justify-between items-center text-xs text-slate-500">
          <Link to="/login" className="hover:text-primary transition-colors">
            Student Login
          </Link>
          <Link to="/login" className="hover:text-primary transition-colors">
            Faculty / HOD Login
          </Link>
        </div>
      </LoginPageLayout>
  );
};

export default CounsellorLogin;
