import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link, Outlet } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { logout } from '../store/authSlice';
import { apiFetch } from '../utils/api';
import { GlobalLoading } from './GlobalLoading';
import { StudentTopBar } from './StudentTopBar';
import {
  LayoutDashboard,
  User,
  Award,
  CheckSquare,
  Building,
  Bell,
  LogOut,
  Menu,
  X,
  ChevronRight,
  TrendingUp,
  Search,
  UserCheck,
  FileSpreadsheet,
  FileCheck2,
  Bot
} from 'lucide-react';

import type { RootState } from '../store';

interface SidebarItem {
  name: string;
  path: string;
  icon: React.ComponentType<any>;
}

export const DashboardLayout: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const { user, studentInfo } = useSelector((state: RootState) => state.auth);
  const currentUser = user || {
    name: 'Dr. S.V Phani Kumar',
    email: 'hod.cse@institution.edu',
    role: 'HOD',
    department: 'Computer Science & Engineering',
  };
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const isDarkDashboard = false;
  const isMenuDashboard = currentUser.role === 'ADMIN'
    && location.pathname === '/institution/dashboard'
    && location.hash === '#menu';

  const getDisplayName = () => {
    const role = currentUser?.role || '';
    const path = location.pathname;
    if (role === 'HOD' || path === '/department' || path === '/hod/dashboard') {
      return 'Dr. S.V Phani Kumar';
    }
    if (role === 'ADMIN' || path.startsWith('/institution') || path.startsWith('/admin')) {
      return 'Dr.K.V.Krishna Kishore';
    }
    return currentUser?.name || 'Dr. S.V Phani Kumar';
  };

  const displayName = getDisplayName();

  const handleLogout = () => {
    dispatch(logout());
    navigate('/login');
  };

  // Fetch notifications
  const fetchNotifications = async () => {
    try {
      const data = await apiFetch('/notifications', { isBackground: true });
      setNotifications(data.notifications || []);
    } catch (err) {
      console.error('Failed to load notifications', err);
    }
  };

  useEffect(() => {
    if (user) {
      fetchNotifications();
      // Poll every 120 seconds (2 minutes)
      const interval = setInterval(fetchNotifications, 120000);
      return () => clearInterval(interval);
    }
  }, [user]);

  const handleMarkAsRead = async (id: string) => {
    try {
      await apiFetch(`/notifications/${id}/read`, { method: 'PUT' });
      setNotifications(notifications.map(n => n._id === id ? { ...n, isRead: true } : n));
    } catch (err) {
      console.error(err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiFetch('/notifications/read-all', { method: 'PUT' });
      setNotifications(notifications.map(n => ({ ...n, isRead: true })));
    } catch (err) {
      console.error(err);
    }
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  // Define sidebar routes based on role
  const getSidebarItems = (): SidebarItem[] => {
    if (location.pathname === '/department' || location.pathname === '/hod/dashboard') {
      return [
        { name: 'Department Analytics', path: '/department', icon: TrendingUp },
        { name: 'Year & Section Monitor', path: '/admin/achievement-monitor', icon: TrendingUp },
        { name: 'Verification Queue', path: '/faculty/dashboard', icon: CheckSquare },
        { name: 'Enterprise Search', path: '/search', icon: Search },
      ];
    }

    switch (currentUser.role) {
      case 'STUDENT':
        return [
          { name: 'Dashboard', path: '/student/dashboard', icon: LayoutDashboard },
          { name: 'Profile Details', path: '/student/profile', icon: User },
        ];
      case 'COUNSELLOR':
        if ((user as any)?.assignedYear) {
          return [
            { name: `Year ${(user as any).assignedYear} Portal`, path: '/coordinator/dashboard', icon: LayoutDashboard },
            { name: 'Counsellor Portal', path: '/counsellor/dashboard', icon: UserCheck },
            { name: 'Admin Dashboard View', path: '/counsellor/admin-dashboard', icon: LayoutDashboard },
          ];
        }
        return [
          { name: 'Counsellor Portal', path: '/counsellor/dashboard', icon: UserCheck },
          { name: 'Admin Dashboard View', path: '/counsellor/admin-dashboard', icon: LayoutDashboard },
        ];
      case 'FACULTY':
        if ((user as any)?.assignedYear) {
          return [
            { name: `Year ${(user as any).assignedYear} Portal`, path: '/coordinator/dashboard', icon: LayoutDashboard },
            { name: 'Admin Dashboard View', path: '/coordinator/admin-dashboard', icon: LayoutDashboard },
            { name: 'Counsellor Portal', path: '/counsellor/dashboard', icon: UserCheck },
            { name: 'Verification Queue', path: '/faculty/dashboard', icon: CheckSquare },
            { name: 'Year & Section Monitor', path: '/admin/achievement-monitor', icon: TrendingUp },
            { name: 'Enterprise Search', path: '/search', icon: Search },
          ];
        }
        return [
          { name: 'Faculty Dashboard', path: '/faculty/dashboard', icon: LayoutDashboard },
          { name: 'Verification Queue', path: '/faculty/dashboard', icon: CheckSquare },
          { name: 'Year & Section Monitor', path: '/admin/achievement-monitor', icon: TrendingUp },
          { name: 'Enterprise Search', path: '/search', icon: Search },
        ];
      case 'HOD':
        return [
          { name: 'Department Analytics', path: '/department', icon: TrendingUp },
          { name: 'Year & Section Monitor', path: '/admin/achievement-monitor', icon: TrendingUp },
          { name: 'Verification Queue', path: '/faculty/dashboard', icon: CheckSquare },
          { name: 'Enterprise Search', path: '/search', icon: Search },
        ];
      case 'PLACEMENT_OFFICER':
        return [
          { name: 'Placement Analytics', path: '/placement/dashboard', icon: Building },
          { name: 'Year & Section Monitor', path: '/admin/achievement-monitor', icon: TrendingUp },
          { name: 'Enterprise Search', path: '/search', icon: Search },
        ];
      case 'ADMIN':
        return [
          { name: 'Menu', path: '/institution/dashboard#menu', icon: LayoutDashboard },
          { name: 'Executive Insights', path: '/institution/dashboard', icon: TrendingUp },
          { name: 'Certificate Uploads', path: '/admin/certificate-uploads', icon: FileCheck2 },
          { name: 'Year & Section Monitor', path: '/admin/achievement-monitor', icon: TrendingUp },
          { name: 'Verification Engine', path: '/faculty/dashboard', icon: CheckSquare },
          { name: 'Enterprise Search', path: '/search', icon: Search },
        ];
      case 'DEO':
        return [
          { name: 'Data Upload', path: '/deo/dashboard', icon: FileSpreadsheet },
        ];

      default:
        return [];
    }
  };

  // Students have only two destinations, so they get a top bar instead of a sidebar
  if (currentUser.role === 'STUDENT') {
    return (
      <div className="min-h-screen bg-linear-to-br from-indigo-50 via-slate-50 to-violet-50 text-slate-900 font-[family-name:'Plus_Jakarta_Sans',system-ui,sans-serif]">
        <GlobalLoading />
        <StudentTopBar
          displayName={displayName}
          rollNumber={studentInfo?.rollNumber}
          email={user?.email}
          notifications={notifications}
          onMarkAsRead={handleMarkAsRead}
          onMarkAllRead={handleMarkAllRead}
          onLogout={handleLogout}
        />
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 *:mx-auto">
          {children || <Outlet />}
        </main>
      </div>
    );
  }

  const sidebarItems = getSidebarItems();

  return (
    <div className={`${isMenuDashboard ? 'h-screen overflow-hidden' : 'min-h-screen'} flex flex-col md:flex-row relative ${isDarkDashboard ? 'bg-[#081026] text-slate-100' : 'bg-background text-foreground'
      }`}>
      <GlobalLoading />
      {/* Mobile Top Bar */}
      {!isMenuDashboard && <div className={`md:hidden flex items-center justify-between px-4 py-3 border-b sticky top-0 z-40 shadow-sm ${isDarkDashboard ? 'bg-[#0c1838] border-blue-900/40 text-white' : 'bg-white border-border/80 text-foreground'
        }`}>
        <div className="flex items-center gap-2">
          <Award className={`h-6 w-6 ${isDarkDashboard ? 'text-amber-400' : 'text-primary'}`} />
          <span className={`font-bold tracking-tight ${isDarkDashboard ? 'text-white' : 'text-slate-800'}`}>VFSTR AEPS SYSTEM</span>
        </div>
        <div className="flex items-center gap-3">
          {/* Notification Icon */}
          <div className="relative">
            <button
              onClick={() => setShowNotifications(!showNotifications)}
              className={`p-1.5 rounded-lg transition-all relative ${isDarkDashboard ? 'hover:bg-[#12224d] text-slate-300 hover:text-white' : 'hover:bg-slate-100 text-slate-500 hover:text-slate-800'
                }`}
            >
              <Bell className="h-5 w-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 h-4 w-4 bg-amber-500 text-slate-950 text-[9px] font-bold rounded-full flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
          <button
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className={`p-1.5 rounded-lg transition-all ${isDarkDashboard ? 'hover:bg-[#12224d] text-slate-300 hover:text-white' : 'hover:bg-slate-100 text-slate-500 hover:text-slate-800'
              }`}
          >
            {isSidebarOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>}

      {isMenuDashboard && isSidebarOpen && (
        <button
          type="button"
          aria-label="Close navigation sidebar"
          onClick={() => setIsSidebarOpen(false)}
          className="fixed inset-0 z-40 cursor-default bg-slate-950/25"
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        className={`${isMenuDashboard ? 'fixed inset-y-0 left-0 z-50 w-64 shadow-xl' : 'fixed inset-y-0 left-0 z-50 md:sticky w-64 md:translate-x-0'} border-r flex flex-col justify-between p-4 transform transition-transform duration-300 ease-in-out ${isDarkDashboard
          ? 'bg-[#0c1838] border-blue-900/40 text-slate-200'
          : 'bg-white border-border text-slate-700'
          } ${isMenuDashboard
            ? isSidebarOpen ? 'translate-x-0' : 'hidden'
            : isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="space-y-6">
          {/* Brand header */}
          <div className="flex items-center justify-between mb-4 px-2">
            <div className="flex items-center gap-3">
              <div className={`p-2 rounded-xl border ${isDarkDashboard ? 'bg-amber-500/10 border-amber-500/20 text-amber-400' : 'bg-primary/10 border-primary/20 text-primary'
                }`}>
                <Award className={`h-6 w-6 ${isDarkDashboard ? 'text-amber-400' : 'text-primary'}`} />
              </div>
              <span className={`font-extrabold tracking-tight text-lg ${isDarkDashboard ? 'text-white' : 'text-slate-800'}`}>
                VFSTR AEPS SYSTEM
              </span>
            </div>
            <button className={`${isMenuDashboard ? '' : 'md:hidden'} p-1.5 text-slate-400 hover:text-slate-800`} onClick={() => setIsSidebarOpen(false)} aria-label="Close navigation sidebar">
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* User badge */}
          <div className={`px-2 py-3 border rounded-xl flex items-center gap-3 ${isDarkDashboard ? 'bg-[#12224d]/70 border-blue-900/50 shadow-inner' : 'bg-slate-50 border-border'
            }`}>
            <div className={`h-9 w-9 font-bold rounded-full border flex items-center justify-center text-sm ${isDarkDashboard ? 'bg-amber-500/15 text-amber-400 border-amber-500/30' : 'bg-primary/10 text-primary border-primary/20'
              }`}>
              {displayName.charAt(0)}
            </div>
            <div className="min-w-0 flex-1">
              <p className={`text-xs font-semibold truncate ${isDarkDashboard ? 'text-slate-100' : 'text-slate-800'}`}>{displayName}</p>
              <span className={`text-[10px] uppercase font-semibold tracking-wider ${isDarkDashboard ? 'text-amber-400' : 'text-muted-foreground'}`}>
                {currentUser?.role.replace('_', ' ')}
              </span>
            </div>
          </div>

          {/* Links list */}
          <nav className="space-y-1">
            {sidebarItems.map((item) => {
              const [itemPath, itemHash] = item.path.split('#');
              const isActive = location.pathname === itemPath
                && (itemHash ? location.hash === `#${itemHash}` : !location.hash);
              const Icon = item.icon;
              return (
                <Link
                  key={item.name}
                  to={item.path}
                  onClick={() => {
                    setIsSidebarOpen(false);
                    if (item.path === '/coordinator/dashboard') {
                      localStorage.setItem('activePortal', 'YEAR_COORDINATOR');
                    } else if (item.path === '/counsellor/dashboard') {
                      localStorage.setItem('activePortal', 'COUNSELLOR');
                    }
                  }}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition-all group ${isActive
                    ? isDarkDashboard
                      ? 'bg-amber-500/15 border border-amber-500/30 text-amber-400 font-semibold shadow-sm'
                      : 'bg-primary/10 border border-primary/20 text-primary font-semibold'
                    : isDarkDashboard
                      ? 'text-slate-300 hover:bg-[#12224d] hover:text-white border border-transparent'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800 border border-transparent'
                    }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`h-4 w-4 transition-colors ${isActive
                      ? isDarkDashboard ? 'text-amber-400' : 'text-primary'
                      : isDarkDashboard ? 'text-slate-400 group-hover:text-slate-200' : 'text-slate-400 group-hover:text-slate-600'
                      }`} />
                    <span>{item.name}</span>
                  </div>
                  <ChevronRight className={`h-4.5 w-4.5 transition-transform ${isActive
                    ? 'translate-x-0.5 ' + (isDarkDashboard ? 'text-amber-400' : 'text-primary')
                    : isDarkDashboard ? 'text-slate-400 group-hover:translate-x-0.5 group-hover:text-slate-200' : 'text-slate-400 group-hover:translate-x-0.5'
                    }`} />
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2">
          {['ADMIN', 'PLACEMENT_OFFICER', 'HOD', 'FACULTY', 'COUNSELLOR'].includes(currentUser.role) && (
            <Link
              to="/agent"
              onClick={() => setIsSidebarOpen(false)}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-500 border border-transparent rounded-xl transition-colors hover:bg-slate-50 hover:text-primary"
            >
              <Bot className="h-4 w-4" />
              <span>Agent</span>
            </Link>
          )}
          {/* Footer logout - visible on both desktop and mobile sidebar */}
          <button
            onClick={handleLogout}
            className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-semibold border rounded-xl transition-all cursor-pointer ${isDarkDashboard
              ? 'text-red-400 bg-red-500/10 border-red-500/20 hover:bg-red-500/20 hover:text-red-300'
              : 'text-red-600 bg-red-50 border-red-200 hover:bg-red-100 hover:text-red-700'
              }`}
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Pane */}
      <div className="flex-1 flex flex-col min-w-0 relative">
        {/* Desktop Header */}
        {!isDarkDashboard && !isMenuDashboard && (
          <header className="hidden md:flex items-center justify-between px-8 py-4 bg-white border-b border-border sticky top-0 z-30 shadow-sm">
            <div>
              <span className="text-xs font-semibold text-muted-foreground uppercase tracking-widest">Portal Section</span>
              <h2 className="text-lg font-bold text-slate-800 tracking-tight mt-0.5">VFSTR AEPS System</h2>
            </div>
            <div className="flex items-center gap-4 relative">
              {/* Notifications Menu Trigger */}
              <div className="relative">
                <button
                  onClick={() => setShowNotifications(!showNotifications)}
                  className="p-2 hover:bg-slate-50 rounded-xl text-slate-500 hover:text-slate-800 border border-border transition-all relative"
                >
                  <Bell className="h-4.5 w-4.5" />
                  {unreadCount > 0 && (
                    <span className="absolute top-1.5 right-1.5 h-2 w-2 bg-primary rounded-full animate-pulse"></span>
                  )}
                </button>

                {/* Notification Overlay Popover */}
                {showNotifications && (
                  <div className="absolute right-0 mt-2 w-80 bg-white border border-border rounded-xl shadow-lg overflow-hidden z-50">
                    <div className="px-4 py-3 bg-slate-50 border-b border-border flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">Notifications</span>
                      {unreadCount > 0 && (
                        <button
                          onClick={handleMarkAllRead}
                          className="text-[10px] text-primary hover:underline font-semibold"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-border/60">
                      {notifications.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-muted-foreground">No notifications.</div>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n._id}
                            onClick={() => handleMarkAsRead(n._id)}
                            className={`p-3 text-left transition-colors cursor-pointer ${n.isRead ? 'hover:bg-slate-50 bg-transparent' : 'bg-primary/5 hover:bg-primary/10'
                              }`}
                          >
                            <div className="flex justify-between items-start gap-1">
                              <p className="text-xs font-bold text-slate-800">{n.title}</p>
                              {!n.isRead && <span className="h-1.5 w-1.5 bg-primary rounded-full mt-1 shrink-0"></span>}
                            </div>
                            <p className="text-[10px] text-slate-600 mt-1 leading-relaxed">{n.message}</p>
                            <span className="text-[9px] text-slate-400 mt-1 block">
                              {new Date(n.createdAt).toLocaleDateString()}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Profile Pill */}
              <div className="flex items-center gap-2 px-3 py-1.5 bg-slate-50 border border-border rounded-xl">
                <div className="h-6 w-6 bg-primary/15 text-primary font-bold rounded-full border border-primary/20 flex items-center justify-center text-xs">
                  {displayName.charAt(0)}
                </div>
                <span className="text-xs font-semibold text-slate-700 truncate max-w-35" title={displayName}>{displayName}</span>
              </div>

              {/* Sign Out Button */}
              <button
                onClick={handleLogout}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 hover:bg-red-105 text-red-600 hover:text-red-700 border border-red-200 rounded-xl text-xs font-bold transition-all shadow-sm active:scale-95"
              >
                <LogOut className="h-3.5 w-3.5 text-red-500" />
                <span>Sign Out</span>
              </button>
            </div>
          </header>
        )}

        {/* Dashboard Pages Mount */}
        <main className={`${isMenuDashboard ? 'flex-1 min-h-0 overflow-y-auto p-0' : 'flex-1 p-6 md:p-8 overflow-y-auto'}`}>
          {isMenuDashboard && !isSidebarOpen && (
            <button
              type="button"
              onClick={() => setIsSidebarOpen(true)}
              aria-label="Open navigation sidebar"
              className="fixed left-3 top-3 z-40 flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white/95 text-slate-700 shadow-md transition-colors hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}
          {children || <Outlet />}
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
