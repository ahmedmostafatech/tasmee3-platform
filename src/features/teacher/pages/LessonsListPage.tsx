import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Card, Button, Skeleton, EmptyState, Badge, Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, toast } from '@/components/ui';
import { Plus, BookOpen, Copy } from 'lucide-react';
import { LessonItem, ClassItem } from '../types';
import { normalizePracticeSettings } from '@/features/practice/settings';

export const LessonsListPage: React.FC = () => {
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [templates, setTemplates] = useState<LessonItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Assign modal state
  const [selectedLesson, setSelectedLesson] = useState<LessonItem | null>(null);
  const [selectedClassId, setSelectedClassId] = useState('');
  const [assignMode, setAssignMode] = useState<'guided' | 'exam'>('guided');
  const [inputStyle, setInputStyle] = useState<'tiles' | 'keyboard'>('tiles');
  const [isAssigning, setIsAssigning] = useState(false);
  const [isAssignOpen, setIsAssignOpen] = useState(false);

  const loadData = async () => {
    if (!supabase) return;
    setIsLoading(true);
    try {
      const [lessonsRes, templatesRes, classesRes] = await Promise.all([
        supabase.from('lessons').select('*').eq('is_template', false).order('created_at', { ascending: false }),
        supabase.from('lessons').select('*').eq('is_template', true).eq('template_published', true).order('created_at', { ascending: false }),
        supabase.from('classes').select('*').eq('archived', false),
      ]);

      if (lessonsRes.data) setLessons(lessonsRes.data as LessonItem[]);
      if (templatesRes.data) setTemplates(templatesRes.data as LessonItem[]);
      if (classesRes.data) {
        setClasses(classesRes.data as ClassItem[]);
        if (classesRes.data.length > 0) setSelectedClassId(classesRes.data[0].id);
      }
    } catch (err: unknown) {
      toast.error('خطأ في تحميل الدروس: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCopyTemplate = async (template: LessonItem) => {
    if (!supabase) return;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('يرجى تسجيل الدخول');

      // Fetch template words
      const { data: wordsData, error: wordsError } = await supabase
        .from('words')
        .select('*')
        .eq('lesson_id', template.id).eq('archived', false).order('pos');
      if (wordsError) throw wordsError;

      // Create new lesson for current teacher
      const { error: lessonError } = await supabase.rpc('save_lesson', {
        p_lesson_id: null,
        p_title: `${template.title.slice(0, 92)} (نسخة)`,
        p_description: template.description || '',
        p_settings: normalizePracticeSettings(template.practice_settings),
        p_words: (wordsData ?? []).map(word => ({
          text: word.text, lang: word.lang, hint: word.hint, emoji: word.emoji,
          image_path: word.image_path, audio_path: word.audio_path, pos: word.pos,
        })),
      });

      if (lessonError) throw lessonError;

      toast.success('تم نسخ القالب إلى دروسك بنجاح!');
      loadData();
    } catch (err: unknown) {
      toast.error('فشل نسخ القالب: ' + (err instanceof Error ? err.message : String(err)));
    }
  };

  const handleAssignLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLesson || !selectedClassId || !supabase) return;

    setIsAssigning(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('يرجى تسجيل الدخول');

      const { error } = await supabase.from('assignments').insert({
        class_id: selectedClassId,
        lesson_id: selectedLesson.id,
        mode: assignMode,
        input_style: inputStyle,
        active: true,
        created_by: user.id,
      });

      if (error) throw error;
      toast.success('تم إسناد الدرس للفصل بنجاح!');
      setIsAssignOpen(false);
    } catch (err: unknown) {
      toast.error('فشل إسناد الدرس: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsAssigning(false);
    }
  };

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">مكتبة الدروس والواجبات</h1>
          <p className="text-sm text-slate-500 mt-1">
            أنشئ قوائم الكلمات، أضف التلميحات والصوت، وأسندها لفصولك.
          </p>
        </div>

        <Link to="/teacher/lessons/new">
          <Button theme="staff" variant="primary">
            <Plus className="w-4 h-4 me-1.5" />
            <span>إنشاء درس جديد</span>
          </Button>
        </Link>
      </div>

      {/* Teacher's Own Lessons */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-slate-800">دروسي الخاصة</h2>
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Skeleton className="h-32 w-full" />
            <Skeleton className="h-32 w-full" />
          </div>
        ) : lessons.length === 0 ? (
          <EmptyState
            theme="staff"
            icon={<BookOpen className="w-12 h-12 mx-auto text-slate-400" />}
            title="لم تنشئ أي درس بعد"
            description="أنشئ درساً جديداً أو انسخ من القوالب الجاهزة أدناه."
            action={
              <Link to="/teacher/lessons/new">
                <Button theme="staff" variant="primary">إنشاء أول درس</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {lessons.map((lesson) => (
              <Card key={lesson.id} theme="staff" className="flex flex-col justify-between p-5 space-y-4">
                <div>
                  <h3 className="font-bold text-lg text-slate-800">{lesson.title}</h3>
                  {lesson.description && (
                    <p className="text-sm text-slate-500 mt-1 line-clamp-2">{lesson.description}</p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-xs text-slate-400">
                    {new Date(lesson.created_at).toLocaleDateString('ar-EG')}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      theme="staff"
                      variant="primary"
                      className="text-xs px-3 py-1.5"
                      onClick={() => {
                        setSelectedLesson(lesson);
                        setIsAssignOpen(true);
                      }}
                    >
                      إسناد لفصل
                    </Button>
                    <Link to={`/teacher/lessons/${lesson.id}`}>
                      <Button theme="staff" variant="outline" className="text-xs px-3 py-1.5">
                        تعديل
                      </Button>
                    </Link>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Admin Templates */}
      <div className="space-y-4 pt-6 border-t border-slate-200">
        <div>
          <h2 className="text-xl font-bold text-slate-800">قوالب جاهزة من المنصة</h2>
          <p className="text-xs text-slate-500 mt-0.5">دروس نموذجية يمكنك نسخها وتخصيصها لطلابك بضغطة زر واحدة</p>
        </div>

        {templates.length === 0 ? (
          <p className="text-sm text-slate-400">لا توجد قوالب منشورة حالياً.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {templates.map((tpl) => (
              <Card key={tpl.id} theme="staff" className="p-4 flex flex-col justify-between bg-indigo-50/30 border-indigo-100">
                <div>
                  <Badge theme="staff" variant="default" className="bg-indigo-100 text-indigo-700 border-indigo-200 mb-2">
                    قالب جاهز
                  </Badge>
                  <h3 className="font-bold text-slate-800">{tpl.title}</h3>
                  <p className="text-xs text-slate-500 mt-1">{tpl.description}</p>
                </div>

                <div className="mt-4 pt-3 border-t border-indigo-100">
                  <Button
                    theme="staff"
                    variant="outline"
                    className="w-full text-xs justify-center bg-white"
                    onClick={() => handleCopyTemplate(tpl)}
                  >
                    <Copy className="w-3.5 h-3.5 me-1.5" />
                    <span>نسخ إلى دروسي</span>
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Assignment Modal */}
      {selectedLesson && (
        <Dialog open={isAssignOpen} onOpenChange={setIsAssignOpen}>
          <DialogContent theme="staff">
            <DialogHeader>
              <DialogTitle>إسناد الدرس: {selectedLesson.title}</DialogTitle>
              <DialogDescription>
                اختر الفصل الدراسي ونمط التدريب لإسناد هذا الدرس كواجب للطلاب.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleAssignLesson} className="space-y-4 mt-2">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">الفصل المستهدف</label>
                {classes.length === 0 ? (
                  <p className="text-sm text-rose-600">يجب عليك إنشاء فصل دراسي أولاً.</p>
                ) : (
                  <select
                    className="w-full p-2.5 rounded-staff border border-staff-border font-staff text-sm bg-white"
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">نمط الإملاء</label>
                <select
                  className="w-full p-2.5 rounded-staff border border-staff-border font-staff text-sm bg-white"
                  value={assignMode}
                  onChange={(e) => setAssignMode(e.target.value as 'guided' | 'exam')}
                >
                  <option value="guided">تعليمي موجه (Guided - تصحيح فوري بعد كل حرف)</option>
                  <option value="exam">اختبار وتقييم (عدد المحاولات من إعدادات الدرس)</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">أسلوب الإدخال للطفل</label>
                <select
                  className="w-full p-2.5 rounded-staff border border-staff-border font-staff text-sm bg-white"
                  value={inputStyle}
                  onChange={(e) => setInputStyle(e.target.value as 'tiles' | 'keyboard')}
                >
                  <option value="tiles">مربعات الحروف + أحرف تشتيت (مناسب للمراحل المبكرة)</option>
                  <option value="keyboard">لوحة مفاتيح تفاعلية كاملة على الشاشة</option>
                </select>
              </div>

              <p className="text-xs text-slate-500">الحروف والمساعدات والنطق تتبع إعدادات الدرس. تقدري تعدليها من صفحة تعديل الدرس.</p>
              <div className="flex justify-end gap-2 pt-4">
                <Button
                  theme="staff"
                  variant="outline"
                  type="button"
                  onClick={() => setIsAssignOpen(false)}
                  disabled={isAssigning}
                >
                  إلغاء
                </Button>
                <Button
                  theme="staff"
                  variant="primary"
                  type="submit"
                  disabled={isAssigning || classes.length === 0}
                >
                  {isAssigning ? 'جاري الإسناد...' : 'تأكيد الإسناد'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
