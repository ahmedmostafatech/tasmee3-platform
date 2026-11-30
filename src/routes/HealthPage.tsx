import React, { useState, useEffect } from 'react';
import { env, envCheck } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { CheckCircle2, XCircle, Loader2, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

interface CheckItem {
  id: string;
  name: string;
  status: 'pending' | 'success' | 'error';
  message?: string;
  details?: string;
}

export const HealthPage: React.FC = () => {
  const [checks, setChecks] = useState<CheckItem[]>([
    { id: 'env', name: 'التحقق من متغيرات البيئة (Env Check)', status: 'pending' },
    { id: 'reach', name: 'الاتصال بخدمة Supabase Auth', status: 'pending' },
    { id: 'rpc', name: 'استدعاء دالة قاعدة البيانات (RPC ping)', status: 'pending' },
  ]);

  const updateCheck = (id: string, update: Partial<CheckItem>) => {
    setChecks((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...update } : item))
    );
  };

  useEffect(() => {
    async function runDiagnostics() {
      // 1. Env check
      if (!envCheck.success) {
        updateCheck('env', {
          status: 'error',
          message: 'متغيرات البيئة غير مكتملة',
          details: envCheck.errors.join(', '),
        });
        updateCheck('reach', { status: 'error', message: 'تم التخطي بسبب خطأ البيئة' });
        updateCheck('rpc', { status: 'error', message: 'تم التخطي بسبب خطأ البيئة' });
        return;
      }

      updateCheck('env', {
        status: 'success',
        message: 'تم التحقق بنجاح من VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY',
      });

      // 2. Fetch /auth/v1/health
      try {
        const authHealthUrl = `${env.VITE_SUPABASE_URL}/auth/v1/health`;
        const res = await fetch(authHealthUrl, {
          headers: {
            apikey: env.VITE_SUPABASE_ANON_KEY,
          },
        });

        if (res.ok) {
          updateCheck('reach', {
            status: 'success',
            message: `الاتصال بـ Auth شغال تمام (رمز الحالة ${res.status})`,
          });
        } else {
          let errDetail = `استجابة غير متوقعة: ${res.status} ${res.statusText}`;
          if (res.status === 401 || res.status === 403) {
            errDetail = 'المفتاح غير مصرح به أو مرفوض (Key rejected)';
          } else if (res.status === 503) {
            errDetail = 'مشروع Supabase متوقف مؤقتاً (Project paused)';
          }
          updateCheck('reach', {
            status: 'error',
            message: 'فشل الاتصال بـ Supabase Auth',
            details: errDetail,
          });
        }
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        let reason = 'خطأ شبكة غير معروف';
        if (errorMsg.includes('Failed to fetch') || errorMsg.includes('NetworkError')) {
          reason = 'تعذر الاتصال (قد يكون عنوان URL خاطئ، أو انقطاع في الاتصال، أو تم حظره بواسطة CORS/CSP)';
        }
        updateCheck('reach', {
          status: 'error',
          message: 'تعذر الوصول إلى نقطة فحص Supabase',
          details: reason,
        });
      }

      // 3. RPC ping()
      if (!supabase) {
        updateCheck('rpc', {
          status: 'error',
          message: 'عميل Supabase غير متاح',
        });
        return;
      }

      try {
        const { data, error } = await supabase.rpc('ping');
        if (error) {
          let rpcDetail = error.message;
          if (error.code === '42883' || error.message.includes('function ping() does not exist')) {
            rpcDetail = 'الدالة ping() غير منشورة في قاعدة البيانات بعد (مطلوب تشغيل migration 0000_ping.sql)';
          } else if (error.code === 'PGRST301' || error.message.includes('JWT')) {
            rpcDetail = 'مفتاح الـ API غير صالح';
          }
          updateCheck('rpc', {
            status: 'error',
            message: 'فشل استدعاء RPC ping',
            details: rpcDetail,
          });
        } else {
          updateCheck('rpc', {
            status: 'success',
            message: `تم تنفيذ ping() بنجاح - توقيت السيرفر: ${data}`,
          });
        }
      } catch (err: unknown) {
        updateCheck('rpc', {
          status: 'error',
          message: 'خطأ استثناء عند استدعاء RPC',
          details: err instanceof Error ? err.message : String(err),
        });
      }
    }

    runDiagnostics();
  }, []);

  const allPassed = checks.every((c) => c.status === 'success');
  const hasError = checks.some((c) => c.status === 'error');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 p-6 md:p-12 font-staff" dir="rtl">
      <div className="max-w-2xl mx-auto bg-white rounded-2xl shadow-sm border border-slate-200 p-6 md:p-8">
        <div className="flex items-center justify-between border-b pb-6 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">فحص صحة النظام (/health)</h1>
            <p className="text-sm text-slate-500 mt-1">
              التحقق من الاتصال وتهيئة بيئة منصة تسميع وSupabase
            </p>
          </div>
          <div className="text-start">
            {allPassed ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                النظام سليم
              </span>
            ) : hasError ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold bg-rose-100 text-rose-800 border border-rose-300">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500"></span>
                يوجد أعطال
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-semibold bg-amber-100 text-amber-800 border border-amber-300">
                <Loader2 className="w-4 h-4 animate-spin text-amber-600" />
                جاري الفحص...
              </span>
            )}
          </div>
        </div>

        <div className="space-y-4">
          {checks.map((check) => (
            <div
              key={check.id}
              className={`p-4 rounded-xl border transition-all ${
                check.status === 'success'
                  ? 'bg-emerald-50/50 border-emerald-200'
                  : check.status === 'error'
                  ? 'bg-rose-50/50 border-rose-200'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5">
                  {check.status === 'success' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                  ) : check.status === 'error' ? (
                    <XCircle className="w-5 h-5 text-rose-600 flex-shrink-0" />
                  ) : (
                    <Loader2 className="w-5 h-5 text-amber-600 animate-spin flex-shrink-0" />
                  )}
                </div>
                <div className="flex-1">
                  <h3 className="font-semibold text-slate-800 text-base">{check.name}</h3>
                  {check.message && (
                    <p
                      className={`text-sm mt-1 ${
                        check.status === 'error' ? 'text-rose-700' : 'text-slate-600'
                      }`}
                    >
                      {check.message}
                    </p>
                  )}
                  {check.details && (
                    <div className="mt-2 text-xs font-mono bg-white/80 p-2 rounded border border-slate-200 text-slate-700 break-all">
                      {check.details}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 pt-6 border-t flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-indigo-600 hover:text-indigo-800 transition-colors"
          >
            <span>العودة للرئيسية</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <span className="text-xs text-slate-400">منصة تسميع v1 - Phase 0</span>
        </div>
      </div>
    </div>
  );
};
