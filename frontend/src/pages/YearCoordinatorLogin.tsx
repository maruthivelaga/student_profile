import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { LogIn, UserCheck, Lock, ShieldAlert } from 'lucide-react';
import { authStart, authSuccess, authFailure, clearError } from '../store/authSlice';
import { apiFetch } from '../utils/api';
import type { RootState } from '../store';
import LoginPageLayout from '../components/LoginPageLayout';

export const YearCoordinatorLogin: React.FC = () => {
  const [empCode, setEmpCode] = useState('');
  const [password, setPassword] = useState('');
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { loading, error, accessToken, user } = useSelector((state: RootState) => state.auth);

  useEffect(() => {
    if (accessToken && user) {
      const isCoordinator = !!(user as any)?.assignedYear || user.role === 'HOD' || user.role === 'ADMIN';
      if (isCoordinator) {
        localStorage.setItem('activePortal', 'YEAR_COORDINATOR');
        navigate('/coordinator/dashboard', { replace: true });
      }
    }
    dispatch(clearError());
  }, [accessToken, user, navigate, dispatch]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!empCode || !password) return;

    dispatch(authStart());
    try {
      const data = await apiFetch('/auth/login', {
        method: 'POST',
        bodyData: { email: empCode.trim(), password: password.trim() },
      });

      const isCoordinator = !!data.user?.assignedYear || data.user?.role === 'HOD' || data.user?.role === 'ADMIN';
      if (!isCoordinator) {
        dispatch(authFailure('Access Denied. You are not registered as an authorized Year Coordinator.'));
        return;
      }

      localStorage.setItem('activePortal', 'YEAR_COORDINATOR');
      dispatch(authSuccess(data));
      navigate('/coordinator/dashboard');
    } catch (err: any) {
      dispatch(authFailure(err.message || 'Invalid Employee Code or password.'));
    }
  };

  return (
    <LoginPageLayout>
        {/* Title & Badge Header */}
        <div className="flex flex-col items-center mb-8">
          <div className="flex items-center justify-center bg-primary/10 p-3 rounded-2xl mb-3 border border-primary/20">
            <UserCheck className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-800 text-center">
            VFSTR AEPS SYSTEM
          </h1>
          <p className="text-xs text-slate-400 mt-1 text-center">
            Year Coordinator Portal · Sign in with your assigned Employee Code &amp; Password
          </p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3 animate-headshake">
            <ShieldAlert className="h-5 w-5 text-rose-500 shrink-0 mt-0.5" />
            <span className="text-xs text-rose-700">{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600">Employee Code</label>
            <div className="relative">
              <UserCheck className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={empCode}
                onChange={(e) => setEmpCode(e.target.value)}
                required
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all placeholder:text-slate-400"
                placeholder="e.g. 646, 3059, 2472"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600">Password</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all placeholder:text-slate-400"
                placeholder="••••••••"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-primary hover:bg-primary/95 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all hover:shadow-glow-primary active:scale-[0.98] disabled:opacity-50 mt-2"
          >
            {loading ? (
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-slate-950 border-t-transparent"></div>
            ) : (
              <>
                <LogIn className="h-4 w-4" /> Sign In to Coordinator Portal
              </>
            )}
          </button>
        </form>

        <div className="mt-6 pt-6 border-t border-slate-100 text-center">
          <a
            href="/login"
            className="text-xs text-slate-500 hover:text-primary transition-colors"
          >
            ← Back to Student & General Login
          </a>
        </div>
    </LoginPageLayout>
  );
};

export default YearCoordinatorLogin;
