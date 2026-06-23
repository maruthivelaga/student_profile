import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { motion } from 'framer-motion';
import { LogIn, Mail, Lock, ShieldAlert, Award } from 'lucide-react';
import { authStart, authSuccess, authFailure, clearError } from '../store/authSlice';
import { apiFetch } from '../utils/api';
import type { RootState } from '../store';

export const Login: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { loading, error, accessToken } = useSelector((state: RootState) => state.auth);

  useEffect(() => {
    if (accessToken) {
      navigate('/dashboard', { replace: true });
    }
    dispatch(clearError());
  }, [accessToken, navigate, dispatch]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) return;

    dispatch(authStart());
    try {
      const data = await apiFetch('/auth/login', {
        method: 'POST',
        bodyData: { email, password },
      });
      dispatch(authSuccess(data));
      navigate('/dashboard');
    } catch (err: any) {
      dispatch(authFailure(err.message || 'Invalid credentials.'));
    }
  };

  // Demo Login Helper
  const handleQuickLogin = (roleEmail: string) => {
    setEmail(roleEmail);
    setPassword('password123');
  };

  return (
    <div className="bg-slate-50 flex min-h-screen items-center justify-center p-4 relative overflow-hidden">
      {/* Decorative Background Glows */}
      <div className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-primary opacity-5 blur-3xl rounded-full pointer-events-none"></div>
      <div className="absolute bottom-1/4 right-1/4 translate-x-1/2 translate-y-1/2 w-96 h-96 bg-indigo-500 opacity-5 blur-3xl rounded-full pointer-events-none"></div>

      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md bg-white p-8 rounded-2xl border border-slate-100 shadow-md z-10"
      >
        {/* Title */}
        <div className="flex flex-col items-center mb-8">
          <div className="flex items-center justify-center bg-primary/10 p-3 rounded-2xl mb-3 border border-primary/20">
            <Award className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-800">
            VFSTR AEPS SYSTEM
          </h1>
          <p className="text-xs text-slate-400 mt-1">Employability & Performance Intelligence</p>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-3 animate-headshake">
            <ShieldAlert className="h-5 w-5 text-rose-500 shrink-0 mt-0.5" />
            <span className="text-xs text-rose-700">{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-600">Email Address</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-800 focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary transition-all placeholder:text-slate-400"
                placeholder="name@institution.edu"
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
            className="w-full py-3 bg-primary hover:bg-primary/95 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-2 transition-all hover:shadow-glow-primary active:scale-[0.98] disabled:opacity-50"
          >
            {loading ? (
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent"></div>
            ) : (
              <>
                <LogIn className="h-4 w-4" /> Sign In
              </>
            )}
          </button>
        </form>

        <div className="mt-6 text-center">
          <p className="text-xs text-slate-500">
            Are you a student?{' '}
            <Link to="/register" className="text-primary hover:underline font-semibold ml-1">
              Self Register
            </Link>
          </p>
        </div>

        {/* Demo Roles Quick Login Grid */}
        <div className="mt-8 pt-6 border-t border-slate-100">
          <p className="text-xs font-semibold text-slate-400 text-center mb-4">Quick Demo Logins</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => handleQuickLogin('rahul.cse21@institution.edu')}
              className="px-2 py-1.5 bg-slate-50 border border-slate-200 hover:border-primary/50 text-[10px] rounded-lg text-slate-600 text-left transition-all truncate"
            >
              🎓 Student (Rahul)
            </button>
            <button
              onClick={() => handleQuickLogin('faculty@institution.edu')}
              className="px-2 py-1.5 bg-slate-50 border border-slate-200 hover:border-primary/50 text-[10px] rounded-lg text-slate-600 text-left transition-all truncate"
            >
              👩‍🏫 Faculty (Amit)
            </button>
            <button
              onClick={() => handleQuickLogin('hod.cse@institution.edu')}
              className="px-2 py-1.5 bg-slate-50 border border-slate-200 hover:border-primary/50 text-[10px] rounded-lg text-slate-600 text-left transition-all truncate"
            >
              💼 HOD (Devi)
            </button>
            <button
              onClick={() => handleQuickLogin('placement@institution.edu')}
              className="px-2 py-1.5 bg-slate-50 border border-slate-200 hover:border-primary/50 text-[10px] rounded-lg text-slate-600 text-left transition-all truncate"
            >
              🚀 Placement (Satya)
            </button>
            <button
              onClick={() => handleQuickLogin('admin@institution.edu')}
              className="px-2 py-1.5 bg-slate-50 border border-slate-200 hover:border-primary/50 text-[10px] rounded-lg text-slate-600 text-left transition-all truncate col-span-2 text-center"
            >
              🛡️ Admin
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

export default Login;
