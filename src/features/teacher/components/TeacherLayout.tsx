import React from 'react';
import { NavLink, Outlet, Link } from 'react-router-dom';
import { useAuth } from '@/features/auth';
import { LayoutDashboard, Users, BookOpen, LogOut, BarChart3 } from 'lucide-react';
import { Button } from '@/components/ui';
import { usePlatformMessages } from '../usePlatformMessages';

export const TeacherLayout: React.FC = () => {
  const { profile, signOut } = useAuth();
  const messages = usePlatformMessages();

  const navLinks = [
    { to: '/teacher', label: 'الرئيسية', icon: LayoutDashboard, end: true },
    { to: '/teacher/classes', label: 'فصولي', icon: Users },
    { to: '/teacher/lessons', label: 'دروسي والقوالب', icon: BookOpen },
    { to: '/teacher/results', label: 'النتائج', icon: BarChart3 },
  ];

  return (
    <div className="teacher-shell min-h-screen bg-staff-bg font-staff text-staff-ink flex flex-col md:flex-row" dir="rtl">
      {/* Desktop Sidebar (RTL Right side) */}
      <aside className="hidden md:flex flex-col w-64 bg-white border-s border-staff-border p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-8">
          <span className="text-3xl">🦉</span>
          <div>
            <Link to="/" className="font-bold text-lg text-slate-800 hover:text-indigo-600">منصة تسميع</Link>
            <p className="text-xs text-slate-400">بوابة المعلم</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1">
          {navLinks.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3 rounded-staff text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-staff-primary text-white shadow-sm'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`
              }
            >
              <item.icon className="w-5 h-5 flex-shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="pt-6 border-t border-slate-100 flex flex-col gap-3">
          <div className="flex items-center gap-3 px-2">
            <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-sm">
              {profile?.display_name?.charAt(0) || 'م'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-800 truncate">{profile?.display_name}</p>
              <p className="text-xs text-slate-400 truncate">{profile?.role === 'super_admin' ? 'مشرف عام' : 'معلم'}</p>
            </div>
          </div>
          <Button
            theme="staff"
            variant="ghost"
            onClick={() => signOut()}
            className="w-full justify-start text-rose-600 hover:bg-rose-50 hover:text-rose-700"
          >
            <LogOut className="w-4 h-4 me-2" />
            <span>تسجيل الخروج</span>
          </Button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col min-w-0 pb-20 md:pb-8">
        <header className="h-16 bg-white border-b border-staff-border flex items-center justify-between px-6 md:px-8">
          <h2 className="text-lg font-bold text-slate-800">فضاء المعلم</h2>
          <div className="flex items-center gap-4">
            <Link to="/" className="text-sm text-slate-500 hover:text-indigo-600">
              الصفحة الرئيسية
            </Link>
          </div>
        </header>

        <div className="flex-1 p-6 md:p-8 overflow-y-auto">
          {messages.maintenance && <div role="status" className="mb-6 p-4 rounded-staff border border-amber-300 bg-amber-50 text-amber-950 text-sm leading-7 break-words print:hidden"><strong>تنبيه من إدارة المنصة: </strong>{messages.maintenance}</div>}
          <Outlet />
          {messages.support && <aside aria-label="التواصل مع الدعم" className="mt-8 p-4 rounded-staff border border-slate-200 bg-white text-sm text-slate-600 leading-7 break-words print:hidden"><h2 className="font-semibold text-slate-800">محتاج مساعدة؟</h2><p>{messages.support}</p></aside>}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white border-t border-staff-border flex justify-around p-2 z-40 shadow-lg">
        {navLinks.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `flex flex-col items-center py-1.5 px-3 rounded-lg text-xs font-medium transition-colors ${
                isActive ? 'text-staff-primary font-bold' : 'text-slate-500'
              }`
            }
          >
            <item.icon className="w-5 h-5 mb-1" />
            <span>{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
};
