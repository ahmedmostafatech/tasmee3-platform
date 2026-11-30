import React from 'react';
import { AlertCircle } from 'lucide-react';

interface ConfigErrorScreenProps {
  missingVars: string[];
}

export const ConfigErrorScreen: React.FC<ConfigErrorScreenProps> = ({ missingVars }) => {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-amber-50 text-slate-800" dir="rtl">
      <div className="max-w-md w-full bg-white rounded-2xl p-8 shadow-xl border border-amber-200">
        <div className="flex items-center gap-3 text-amber-600 mb-4">
          <AlertCircle className="w-8 h-8 flex-shrink-0" />
          <h1 className="text-2xl font-bold">خطأ في إعدادات البيئة</h1>
        </div>
        <p className="text-slate-600 mb-6 text-base leading-relaxed">
          التطبيق غير قادر على البدء لأن بعض متغيرات البيئة الأساسية مفقودة أو غير صحيحة.
        </p>

        <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 mb-6">
          <p className="text-sm font-semibold text-slate-700 mb-2">المتغيرات المفقودة أو غير الصحيحة:</p>
          <ul className="list-disc list-inside space-y-1 text-sm font-mono text-rose-600">
            {missingVars.map((v) => (
              <li key={v}>{v}</li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-slate-500">
          تأكد من إعداد ملف <code className="bg-slate-100 px-1 py-0.5 rounded text-slate-700">.env.local</code> أو تكوين لوحة Vercel بشكل صحيح.
        </p>
      </div>
    </div>
  );
};
