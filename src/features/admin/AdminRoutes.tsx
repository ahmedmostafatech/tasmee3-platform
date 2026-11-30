import { useEffect } from 'react';
import { Link, NavLink, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth } from '@/features/auth';
import { Button } from '@/components/ui';
import { AdminMfaGate } from './components/AdminMfaGate';
import { OverviewPage } from './pages/OverviewPage';
import { PeoplePage } from './pages/PeoplePage';
import { ContentPage } from './pages/ContentPage';
import { AuditPage } from './pages/AuditPage';
import { SettingsPage } from './pages/SettingsPage';
import { HealthPage } from './pages/HealthPage';
import './admin.css';

const links = [
  { path: '/admin', title: 'نظرة عامة', icon: '▦', end: true },
  { path: '/admin/teachers', title: 'المعلّمون', icon: '♙' },
  { path: '/admin/classes', title: 'الفصول', icon: '▣' },
  { path: '/admin/students', title: 'الطلاب', icon: '♧' },
  { path: '/admin/content', title: 'المحتوى', icon: '▤' },
  { path: '/admin/audit', title: 'سجل التدقيق', icon: '≡' },
  { path: '/admin/settings', title: 'الإعدادات', icon: '⚙' },
  { path: '/admin/health', title: 'صحة المنصة', icon: '♡' },
];

function AdminLayout() {
  const { profile, signOut } = useAuth();
  useEffect(() => {
    const previous = document.documentElement.dataset.theme;
    document.documentElement.dataset.theme = 'staff';
    return () => { document.documentElement.dataset.theme = previous; };
  }, []);
  return <div className="admin-app" dir="rtl" data-theme="staff">
    <aside className="admin-sidebar"><Link to="/admin" className="text-xl font-bold">🦉 تسميع</Link><p className="text-sm text-slate-500 mb-6">إدارة المنصة</p>
      <nav aria-label="صفحات الإدارة">{links.map(link => <NavLink end={link.end} key={link.path} to={link.path}><span aria-hidden="true">{link.icon}</span>{link.title}</NavLink>)}</nav>
      <div className="mt-auto pt-6 border-t space-y-3"><p className="text-sm break-words">{profile?.display_name}</p><Button theme="staff" variant="outline" onClick={() => { void signOut(); }}>تسجيل الخروج</Button></div>
    </aside>
    <div className="admin-workspace"><header className="admin-header"><span className="font-bold">لوحة الإدارة العليا</span><span className="admin-secure">✓ تحقق بخطوتين</span><Link to="/teacher" className="text-sm text-indigo-700 underline">بوابة المعلّم</Link></header><main className="admin-main"><Outlet /></main></div>
    <nav className="admin-mobile-nav" aria-label="التنقل السريع للإدارة">
      {links.filter(link => ['/admin', '/admin/teachers', '/admin/classes', '/admin/content'].includes(link.path)).map(link => <NavLink end={link.end} key={link.path} to={link.path}>{link.title}</NavLink>)}
      <details><summary>المزيد</summary><div>{links.filter(link => ['/admin/students', '/admin/audit', '/admin/settings', '/admin/health'].includes(link.path)).map(link => <Link key={link.path} to={link.path}>{link.title}</Link>)}<button onClick={() => { void signOut(); }}>تسجيل الخروج</button></div></details>
    </nav>
  </div>;
}

export default function AdminRoutes() {
  return <AdminMfaGate><Routes><Route element={<AdminLayout />}>
    <Route index element={<OverviewPage />} />
    <Route path="teachers" element={<PeoplePage key="teachers" section="teachers" />} />
    <Route path="classes" element={<PeoplePage key="classes" section="classes" />} />
    <Route path="students" element={<PeoplePage key="students" section="students" />} />
    <Route path="content" element={<ContentPage />} />
    <Route path="audit" element={<AuditPage />} />
    <Route path="settings" element={<SettingsPage />} />
    <Route path="health" element={<HealthPage />} />
    <Route path="*" element={<Navigate to="/admin" replace />} />
  </Route></Routes></AdminMfaGate>;
}
