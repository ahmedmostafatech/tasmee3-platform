import React from 'react';
import { useAuth } from '@/features/auth/useAuth';
import { Button, Card } from '@/components/ui';

export const TeacherDashboardPage: React.FC = () => {
  const { profile, signOut } = useAuth();

  return (
    <div className="min-h-screen bg-staff-bg font-staff p-8" dir="rtl">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex items-center justify-between border-b pb-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-800">لوحة المعلم</h1>
            <p className="text-slate-500 text-sm mt-1">مرحباً بك، {profile?.display_name}</p>
          </div>
          <Button theme="staff" variant="outline" onClick={() => signOut()}>
            تسجيل الخروج
          </Button>
        </header>

        <Card theme="staff">
          <h2 className="text-xl font-bold mb-2">الفصول والدروس</h2>
          <p className="text-slate-600 text-sm">
            تم إعداد المصادقة وطبقة قاعدة البيانات بنجاح في Phase 1. ميزات إدارة الفصول والطلاب ستكتمل في المرحلة القادمة.
          </p>
        </Card>
      </div>
    </div>
  );
};
