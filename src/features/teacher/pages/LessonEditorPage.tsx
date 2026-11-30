import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { Card, Button, Input, Skeleton, toast } from '@/components/ui';
import { Plus, Trash2, Eye, Volume2, Sparkles } from 'lucide-react';
import { WordItem } from '../types';

function detectArabic(text: string): boolean {
  // Arabic Unicode range
  return /[\u0600-\u06FF]/.test(text);
}

export const LessonEditorPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [words, setWords] = useState<WordItem[]>([
    { text: 'كتاب', lang: 'ar', hint: 'نقرأ فيه', emoji: '📖', pos: 0 },
    { text: 'شمس', lang: 'ar', hint: 'تنير النهار', emoji: '☀️', pos: 1 },
  ]);
  const [isLoading, setIsLoading] = useState(!isNew);
  const [isSaving, setIsSaving] = useState(false);
  const [bulkInput, setBulkInput] = useState('');
  const [showBulk, setShowBulk] = useState(false);
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    async function loadLesson() {
      if (isNew || !supabase) return;
      setIsLoading(true);
      try {
        const [lessonRes, wordsRes] = await Promise.all([
          supabase.from('lessons').select('*').eq('id', id).single(),
          supabase.from('words').select('*').eq('lesson_id', id).order('pos', { ascending: true }),
        ]);

        if (lessonRes.error) throw lessonRes.error;
        setTitle(lessonRes.data.title);
        setDescription(lessonRes.data.description || '');

        if (wordsRes.data && wordsRes.data.length > 0) {
          setWords(wordsRes.data as WordItem[]);
        }
      } catch (err: unknown) {
        toast.error('فشل تحميل الدرس: ' + (err instanceof Error ? err.message : String(err)));
      } finally {
        setIsLoading(false);
      }
    }

    loadLesson();
  }, [id, isNew]);

  const handleWordChange = (index: number, field: keyof WordItem, value: string) => {
    setWords((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      if (field === 'text') {
        updated[index].lang = detectArabic(value) ? 'ar' : 'en';
      }
      return updated;
    });
  };

  const handleAddWord = () => {
    setWords((prev) => [
      ...prev,
      { text: '', lang: 'ar', hint: '', emoji: '⭐', pos: prev.length },
    ]);
  };

  const handleRemoveWord = (index: number) => {
    setWords((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleBulkParse = () => {
    if (!bulkInput.trim()) return;
    const lines = bulkInput.split('\n');
    const parsed: WordItem[] = [];

    lines.forEach((line, idx) => {
      const parts = line.split('|').map((p) => p.trim());
      if (parts[0]) {
        const text = parts[0];
        const hint = parts[1] || '';
        const emoji = parts[2] || '⭐';
        parsed.push({
          text,
          lang: detectArabic(text) ? 'ar' : 'en',
          hint,
          emoji,
          pos: words.length + idx,
        });
      }
    });

    if (parsed.length > 0) {
      setWords((prev) => [...prev, ...parsed]);
      setBulkInput('');
      setShowBulk(false);
      toast.success(`تمت إضافة ${parsed.length} كلمة بنجاح!`);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !supabase) return;
    if (words.length === 0) {
      toast.error('يرجى إضافة كلمة واحدة على الأقل');
      return;
    }

    setIsSaving(true);
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('يرجى تسجيل الدخول');

      let lessonId = id;

      if (isNew) {
        const { data: createdLesson, error: createError } = await supabase
          .from('lessons')
          .insert({
            title: title.trim(),
            description: description.trim(),
            owner_id: user.id,
            is_template: false,
          })
          .select()
          .single();

        if (createError) throw createError;
        lessonId = createdLesson.id;
      } else {
        const { error: updateError } = await supabase
          .from('lessons')
          .update({
            title: title.trim(),
            description: description.trim(),
          })
          .eq('id', lessonId);

        if (updateError) throw updateError;
      }

      // Re-insert or sync words
      await supabase.from('words').delete().eq('lesson_id', lessonId);

      const wordsPayload = words.map((w, index) => ({
        lesson_id: lessonId,
        text: w.text.trim(),
        lang: w.lang,
        hint: w.hint.trim(),
        emoji: w.emoji.trim() || '⭐',
        pos: index,
      }));

      const { error: wordsError } = await supabase.from('words').insert(wordsPayload);
      if (wordsError) throw wordsError;

      toast.success('تم حفظ الدرس بنجاح!');
      navigate('/teacher/lessons');
    } catch (err: unknown) {
      toast.error('فشل حفظ الدرس: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-4xl mx-auto">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto font-staff">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Link to="/teacher/lessons" className="hover:text-indigo-600">
            الدروس
          </Link>
          <span>/</span>
          <span className="text-slate-800 font-bold">{isNew ? 'درس جديد' : 'تعديل الدرس'}</span>
        </div>

        <Button
          theme="staff"
          variant="outline"
          onClick={() => setShowPreview(!showPreview)}
          className="text-xs"
        >
          <Eye className="w-4 h-4 me-1.5" />
          <span>{showPreview ? 'إخفاء المعاينة' : 'معاينة تجربة الطفل'}</span>
        </Button>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* Lesson Metadata */}
        <Card theme="staff" className="p-6 space-y-4">
          <h2 className="text-xl font-bold text-slate-800">بيانات الدرس</h2>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">عنوان الدرس</label>
            <Input
              theme="staff"
              placeholder="مثال: كلمات بحرف الميم - الحركات القصيرة"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">وصف أو تعليمات (اختياري)</label>
            <textarea
              rows={2}
              className="w-full p-2.5 rounded-staff border border-staff-border font-staff text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              placeholder="ملاحظات للمعلم أو توجيه للطلاب..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </Card>

        {/* Words Table */}
        <Card theme="staff" className="p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-4">
            <div>
              <h2 className="text-xl font-bold text-slate-800">قائمة الكلمات ({words.length})</h2>
              <p className="text-xs text-slate-500 mt-0.5">يتم التعرف التلقائي على اللغة (عربي / إنجليزي)</p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                theme="staff"
                variant="outline"
                type="button"
                className="text-xs"
                onClick={() => setShowBulk(!showBulk)}
              >
                <Sparkles className="w-3.5 h-3.5 me-1" />
                <span>إضافة سريعة باللصق</span>
              </Button>
              <Button
                theme="staff"
                variant="secondary"
                type="button"
                className="text-xs"
                onClick={handleAddWord}
              >
                <Plus className="w-3.5 h-3.5 me-1" />
                <span>إضافة كلمة</span>
              </Button>
            </div>
          </div>

          {/* Quick paste box */}
          {showBulk && (
            <div className="bg-indigo-50/50 border border-indigo-100 rounded-xl p-4 space-y-3">
              <p className="text-xs font-semibold text-indigo-900">
                الصق الكلمات بصيغة: <code className="bg-white px-1.5 py-0.5 rounded text-indigo-700">الكلمة | التلميح | الإيموجي</code>
              </p>
              <textarea
                rows={4}
                className="w-full p-2.5 rounded-lg border border-indigo-200 font-mono text-xs bg-white"
                placeholder="تفاح | فاكهة حمراء لذيذة | 🍎&#10;قلم | نكتب به في الدفتر | ✏️"
                value={bulkInput}
                onChange={(e) => setBulkInput(e.target.value)}
              />
              <div className="flex justify-end gap-2">
                <Button theme="staff" variant="outline" type="button" onClick={() => setShowBulk(false)} className="text-xs">
                  إلغاء
                </Button>
                <Button theme="staff" variant="primary" type="button" onClick={handleBulkParse} className="text-xs">
                  إدراج في الجدول
                </Button>
              </div>
            </div>
          )}

          {/* Words list */}
          <div className="space-y-3">
            {words.map((word, index) => (
              <div
                key={index}
                className="flex flex-col sm:flex-row items-center gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200"
              >
                <div className="w-8 text-center text-xs font-mono text-slate-400 font-bold">
                  {index + 1}
                </div>

                <div className="w-16">
                  <Input
                    theme="staff"
                    placeholder="رمز"
                    value={word.emoji}
                    onChange={(e) => handleWordChange(index, 'emoji', e.target.value)}
                    className="text-center text-lg p-1.5"
                    title="رمز تعبيري"
                  />
                </div>

                <div className="flex-1 w-full">
                  <Input
                    theme="staff"
                    placeholder="الكلمة"
                    value={word.text}
                    onChange={(e) => handleWordChange(index, 'text', e.target.value)}
                    required
                    className="font-bold"
                  />
                </div>

                <div className="flex-[1.5] w-full">
                  <Input
                    theme="staff"
                    placeholder="التلميح أو المعنى (يظهر للطفل عند الحاجة)"
                    value={word.hint}
                    onChange={(e) => handleWordChange(index, 'hint', e.target.value)}
                  />
                </div>

                <div className="w-16 text-center text-xs px-2 py-1 bg-white border rounded font-mono text-slate-500">
                  {word.lang === 'ar' ? 'عربي' : 'EN'}
                </div>

                <Button
                  theme="staff"
                  variant="ghost"
                  type="button"
                  onClick={() => handleRemoveWord(index)}
                  className="text-rose-600 hover:bg-rose-50 p-2"
                  title="حذف الكلمة"
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            ))}
          </div>
        </Card>

        {/* Live Student View Preview */}
        {showPreview && words.length > 0 && (
          <Card theme="staff" className="p-6 bg-amber-50/50 border-amber-200">
            <h3 className="font-bold text-amber-900 mb-4 flex items-center gap-2">
              <span>👀</span>
              <span>معاينة حية لشاشة الطالب (نمط الطفل):</span>
            </h3>

            <div className="bg-kid-bg rounded-kid p-6 border-4 border-amber-200 text-center font-kid max-w-sm mx-auto shadow-kid">
              <div className="text-6xl mb-2">{words[0].emoji || '⭐'}</div>
              <p className="text-sm font-staff text-slate-500 mb-4">{words[0].hint || 'استمع واكتب الكلمة'}</p>
              <div className="flex justify-center gap-2 mb-6">
                {words[0].text.split('').map((_, i) => (
                  <div key={i} className="w-10 h-12 bg-white rounded-xl border-2 border-slate-300 flex items-center justify-center text-xl font-bold">
                    _
                  </div>
                ))}
              </div>
              <Button theme="kid" variant="primary" type="button" className="w-full text-base min-h-[48px] py-2">
                <Volume2 className="w-5 h-5 me-2" />
                <span>استمع للكلمة</span>
              </Button>
            </div>
          </Card>
        )}

        {/* Submit Bar */}
        <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
          <Link to="/teacher/lessons">
            <Button theme="staff" variant="outline" type="button" disabled={isSaving}>
              إلغاء
            </Button>
          </Link>
          <Button theme="staff" variant="primary" type="submit" disabled={isSaving}>
            {isSaving ? 'جاري الحفظ...' : 'حفظ الدرس والكلمات'}
          </Button>
        </div>
      </form>
    </div>
  );
};
