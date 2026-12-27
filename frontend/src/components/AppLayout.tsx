import React, { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  CheckSquare,
  Clock,
  FileSpreadsheet,
  FolderKanban,
  Globe,
  GraduationCap,
  Inbox,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../lib/auth';
import { api, fmtDateTime, getToken } from '../lib/api';
import { Modal } from './Ui';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  linkPath: string;
  isRead: boolean;
  createdAt: string;
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, isAdminOrHr, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifs, setNotifs] = useState<NotificationItem[]>([]);
  const [pwOpen, setPwOpen] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [pwMsg, setPwMsg] = useState('');

  const loadNotifs = async () => {
    try {
      const data = await api<NotificationItem[]>('/notifications');
      setNotifs(data);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadNotifs();
    const token = getToken();
    let es: EventSource | null = null;
    if (token) {
      es = new EventSource(`/api/notifications/stream?token=${encodeURIComponent(token)}`);
      es.onmessage = (ev) => {
        try {
          const item = JSON.parse(ev.data);
          setNotifs((prev) => [item, ...prev.filter((x) => x.id !== item.id)]);
        } catch {}
      };
    }
    const timer = setInterval(loadNotifs, 45000);
    return () => {
      clearInterval(timer);
      if (es) es.close();
    };
  }, []);

  const unread = notifs.filter((n) => !n.isRead).length;

  const markAllRead = async () => {
    await api('/notifications/read-all', { method: 'PATCH' });
    setNotifs((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const isMentor = Boolean(user?.roles.includes('MENTOR'));
  const isIntern = Boolean(user?.roles.includes('INTERN'));
  const isClient = Boolean(user?.roles.includes('CLIENT'));

  const navItems = isAdminOrHr
    ? [
        { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
        { to: '/projects', label: 'Projects', icon: FolderKanban },
        { to: '/tasks', label: 'All Tasks', icon: CheckSquare },
        { to: '/admin/employees', label: 'Employees', icon: Users },
        { to: '/admin/internships', label: 'Internships', icon: GraduationCap },
        { to: '/admin/applications', label: 'Applications', icon: Briefcase },
        { to: '/admin/clients', label: 'Clients', icon: Building2 },
        { to: '/admin/enquiries', label: 'Enquiries CRM', icon: Inbox },
        { to: '/admin/worktime', label: 'Worktime', icon: Clock },
        { to: '/workspace', label: 'Workspace', icon: MessageSquare },
        { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
        { to: '/admin/certificates', label: 'Certificates', icon: ShieldCheck },
        { to: '/admin/drive', label: 'Drive & Excel DB', icon: FileSpreadsheet },
        { to: '/admin/website', label: 'Website CMS', icon: Globe },
        { to: '/admin/emails', label: 'Email Logs', icon: Mail },
      ]
    : isMentor
    ? [
        { to: '/mentor', label: 'Mentor Portal', icon: GraduationCap, end: true },
        { to: '/projects', label: 'Projects', icon: FolderKanban },
        { to: '/tasks', label: 'Tasks & Reviews', icon: CheckSquare },
        { to: '/workspace', label: 'Workspace', icon: MessageSquare },
      ]
    : isIntern
    ? [
        { to: '/intern', label: 'Intern Portal', icon: GraduationCap, end: true },
        { to: '/projects', label: 'My Projects', icon: FolderKanban },
        { to: '/tasks', label: 'My Tasks', icon: CheckSquare },
        { to: '/worktime', label: 'Worktime & Reports', icon: Clock },
        { to: '/workspace', label: 'Workspace', icon: MessageSquare },
      ]
    : isClient
    ? [
        { to: '/client', label: 'Client Portal', icon: Building2, end: true },
      ]
    : [
        { to: '/employee', label: 'Overview', icon: LayoutDashboard, end: true },
        { to: '/projects', label: 'My Projects', icon: FolderKanban },
        { to: '/tasks', label: 'My Tasks', icon: CheckSquare },
        { to: '/worktime', label: 'Worktime & Reports', icon: Clock },
        { to: '/workspace', label: 'Workspace', icon: MessageSquare },
      ];

  return (
    <div className="min-h-screen flex bg-sr-soft">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-sr-navy/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-sr-navy text-white flex flex-col transition-transform ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
          <div>
            <div className="text-xs font-extrabold tracking-[0.18em] text-sr-amber">
              STANDALONE
            </div>
            <div className="text-sm font-bold tracking-[0.14em] text-white">
              ROBOTICS
            </div>
            <div className="text-[10px] text-slate-300 mt-0.5 uppercase tracking-widest">
              {isAdminOrHr ? 'Executive Portal' : 'Employee Workspace'}
            </div>
          </div>
          <button
            className="lg:hidden text-slate-300"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                    isActive
                      ? 'bg-sr-blue text-white shadow-sm'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="bg-white/5 rounded-xl p-3">
            <div className="text-xs font-bold text-white truncate">
              {user?.fullName}
            </div>
            <div className="text-[11px] text-slate-300 truncate">
              {user?.employeeCode || user?.roles.join(', ')}
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              {user?.roles.map((r) => (
                <span
                  key={r}
                  className="text-[10px] px-1.5 py-0.5 rounded bg-sr-amber/20 text-sr-amber font-semibold"
                >
                  {r}
                </span>
              ))}
            </div>
          </div>
          <button
            onClick={() => {
              setPwMsg('');
              setPwOpen(true);
            }}
            className="w-full flex items-center justify-center gap-2 py-1.5 rounded-xl text-xs font-medium text-slate-300 hover:bg-white/10 transition"
          >
            <KeyRound className="w-3.5 h-3.5" />
            Change Password
          </button>
          <button
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-xs font-semibold text-slate-200 hover:bg-white/10 transition"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white/90 backdrop-blur border-b border-sr-line px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-sr-line text-sr-navy"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:block text-xs text-sr-muted font-medium">
              {user?.designation || 'Standalone Robotics Ecosystem'}
            </div>
          </div>

          <div className="flex items-center gap-3 relative">
            <a
              href="/"
              className="text-xs font-semibold text-sr-blue hover:underline hidden sm:inline"
            >
              Public Website
            </a>
            <button
              onClick={() => setNotifOpen((o) => !o)}
              className="relative p-2 rounded-xl border border-sr-line bg-white hover:bg-sr-soft text-sr-navy"
              aria-label="Notifications"
            >
              <Bell className="w-4 h-4" />
              {unread > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-sr-amber text-sr-navy text-[10px] font-bold flex items-center justify-center">
                  {unread}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-80 sm:w-96 bg-white border border-sr-line rounded-2xl shadow-xl overflow-hidden z-50">
                <div className="px-4 py-3 border-b border-sr-line flex items-center justify-between">
                  <span className="text-sm font-bold text-sr-navy">
                    Notifications ({unread} unread)
                  </span>
                  {unread > 0 && (
                    <button
                      onClick={markAllRead}
                      className="text-xs font-semibold text-sr-blue hover:underline"
                    >
                      Mark all read
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-sr-line">
                  {notifs.length === 0 ? (
                    <div className="p-6 text-center text-xs text-sr-muted">
                      No notifications yet.
                    </div>
                  ) : (
                    notifs.map((n) => (
                      <button
                        key={n.id}
                        onClick={async () => {
                          if (!n.isRead) {
                            await api(`/notifications/${n.id}/read`, { method: 'PATCH' });
                            setNotifs((prev) =>
                              prev.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)),
                            );
                          }
                          setNotifOpen(false);
                          if (n.linkPath) navigate(n.linkPath);
                        }}
                        className={`w-full text-left px-4 py-3 hover:bg-sr-soft transition ${
                          n.isRead ? 'bg-white' : 'bg-sr-tint/40'
                        }`}
                      >
                        <div className="text-xs font-bold text-sr-navy">{n.title}</div>
                        <div className="text-[11px] text-sr-muted mt-0.5 line-clamp-2 whitespace-pre-line">
                          {n.message}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1">
                          {fmtDateTime(n.createdAt)}
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      <Modal open={pwOpen} title="Change Password" onClose={() => setPwOpen(false)} maxWidth="max-w-sm">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setPwMsg('');
            try {
              const res = await api<{ message: string }>('/auth/change-password', {
                method: 'POST',
                body: JSON.stringify(pwForm),
              });
              setPwForm({ currentPassword: '', newPassword: '' });
              setPwMsg(res.message);
            } catch (err: any) {
              setPwMsg(err.message);
            }
          }}
          className="space-y-3"
        >
          <div>
            <label className="label">Current Password</label>
            <input
              type="password"
              className="input"
              required
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
            />
          </div>
          <div>
            <label className="label">New Password (min 8 chars)</label>
            <input
              type="password"
              minLength={8}
              className="input"
              required
              value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
            />
          </div>
          {pwMsg && <div className="text-xs font-semibold text-sr-blue">{pwMsg}</div>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setPwOpen(false)}>Close</button>
            <button type="submit" className="btn-primary">Update</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
