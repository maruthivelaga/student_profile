import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { motion } from 'framer-motion';
import { Award, FileSpreadsheet, Lock, LogIn, ShieldAlert } from 'lucide-react';
import { authFailure, authStart, authSuccess, clearError } from '../store/authSlice';
import { apiFetch } from '../utils/api';
import type { RootState } from '../store';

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
    <div className="bg-slate-900 flex min-h-screen items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-blue-600 opacity-20 blur-3xl rounded-full pointer-events-none" />
      <div className="absolute bottom-1/4 right-1/4 translate-x-1/2 translate-y-1/2 w-96 h-96 bg-indigo-600 opacity-20 blur-3xl rounded-full pointer-events-none" />
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md bg-slate-950 p-8 rounded-3xl border border-slate-800 shadow-2xl z-10 text-white"
      >
        <div className="flex flex-col items-center mb-8">
          <div className="flex items-center justify-center bg-amber-400/10 p-3.5 rounded-2xl mb-3 border border-amber-400/20">
            <FileSpreadsheet className="h-8 w-8 text-amber-400" />
          </div>
          <span className="bg-amber-400/20 text-amber-300 font-extrabold text-[10px] px-3 py-1 rounded-full uppercase tracking-widest border border-amber-400/30 mb-2">
            Data Management Portal
          </span>
          <h1 className="text-2xl font-black tracking-tight text-white text-center">DEO SIGN IN</h1>
          <p className="text-xs text-slate-400 mt-1 text-center">Sign in with your assigned account</p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-rose-950/50 border border-rose-800/60 rounded-xl flex items-start gap-3">
            <ShieldAlert className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
            <span className="text-xs text-rose-300">{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Email Address</label>
            <input
              type="email"
              value={email}
              onChange={event => setEmail(event.target.value)}
              required
              className="w-full px-4 py-3 bg-slate-900 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
              autoComplete="username"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300 uppercase tracking-wider">Password</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-500" />
              <input
                type="password"
                value={password}
                onChange={event => setPassword(event.target.value)}
                required
                className="w-full pl-10 pr-4 py-3 bg-slate-900 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                autoComplete="current-password"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {loading ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-950 border-t-transparent" /> : <><LogIn className="h-4 w-4" /> Sign In to DEO Portal</>}
          </button>
        </form>
        <div className="mt-6 pt-6 border-t border-slate-900 text-center">
          <Link to="/login" className="text-xs text-slate-500 hover:text-slate-300 transition-colors">
            <Award className="inline h-3.5 w-3.5 mr-1" /> Back to general login
          </Link>
        </div>
      </motion.div>
    </div>
  );
};

export default DeoLogin;
