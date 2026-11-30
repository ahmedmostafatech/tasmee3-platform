import React from 'react';
import { Toaster as Sonner } from 'sonner';

export const ToastProvider: React.FC = () => {
  return (
    <Sonner
      dir="rtl"
      position="top-center"
      toastOptions={{
        classNames: {
          toast: 'font-staff rounded-xl border p-4 shadow-lg text-sm',
          description: 'text-xs text-slate-500',
          actionButton: 'bg-indigo-600 text-white',
          cancelButton: 'bg-slate-100 text-slate-700',
          error: 'border-rose-200 bg-rose-50 text-rose-800',
          success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
          warning: 'border-amber-200 bg-amber-50 text-amber-800',
          info: 'border-sky-200 bg-sky-50 text-sky-800',
        },
      }}
    />
  );
};
