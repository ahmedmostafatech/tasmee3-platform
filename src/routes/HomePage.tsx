import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui';

export const HomePage: React.FC = () => {
  return (
    <main className="min-h-screen bg-kid-bg flex flex-col items-center justify-center p-6 text-center select-none" dir="rtl">
      {/* Mascot Placeholder */}
      <div className="mb-6 flex items-center justify-center">
        <div className="w-28 h-28 bg-white border-4 border-amber-200 rounded-full flex items-center justify-center shadow-kid text-5xl">
          🦉
        </div>
      </div>

      <h1 className="text-4xl md:text-6xl font-extrabold text-kid-ink mb-3">
        منصة تسميع
      </h1>
      <p className="text-xl md:text-2xl text-slate-600 mb-10 max-w-md">
        تعلّم الإملاء والتهجئة بطريقة سهلة وممتعة!
      </p>

      {/* Two Big Role Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-xl">
        <Link to="/student/login" className="block focus:outline-none">
          <div className="bg-white rounded-kid border-4 border-kid-teal p-8 shadow-kid hover:scale-[1.02] active:scale-[0.98] transition-all flex flex-col items-center">
            <span className="text-5xl mb-4">🎒</span>
            <h2 className="text-2xl md:text-3xl font-bold text-kid-ink mb-2">أنا بطل / طالب</h2>
            <p className="text-slate-500 text-base mb-6">ادخل صفك وابدأ حل الكلمات</p>
            <Button theme="kid" variant="secondary" className="w-full">
              دخول الطلاب
            </Button>
          </div>
        </Link>

        <Link to="/login" className="block focus:outline-none">
          <div className="bg-white rounded-kid border-4 border-kid-primary p-8 shadow-kid hover:scale-[1.02] active:scale-[0.98] transition-all flex flex-col items-center">
            <span className="text-5xl mb-4">👩‍🏫</span>
            <h2 className="text-2xl md:text-3xl font-bold text-kid-ink mb-2">أنا معلّم / مسؤول</h2>
            <p className="text-slate-500 text-base mb-6">إدارة الفصول والدروس والنتائج</p>
            <Button theme="kid" variant="primary" className="w-full">
              دخول المعلمين
            </Button>
          </div>
        </Link>
      </div>

      <footer className="mt-14 flex items-center gap-6 text-sm text-slate-400 font-staff">
        <Link to="/health" className="hover:text-slate-600 hover:underline">
          فحص الاتصال (/health)
        </Link>
        {import.meta.env.DEV && (
          <Link to="/ui" className="hover:text-slate-600 hover:underline">
            معرض العناصر (/ui)
          </Link>
        )}
      </footer>
    </main>
  );
};
