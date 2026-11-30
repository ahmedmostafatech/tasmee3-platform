import React from 'react';
import { useAuth } from '@/features/auth/useAuth';
import { Button } from '@/components/ui';
import { ShieldAlert } from 'lucide-react';

export const SuspendedPage: React.FC = () => {
  const { signOut } = useAuth();

  return (
    <div className="min-h-screen bg-rose-50 flex items-center justify-center p-6 font-staff" dir="rtl">
      <div className="max-w-md w-full bg-white rounded-2xl p-8 shadow-lg border border-rose-200 text-center">
        <div className="w-16 h-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto mb-4">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold text-slate-800 mb-2">الحساب موقوف</h1>
        <p className="text-slate-600 text-sm mb-6 leading-relaxed">
          تم إيقاف حسابك مؤقتاً من قبل إدارة المنصة. يرجى التواصل مع المسؤول لمزيد من التفاصيل.
        </p>
        <Button
          theme="staff"
          variant="danger"
          onClick={() => signOut()}
          className="w-full justify-center"
        >
          تسجيل الخروج
        </Button>
      </div>
    </div>
  );
};
