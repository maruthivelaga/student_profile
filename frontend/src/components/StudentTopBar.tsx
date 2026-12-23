import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Award, Bell, ChevronDown, LayoutDashboard, LogOut, User } from 'lucide-react';
import StudentPhoto from './StudentPhoto';

interface StudentTopBarProps {
  displayName: string;
  rollNumber?: string;
  email?: string;
  notifications: any[];
  onMarkAsRead: (id: string) => void;
  onMarkAllRead: () => void;
  onLogout: () => void;
}

const NAV_ITEMS = [
  { name: 'Dashboard', path: '/student/dashboard', icon: LayoutDashboard },
  { name: 'Profile Details', path: '/student/profile', icon: User },
];

export const StudentTopBar: React.FC<StudentTopBarProps> = ({
  displayName,
  rollNumber,
  email,
  notifications,
  onMarkAsRead,
  onMarkAllRead,
  onLogout,
}) => {
  const [openMenu, setOpenMenu] = useState<'notifications' | 'account' | null>(null);
  const menusRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  // Each page starts at the top, not at the previous page's scroll position
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  // Close an open menu on outside click or Escape
  useEffect(() => {
    if (!openMenu) return;
    const handlePointer = (event: MouseEvent) => {
      if (!menusRef.current?.contains(event.target as Node)) setOpenMenu(null);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [openMenu]);

  return (
    <header className="sticky top-0 z-40 border-b border-indigo-100/80 bg-white/85 backdrop-blur-xl">
      <div className="h-1 bg-gradient-to-r from-indigo-900 via-blue-600 to-violet-500" />
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-3 px-4 py-3 sm:flex-nowrap sm:px-6 lg:px-8">
        {/* Brand */}
        <Link to="/student/dashboard" className="mr-auto flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-800 via-blue-600 to-violet-500 text-white shadow-md shadow-indigo-500/30">
            <Award className="h-5 w-5" />
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-sm font-extrabold tracking-tight text-slate-900 sm:text-base">VFSTR AEPS</span>
            <span className="block truncate text-[11px] font-medium text-slate-500">Student Portal</span>
          </span>
        </Link>

        <div ref={menusRef} className="flex items-center gap-2">
          {/* Notifications */}
          <div className="sm:relative">
            <button
              type="button"
              aria-label={`Notifications, ${unreadCount} unread`}
              aria-expanded={openMenu === 'notifications'}
              onClick={() => setOpenMenu(openMenu === 'notifications' ? null : 'notifications')}
              className="relative flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:border-indigo-200 hover:text-indigo-600"
            >
              <Bell className="h-4.5 w-4.5" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-white">
                  {unreadCount}
                </span>
              )}
            </button>

            {openMenu === 'notifications' && (
              <div className="absolute inset-x-4 top-full mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-indigo-950/10 sm:inset-x-auto sm:right-0 sm:w-80">
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
                  <span className="text-sm font-bold text-slate-900">Notifications</span>
                  {unreadCount > 0 && (
                    <button type="button" onClick={onMarkAllRead} className="cursor-pointer text-xs font-semibold text-indigo-600 hover:underline">
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <p className="px-4 py-8 text-center text-xs text-slate-500">No notifications.</p>
                  ) : (
                    notifications.map((n) => (
                      <button
                        type="button"
                        key={n._id}
                        onClick={() => onMarkAsRead(n._id)}
                        className={`block w-full cursor-pointer p-3 text-left transition-colors ${n.isRead ? 'hover:bg-slate-50' : 'bg-indigo-50/70 hover:bg-indigo-50'}`}
                      >
                        <span className="flex items-start justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900">{n.title}</span>
                          {!n.isRead && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-indigo-500" />}
                        </span>
                        <span className="mt-1 block text-[11px] leading-relaxed text-slate-600">{n.message}</span>
                        <span className="mt-1 block text-[10px] text-slate-400">{new Date(n.createdAt).toLocaleDateString()}</span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Account menu */}
          <div className="relative">
            <button
              type="button"
              aria-label="Account menu"
              aria-expanded={openMenu === 'account'}
              onClick={() => setOpenMenu(openMenu === 'account' ? null : 'account')}
              className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white pl-1.5 pr-2 transition hover:border-indigo-200"
            >
              <StudentPhoto rollNumber={rollNumber} displayName={displayName} className="h-7 w-7 rounded-lg text-xs" />
              <span className="hidden max-w-[140px] truncate text-xs font-semibold text-slate-700 lg:block">{displayName}</span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>

            {openMenu === 'account' && (
              <div className="absolute right-0 mt-2 w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-indigo-950/10">
                <div className="border-b border-slate-100 px-4 py-3">
                  <p className="truncate text-sm font-bold text-slate-900" title={displayName}>{displayName}</p>
                  {email && <p className="truncate text-xs text-slate-500" title={email}>{email}</p>}
                  <span className="mt-2 inline-block rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700">Student</span>
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>

        {/* Primary navigation: top-right corner, full-width second row on phones */}
        <nav aria-label="Primary" className="flex w-full gap-1 rounded-2xl bg-slate-100 p-1 sm:w-auto">
          {NAV_ITEMS.map(({ name, path, icon: Icon }) => {
            const isActive = location.pathname === path;
            return (
              <Link
                key={path}
                to={path}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold transition sm:flex-none ${isActive
                  ? 'bg-gradient-to-r from-indigo-700 via-blue-600 to-violet-600 text-white shadow-md shadow-indigo-500/30'
                  : 'text-slate-600 hover:bg-white hover:text-indigo-700'
                  }`}
              >
                <Icon className="h-4 w-4" />
                {name}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
};

export default StudentTopBar;
