import React from 'react';
import { useAuth } from '@/features/auth/useAuth';
import { Button, Card } from '@/components/ui';

export const AdminDashboardPage: React.FC = () => {
  const { profile, signOut } = useAuth();

  return (
    <div className="min-h-screen bg-staff-bg font-staff p-8" dir="rtl">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex items-center justify-between border-b pb-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-800">لوحة الإدارة العليا (Super Admin)</h1>
            <p className="text-slate-500 text-sm mt-1">المسؤول: {profile?.display_name}</p>
          </div>
          <Button theme="staff" variant="outline" onClick={() => signOut()}>
            تسجيل الخروج
          </Button>
        </header>

        <Card theme="staff">
          <h2 className="text-xl font-bold mb-2">إدارة المنصة والمعلمين</h2>
          <p className="text-slate-600 text-sm">
            تم إعداد صلاحيات الإدارة العليا وسجلات التدقيق (Audit Logs) ودوال Edge Functions لدعوة المعلمين وإدارتهم بنجاح.
          </p>
        </Card>
      </div>
    </div>
  );
};
