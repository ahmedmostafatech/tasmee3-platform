import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Card, Button, Skeleton, Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, Table, TableHeader, TableBody, TableRow, TableHead, TableCell, Tabs, TabsList, TabsTrigger, TabsContent, toast } from '@/components/ui';
import { UserPlus, RefreshCw, Printer, Trash2 } from 'lucide-react';
import { ClassItem, StudentItem } from '../types';
import { ClassResultsPanel } from '@/features/results/TeacherResultsPage';

export const ClassDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [classData, setClassData] = useState<ClassItem | null>(null);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Settings
  const [isUpdatingSettings, setIsUpdatingSettings] = useState(false);

  // Add students modal
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [namesText, setNamesText] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [newlyCreatedStudents, setNewlyCreatedStudents] = useState<StudentItem[]>([]);
  const [showPrintCards, setShowPrintCards] = useState(false);

  const loadData = async () => {
    if (!id || !supabase) return;
    setIsLoading(true);
    try {
      const [classRes, studentsRes] = await Promise.all([
        supabase.from('classes').select('*').eq('id', id).single(),
        supabase.from('students').select('id,class_id,auth_user_id,display_name,avatar,failed_attempts,locked_until,archived,created_at').eq('class_id', id).eq('archived', false).order('created_at', { ascending: false }),
      ]);

      if (classRes.error) throw classRes.error;
      setClassData(classRes.data as ClassItem);
      if (studentsRes.data) setStudents(studentsRes.data as StudentItem[]);
    } catch (err: unknown) {
      toast.error('خطأ في تحميل الفصل: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleToggleSetting = async (field: 'join_open' | 'roster_visible' | 'strict_arabic') => {
    if (!classData || !supabase) return;
    setIsUpdatingSettings(true);
    const newValue = !classData[field];

    try {
      const { error } = await supabase
        .from('classes')
        .update({ [field]: newValue })
        .eq('id', classData.id);

      if (error) throw error;
      setClassData({ ...classData, [field]: newValue });
      toast.success('تم تحديث إعدادات الفصل');
    } catch (err: unknown) {
      toast.error('فشل حفظ الإعداد: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsUpdatingSettings(false);
    }
  };

  const handleRegenerateCode = async () => {
    if (!classData || !supabase) return;
    try {
      const { data, error } = await supabase.rpc('regenerate_class_code', {
        p_class_id: classData.id,
      });

      if (error) throw error;
      setClassData({ ...classData, code: data });
      toast.success('تم تجديد كود الفصل بنجاح!');
    } catch (err: unknown) {
      toast.error('فشل تجديد الكود: ' + (err instanceof Error ? err.message : String(err)));
    }
  };

  const handleAddStudents = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!namesText.trim() || !classData || !supabase) return;

    const names = namesText
      .split('\n')
      .map((n) => n.trim())
      .filter((n) => n.length > 0);

    if (names.length === 0) return;

    setIsAdding(true);

    try {
      // Call teacher-roster-create edge function
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;

      const functionUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/teacher-roster-create`;

      const res = await fetch(functionUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          classId: classData.id,
          names,
        }),
      });

      const resJson = await res.json();
      if (!res.ok) {
        throw new Error(resJson.error || 'فشل إضافة الطلاب');
      }

      toast.success(`تمت إضافة ${resJson.students.length} طالب بنجاح!`);
      setNewlyCreatedStudents(resJson.students);
      setShowPrintCards(true);
      setIsAddOpen(false);
      setNamesText('');
      loadData();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'فشل إضافة الطلاب');
    } finally {
      setIsAdding(false);
    }
  };

  const handleArchiveStudent = async (studentId: string) => {
    if (!confirm('هل أنت متأكد من رغبتك في أرشفة هذا الطالب؟') || !supabase) return;

    try {
      const { error } = await supabase
        .from('students')
        .update({ archived: true })
        .eq('id', studentId);

      if (error) throw error;
      toast.success('تمت أرشفة الطالب');
      setStudents((prev) => prev.filter((s) => s.id !== studentId));
    } catch (err: unknown) {
      toast.error('فشل الأرشفة: ' + (err instanceof Error ? err.message : String(err)));
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-5xl mx-auto">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (!classData) {
    return (
      <div className="text-center p-12">
        <p className="text-slate-600">الفصل غير موجود أو تم حذفه.</p>
        <Link to="/teacher/classes" className="text-indigo-600 underline mt-2 inline-block">
          العودة لقائمة الفصول
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header breadcrumb */}
      <div className="class-report-hide flex items-center gap-2 text-sm text-slate-500">
        <Link to="/teacher/classes" className="hover:text-indigo-600">
          فصولي
        </Link>
        <span>/</span>
        <span className="text-slate-800 font-bold">{classData.name}</span>
      </div>

      {/* Class Overview Card */}
      <Card theme="staff" className="class-report-hide p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-800">{classData.name}</h1>
            <p className="text-xs text-slate-500 mt-1">
              تاريخ الإنشاء: {new Date(classData.created_at).toLocaleDateString('ar-EG')}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-2 flex items-center gap-2">
              <span className="text-xs text-slate-500">كود الدخول:</span>
              <span className="text-xl font-mono font-extrabold text-indigo-700 tracking-wider">
                {classData.code}
              </span>
              <button
                type="button"
                onClick={handleRegenerateCode}
                title="تجديد كود الفصل"
                className="p-1 hover:bg-slate-200 rounded text-slate-500"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>

            <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
              <DialogTrigger asChild>
                <Button theme="staff" variant="primary">
                  <UserPlus className="w-4 h-4 me-1.5" />
                  <span>إضافة طلاب</span>
                </Button>
              </DialogTrigger>
              <DialogContent theme="staff">
                <DialogHeader>
                  <DialogTitle>إضافة طلاب للفصل</DialogTitle>
                  <DialogDescription>
                    الصق أسماء الطلاب هنا، كل اسم في سطر مستقل. سيتم إنشاء كلمات مرور صورية تلقائياً.
                  </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleAddStudents} className="space-y-4 mt-2">
                  <textarea
                    rows={6}
                    className="w-full p-3 rounded-staff border border-staff-border font-staff text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    placeholder="محمد علي&#10;سارة أحمد&#10;خالد إبراهيم"
                    value={namesText}
                    onChange={(e) => setNamesText(e.target.value)}
                    required
                    disabled={isAdding}
                  />

                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      theme="staff"
                      variant="outline"
                      type="button"
                      onClick={() => setIsAddOpen(false)}
                      disabled={isAdding}
                    >
                      إلغاء
                    </Button>
                    <Button
                      theme="staff"
                      variant="primary"
                      type="submit"
                      disabled={isAdding || !namesText.trim()}
                    >
                      {isAdding ? 'جاري الإنشاء...' : 'إضافة وإنشاء البطاقات'}
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Quick Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6 pt-6 border-t border-slate-100 text-sm">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={classData.join_open}
              onChange={() => handleToggleSetting('join_open')}
              disabled={isUpdatingSettings}
              className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
            />
            <span className="text-slate-700">الانضمام مفتوح (Join Open)</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={classData.roster_visible}
              onChange={() => handleToggleSetting('roster_visible')}
              disabled={isUpdatingSettings}
              className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
            />
            <span className="text-slate-700">قائمة الطلاب مرئية في شاشة الدخول</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={classData.strict_arabic}
              onChange={() => handleToggleSetting('strict_arabic')}
              disabled={isUpdatingSettings}
              className="rounded text-indigo-600 focus:ring-indigo-500 w-4 h-4"
            />
            <span className="text-slate-700">تدقيق إملائي عربي صارم (الهمزات والتاء)</span>
          </label>
        </div>
      </Card>

      {/* Tabs */}
      <Tabs defaultValue="students" className="w-full">
        <TabsList theme="staff" className="class-report-hide">
          <TabsTrigger theme="staff" value="students">
            قائمة الطلاب ({students.length})
          </TabsTrigger>
          <TabsTrigger theme="staff" value="results">النتائج</TabsTrigger>
        </TabsList>

        <TabsContent value="students" className="mt-4">
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>الصورة الرمزية</TableHead>
                  <TableHead>اسم الطالب</TableHead>
                  <TableHead>تاريخ الإضافة</TableHead>
                  <TableHead>محاولات فاشلة</TableHead>
                  <TableHead className="text-end">إجراءات</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {students.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-slate-400">
                      لا يوجد طلاب مسجلون في هذا الفصل حتى الآن.
                    </TableCell>
                  </TableRow>
                ) : (
                  students.map((student) => (
                    <TableRow key={student.id}>
                      <TableCell>
                        <div className="w-9 h-9 rounded-full bg-amber-100 flex items-center justify-center text-lg">
                          {student.avatar === 'bear' ? '🐻' : student.avatar === 'cat' ? '🐱' : student.avatar === 'fox' ? '🦊' : student.avatar === 'lion' ? '🦁' : '🦉'}
                        </div>
                      </TableCell>
                      <TableCell className="font-semibold text-slate-800">
                        {student.display_name}
                      </TableCell>
                      <TableCell className="text-xs text-slate-500">
                        {new Date(student.created_at).toLocaleDateString('ar-EG')}
                      </TableCell>
                      <TableCell>
                        {student.failed_attempts > 0 ? (
                          <span className="text-xs text-rose-600 font-bold">{student.failed_attempts}</span>
                        ) : (
                          <span className="text-xs text-slate-400">0</span>
                        )}
                      </TableCell>
                      <TableCell className="text-end">
                        <Button
                          theme="staff"
                          variant="ghost"
                          onClick={() => handleArchiveStudent(student.id)}
                          className="text-rose-600 hover:bg-rose-50 p-1.5"
                          title="أرشفة الطالب"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
        <TabsContent value="results" className="mt-4"><ClassResultsPanel classId={classData.id} /></TabsContent>
      </Tabs>

      {/* Printable Cards Modal */}
      {showPrintCards && newlyCreatedStudents.length > 0 && (
        <Dialog open={showPrintCards} onOpenChange={setShowPrintCards}>
          <DialogContent theme="staff" className="max-w-3xl max-h-[85vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center justify-between">
                <span>بطاقات دخول الطلاب المنشأة حديثاً</span>
                <Button
                  theme="staff"
                  variant="primary"
                  onClick={() => window.print()}
                  className="print:hidden text-xs"
                >
                  <Printer className="w-4 h-4 me-1.5" />
                  <span>طباعة البطاقات (A4)</span>
                </Button>
              </DialogTitle>
              <DialogDescription>
                هذه البطاقات تظهر لمرة واحدة فقط حفاظاً على الأمان. قم بطباعتها أو تصويرها الآن قبل إغلاق النافذة.
              </DialogDescription>
            </DialogHeader>

            {/* Printable Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4 print:grid-cols-2 print:gap-4">
              {newlyCreatedStudents.map((st) => (
                <div
                  key={st.id}
                  className="border-2 border-dashed border-slate-300 rounded-2xl p-4 bg-amber-50/40 flex flex-col items-center text-center page-break-inside-avoid"
                >
                  <div className="text-3xl mb-1">
                    {st.avatar === 'bear' ? '🐻' : st.avatar === 'cat' ? '🐱' : st.avatar === 'fox' ? '🦊' : '🦁'}
                  </div>
                  <h3 className="text-lg font-bold text-slate-800">{st.display_name}</h3>
                  <p className="text-xs text-slate-500 mb-3">فصل: {classData.name} | كود: <span className="font-mono font-bold text-indigo-700">{classData.code}</span></p>

                  <div className="bg-white rounded-xl p-3 border border-amber-200 w-full">
                    <p className="text-xs text-slate-500 mb-1.5 font-medium">كلمة المرور الصورية (بالترتيب):</p>
                    <div className="flex justify-center gap-3 text-3xl">
                      {st.picturePassword?.map((emoji, idx) => (
                        <span key={idx} className="bg-amber-100/70 p-1.5 rounded-lg border border-amber-300">
                          {emoji}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
