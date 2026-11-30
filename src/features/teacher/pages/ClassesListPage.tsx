import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Card, Button, Skeleton, EmptyState, Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, Input, toast } from '@/components/ui';
import { Plus, Users, Copy, Check } from 'lucide-react';
import { ClassItem } from '../types';

export const ClassesListPage: React.FC = () => {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newClassName, setNewClassName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadClasses = async () => {
    if (!supabase) return;
    setIsLoading(true);
    try {
      const { data, error } = await supabase
        .from('classes')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setClasses((data as ClassItem[]) || []);
    } catch (err: unknown) {
      toast.error('فشل تحميل قائمة الفصول: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadClasses();
  }, []);

  const handleCreateClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim() || !supabase) return;

    setIsSubmitting(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('يرجى تسجيل الدخول أولاً');

      const { data, error } = await supabase
        .from('classes')
        .insert({
          name: newClassName.trim(),
          owner_id: user.id,
        })
        .select()
        .single();

      if (error) throw error;

      toast.success('تم إنشاء الفصل بنجاح!');
      setNewClassName('');
      setIsCreateOpen(false);
      setClasses((prev) => [data as ClassItem, ...prev]);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'فشل إنشاء الفصل');
    } finally {
      setIsSubmitting(false);
    }
  };

  const copyCode = (code: string, id: string) => {
    navigator.clipboard.writeText(code);
    setCopiedId(id);
    toast.success('تم نسخ كود الفصل');
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">إدارة الفصول الدراسية</h1>
          <p className="text-sm text-slate-500 mt-1">
            أنشئ الفصول الدراسية، أضف الطلاب واطبع بطاقات الدخول.
          </p>
        </div>

        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogTrigger asChild>
            <Button theme="staff" variant="primary">
              <Plus className="w-4 h-4 me-1.5" />
              <span>إنشاء فصل جديد</span>
            </Button>
          </DialogTrigger>
          <DialogContent theme="staff">
            <DialogHeader>
              <DialogTitle>إنشاء فصل دراسي جديد</DialogTitle>
              <DialogDescription>
                أدخل اسم الفصل (مثال: الصف الأول أ، أو اللغة العربية - مجموعة 2)
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleCreateClass} className="space-y-4 mt-2">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">اسم الفصل</label>
                <Input
                  theme="staff"
                  placeholder="مثال: الصف الثاني (ب)"
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  required
                  disabled={isSubmitting}
                />
              </div>

              <div className="flex justify-end gap-2 pt-4">
                <Button
                  theme="staff"
                  variant="outline"
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  disabled={isSubmitting}
                >
                  إلغاء
                </Button>
                <Button
                  theme="staff"
                  variant="primary"
                  type="submit"
                  disabled={isSubmitting || !newClassName.trim()}
                >
                  {isSubmitting ? 'جاري الإنشاء...' : 'إنشاء الفصل'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : classes.length === 0 ? (
        <EmptyState
          theme="staff"
          icon={<Users className="w-12 h-12 mx-auto text-slate-400" />}
          title="لا توجد فصول بعد"
          description="ابدأ بإضافة أول فصل لطلابك لإسناد الدروس ومتابعة تقدمهم."
          action={
            <Button theme="staff" variant="primary" onClick={() => setIsCreateOpen(true)}>
              إنشاء أول فصل
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {classes.map((cls) => (
            <Card key={cls.id} theme="staff" className="flex flex-col justify-between p-5 space-y-4">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-bold text-lg text-slate-800">{cls.name}</h3>
                  <div className="flex items-center gap-2 mt-2">
                    <span className="text-xs text-slate-500">كود الفصل:</span>
                    <button
                      type="button"
                      onClick={() => copyCode(cls.code, cls.id)}
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-indigo-700 font-mono font-bold text-xs transition-colors"
                      title="اضغط للنسخ"
                    >
                      <span>{cls.code}</span>
                      {copiedId === cls.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                {cls.archived && <span className="text-xs bg-slate-100 text-slate-600 px-2 py-1 rounded">مؤرشف</span>}
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span>تاريخ الإنشاء: {new Date(cls.created_at).toLocaleDateString('ar-EG')}</span>
                <Link to={`/teacher/classes/${cls.id}`}>
                  <Button theme="staff" variant="outline" className="text-xs px-3 py-1">
                    إدارة الفصل والطلاب
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};
