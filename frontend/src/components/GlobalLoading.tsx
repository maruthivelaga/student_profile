import React, { useState, useEffect } from 'react';
import { subscribeLoading } from '../utils/api';
import { Loader2 } from 'lucide-react';

export const GlobalLoading: React.FC = () => {
  const [isLoading, setIsLoading] = useState(false);
  const [manualLoading, setManualLoading] = useState(false);

  useEffect(() => {
    // 1. Subscribe to apiFetch inflight requests
    const unsubscribe = subscribeLoading((loading) => {
      setIsLoading(loading);
    });

    // 2. Listen to custom 'app-filter-loading' window events
    const handleFilterLoading = (e: Event) => {
      const customEv = e as CustomEvent;
      const duration = customEv.detail?.duration || 600;
      setManualLoading(true);
      const timer = setTimeout(() => {
        setManualLoading(false);
      }, duration);
      return () => clearTimeout(timer);
    };

    window.addEventListener('app-filter-loading', handleFilterLoading);

    return () => {
      unsubscribe();
      window.removeEventListener('app-filter-loading', handleFilterLoading);
    };
  }, []);

  const visible = isLoading || manualLoading;

  if (!visible) return null;

  return (
    <div className="fixed top-0 left-0 right-0 z-[99999] pointer-events-none transition-all duration-300">
      {/* 1. Top animated progress bar */}
      <div className="h-1 w-full bg-slate-200/50 overflow-hidden relative shadow-sm">
        <div 
          className="h-full bg-gradient-to-r from-indigo-500 via-purple-500 to-cyan-400 animate-pulse transition-all duration-300" 
          style={{
            width: '100%',
            animation: 'global-progress 1.2s ease-in-out infinite'
          }}
        />
      </div>

      {/* 2. Floating glassmorphic loading badge at top right */}
      <div className="absolute top-4 right-6 flex items-center gap-2.5 px-4 py-2 rounded-full bg-slate-900/85 backdrop-blur-md text-white text-xs font-semibold shadow-2xl border border-white/10 animate-bounce-subtle">
        <Loader2 className="h-4 w-4 text-cyan-400 animate-spin" />
        <span className="tracking-wide">Loading data...</span>
      </div>

      {/* Embedded keyframe animation */}
      <style>{`
        @keyframes global-progress {
          0% { transform: translateX(-100%); }
          50% { transform: translateX(0%); }
          100% { transform: translateX(100%); }
        }
        @keyframes bounce-subtle {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-2px); }
        }
        .animate-bounce-subtle {
          animation: bounce-subtle 1.5s ease-in-out infinite;
        }
      `}</style>
    </div>
  );
};

export default GlobalLoading;
