import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Button, Input, Card, toast } from '@/components/ui';
import { Lock, CheckCircle2 } from 'lucide-react';

export const AcceptInvitePage: React.FC = () => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();

    if (password.length < 10) {
      toast.error('كلمة المرور يجب أن لا تقل عن 10 خانات');
      return;
    }

    if (password !== confirmPassword) {
      toast.error('كلمتا المرور غير متطابقتين');
      return;
    }

    if (!supabase) {
      toast.error('خدمة المصادقة غير متوفرة');
      return;
    }

    setIsLoading(true);

    try {
      const { error } = await supabase.auth.updateUser({
        password: password,
      });

      if (error) {
        toast.error(error.message);
        return;
      }

      // Update profile status to active
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        await supabase.from('profiles').update({ status: 'active' }).eq('id', user.id);
      }

      toast.success('تم تعيين كلمة المرور بنجاح!');
      navigate('/teacher');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'حدث خطأ');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-staff-bg flex flex-col justify-center items-center p-6 font-staff" dir="rtl">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold text-slate-800">مرحباً بك في منصة تسميع</h1>
          <p className="text-slate-500 text-sm mt-1">يرجى تعيين كلمة مرور جديدة لحسابك التعليمي</p>
        </div>

        <Card theme="staff" className="p-8">
          <form onSubmit={handleSetPassword} className="space-y-5">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                كلمة المرور الجديدة (10 خانات على الأقل)
              </label>
              <div className="relative">
                <Input
                  theme="staff"
                  type="password"
                  placeholder="••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isLoading}
                  required
                  className="ps-10"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                تأكيد كلمة المرور
              </label>
              <div className="relative">
                <Input
                  theme="staff"
                  type="password"
                  placeholder="••••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  disabled={isLoading}
                  required
                  className="ps-10"
                />
                <Lock className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <Button
              theme="staff"
              variant="primary"
              type="submit"
              disabled={isLoading}
              className="w-full justify-center"
            >
              {isLoading ? 'جاري الحفظ...' : 'تأكيد ودخول لوحة المعلم'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
};
