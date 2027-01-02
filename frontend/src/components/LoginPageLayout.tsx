import React from 'react';
import { motion } from 'framer-motion';

interface LoginPageLayoutProps {
  children: React.ReactNode;
}

const LoginPageLayout: React.FC<LoginPageLayoutProps> = ({ children }) => (
  <div className="bg-slate-50 flex min-h-screen items-center justify-center p-4 relative overflow-hidden">
    <div className="absolute top-1/4 left-1/4 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-primary opacity-5 blur-3xl rounded-full pointer-events-none" />
    <div className="absolute bottom-1/4 right-1/4 translate-x-1/2 translate-y-1/2 w-96 h-96 bg-indigo-500 opacity-5 blur-3xl rounded-full pointer-events-none" />
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="w-full max-w-md bg-white p-8 rounded-2xl border border-slate-100 shadow-md z-10"
    >
      {children}
      <p className="mt-6 text-center text-xs text-slate-400">
        Developed by: Akash Bandaru, Daniel Miriyala, Maruthi Velaga
      </p>
    </motion.div>
  </div>
);

export default LoginPageLayout;
