import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Award, FileSpreadsheet, Lock, LogIn, ShieldAlert } from 'lucide-react';
import { authFailure, authStart, authSuccess, clearError } from '../store/authSlice';
import { apiFetch } from '../utils/api';
import type { RootState } from '../store';
import LoginPageLayout from '../components/LoginPageLayout';

const DeoLogin: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { loading, error, accessToken, user } = useSelector((state: RootState) => state.auth);

  useEffect(() => {
    if (accessToken && user?.role === 'DEO') navigate('/deo/dashboard', { replace: true });
    dispatch(clearError());
  }, [accessToken, user, navigate, dispatch]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!email || !password) return;
    dispatch(authStart());
    try {
      const data = await apiFetch('/auth/login', { method: 'POST', bodyData: { email, password } });
      if (data.user?.role !== 'DEO') {
        dispatch(authFailure('Access denied. Sign in with a Data Entry Officer account.'));
        return;
      }
      dispatch(authSuccess(data));
      navigate('/deo/dashboard');
    } catch (requestError) {
      dispatch(authFailure(requestError instanceof Error ? requestError.message : 'Unable to sign in.'));
    }
  };

  return (
    <LoginPageLayout>
        <div className="flex flex-col items-center mb-8">
          <div className="flex items-center justify-center bg-primary/10 p-3 rounded-2xl mb-3 border border-primary/20">
            <FileSpreadsheet className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-800 text-center">VFSTR AEPS SYSTEM</h1>
          <p className="text-xs text-slate-400 mt-1 text-center">Data Entry Officer Portal · Sign in with your assigned account</p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-rose-500 shrink-0 mt-0.5" />
            <span className="text-xs text-rose-700">{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={event => setEmail(event.target.value)}
              required
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
              autoComplete="username"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600">Password</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="password"
                value={password}
                onChange={event => setPassword(event.target.value)}
                required
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary"
                autoComplete="current-password"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-primary hover:bg-primary/95 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all hover:shadow-glow-primary active:scale-[0.98] disabled:opacity-50"
          >
            {loading ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-950 border-t-transparent" /> : <><LogIn className="h-4 w-4" /> Sign In to DEO Portal</>}
          </button>
        </form>
        <div className="mt-6 pt-6 border-t border-slate-100 text-center">
        <Link to="/login" className="text-xs text-slate-500 hover:text-primary transition-colors">
            <Award className="inline h-3.5 w-3.5 mr-1" /> Back to general login
          </Link>
        </div>
    </LoginPageLayout>
  );
};

export default DeoLogin;
