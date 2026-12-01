import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Card, Button, Input, Skeleton, toast } from '@/components/ui';
import { Eye, ImagePlus, Mic, Plus, Sparkles, Trash2, Volume2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { normalizePracticeSettings, type PracticeSettings } from '@/features/practice/settings';
import { mediaUrl, uploadWordMedia, validateMediaReference } from '@/features/practice/media';
import { playWord, stopAudio } from '@/features/play/audio';
import type { WordItem } from '../types';

function detectArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function previewUrl(value?: string | null): string | undefined {
  if (!value || !validateMediaReference(value)) return undefined;
  return mediaUrl(value);
}

function SettingToggle({ label, description, checked, onChange }: {
  label: string; description?: string; checked: boolean; onChange: (checked: boolean) => void;
}) {
  return <label className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 cursor-pointer">
    <input type="checkbox" className="mt-1 h-4 w-4 accent-indigo-600" checked={checked}
      onChange={event => onChange(event.target.checked)} />
    <span><span className="block text-sm font-semibold text-slate-800">{label}</span>
      {description && <span className="mt-0.5 block text-xs text-slate-500">{description}</span>}</span>
  </label>;
}

export const LessonEditorPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [settings, setSettings] = useState<PracticeSettings>(() => normalizePracticeSettings());
  const [words, setWords] = useState<WordItem[]>([
    { text: 'كتاب', lang: 'ar', hint: 'نقرأ فيه', emoji: '', pos: 0 },
    { text: 'شمس', lang: 'ar', hint: 'تنير النهار', emoji: '', pos: 1 },
  ]);
  const [isLoading, setIsLoading] = useState(!isNew);
  const [isSaving, setIsSaving] = useState(false);
  const [bulkInput, setBulkInput] = useState('');
  const [showBulk, setShowBulk] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [mediaBusy, setMediaBusy] = useState<Record<string, boolean>>({});
  const [recordingWord, setRecordingWord] = useState<string | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [requestingMicrophone, setRequestingMicrophone] = useState(false);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const imageInputs = useRef<Record<string, HTMLInputElement | null>>({});
  const audioInputs = useRef<Record<string, HTMLInputElement | null>>({});
  const mounted = useRef(true);

  useEffect(() => {
    let cancelled = false;
    async function loadLesson() {
      if (isNew || !supabase || !id) return;
      setIsLoading(true);
      try {
        const [lessonRes, wordsRes] = await Promise.all([
          supabase.from('lessons').select('*').eq('id', id).single(),
          supabase.from('words').select('*').eq('lesson_id', id).eq('archived', false).order('pos', { ascending: true }),
        ]);
        if (lessonRes.error) throw lessonRes.error;
        if (wordsRes.error) throw wordsRes.error;
        if (cancelled) return;
        setTitle(lessonRes.data.title);
        setDescription(lessonRes.data.description || '');
        setSettings(normalizePracticeSettings(lessonRes.data.practice_settings));
        if (wordsRes.data) setWords(wordsRes.data as WordItem[]);
      } catch (error: unknown) {
        if (!cancelled) toast.error('فشل تحميل الدرس: ' + (error instanceof Error ? error.message : String(error)));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void loadLesson();
    return () => { cancelled = true; };
  }, [id, isNew]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (recorderRef.current) {
        recorderRef.current.ondataavailable = null;
        recorderRef.current.onstop = null;
        if (recorderRef.current.state === 'recording') recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach(track => track.stop());
      stopAudio();
    };
  }, []);

  useEffect(() => {
    if (!recordingWord) return;
    const tick = window.setInterval(() => setRecordingSeconds(value => value + 1), 1000);
    const limit = window.setTimeout(() => {
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    }, 60000);
    return () => { window.clearInterval(tick); window.clearTimeout(limit); };
  }, [recordingWord]);

  const updateSettings = <K extends keyof PracticeSettings>(key: K, value: PracticeSettings[K]) => {
    setSettings(current => ({ ...current, [key]: value }));
  };

  const handleWordChange = (index: number, field: keyof WordItem, value: string) => {
    setWords(previous => previous.map((word, wordIndex) => {
      if (wordIndex !== index) return word;
      const updated = { ...word, [field]: value };
      if (field === 'text') updated.lang = detectArabic(value) ? 'ar' : 'en';
      return updated;
    }));
  };

  const handleAddWord = () => setWords(previous => [...previous,
    { text: '', lang: 'ar', hint: '', emoji: '', image_path: null, audio_path: null, pos: previous.length },
  ]);

  const handleRemoveWord = (index: number) => setWords(previous => previous.filter((_, wordIndex) => wordIndex !== index));

  const uploadMedia = async (wordKey: string, index: number, field: 'image_path' | 'audio_path', file?: File) => {
    if (!file) return;
    setMediaBusy(current => ({ ...current, [wordKey]: true }));
    try {
      const path = await uploadWordMedia(file);
      if (!mounted.current) return;
      setWords(current => current.map((word, wordIndex) => wordIndex === index ? { ...word, [field]: path } : word));
      toast.success(field === 'image_path' ? 'تم رفع الصورة' : 'تم حفظ التسجيل الصوتي');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'تعذر رفع الملف');
    } finally {
      if (mounted.current) setMediaBusy(current => ({ ...current, [wordKey]: false }));
    }
  };

  const startRecording = async (wordKey: string, index: number) => {
    if (recordingWord || requestingMicrophone) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast.error('تسجيل الصوت غير متاح في المتصفح ده. استخدمي رفع ملف صوتي بدلًا منه.');
      return;
    }
    setRequestingMicrophone(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) { stream.getTracks().forEach(track => track.stop()); return; }
      streamRef.current = stream;
      chunksRef.current = [];
      const mimeType = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm']
        .find(candidate => MediaRecorder.isTypeSupported(candidate));
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorderRef.current = recorder;
      recorder.ondataavailable = event => { if (event.data.size) chunksRef.current.push(event.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop());
        streamRef.current = null;
        recorderRef.current = null;
        setRecordingWord(null);
        const baseType = (recorder.mimeType || 'audio/webm').split(';')[0];
        const blob = new Blob(chunksRef.current, { type: baseType });
        chunksRef.current = [];
        if (!blob.size) return;
        const extension = blob.type.includes('ogg') ? 'ogg' : blob.type.includes('mp4') ? 'm4a' : 'webm';
        void uploadMedia(wordKey, index, 'audio_path', new File([blob], `teacher-voice.${extension}`, { type: blob.type }));
      };
      recorder.start();
      setRecordingSeconds(0);
      setRecordingWord(wordKey);
    } catch {
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
      toast.error('لم نتمكن من فتح الميكروفون. تحققي من إذن المتصفح.');
    } finally {
      if (mounted.current) setRequestingMicrophone(false);
    }
  };

  const stopRecording = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  };

  const testPronunciation = (word: WordItem) => {
    void playWord(word.text, word.lang, previewUrl(word.audio_path)).catch((error: unknown) => {
      toast.error(error instanceof Error ? error.message : 'تعذر تشغيل الصوت. جرّبي تسجيل صوتك للكلمة.');
    });
  };

  const handleBulkParse = () => {
    if (!bulkInput.trim()) return;
    const parsed = bulkInput.split('\n').flatMap(line => {
      const parts = line.split('|').map(part => part.trim());
      if (!parts[0]) return [];
      const text = parts[0];
      return [{ text, lang: detectArabic(text) ? 'ar' as const : 'en' as const,
        hint: parts[1] || '', emoji: parts[2] || '', pos: 0 }];
    });
    if (parsed.length) {
      setWords(previous => [...previous, ...parsed.map((word, offset) => ({ ...word, pos: previous.length + offset }))]);
      setBulkInput('');
      setShowBulk(false);
      toast.success(`تمت إضافة ${parsed.length} كلمة بنجاح!`);
    }
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !supabase) return;
    const usableWords = words.filter(word => word.text.trim());
    if (!usableWords.length) {
      toast.error('أضيفي كلمة واحدة على الأقل');
      return;
    }
    if (words.some(word => !word.text.trim())) {
      toast.error('كمّلي الكلمات الفارغة أو احذفيها قبل الحفظ');
      return;
    }
    if (usableWords.some(word => (word.image_path && !validateMediaReference(word.image_path))
      || (word.audio_path && !validateMediaReference(word.audio_path)))) {
      toast.error('رابط الصورة أو الصوت غير صالح. استخدمي رابط HTTPS أو ارفعي الملف من الجهاز.');
      return;
    }
    setIsSaving(true);
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError) throw userError;
      if (!user) throw new Error('يرجى تسجيل الدخول');
      const { error } = await supabase.rpc('save_lesson', {
        p_lesson_id: isNew ? null : id,
        p_title: title.trim(),
        p_description: description.trim(),
        p_settings: settings,
        p_words: usableWords.map((word, index) => ({
          ...(word.id ? { id: word.id } : {}),
          text: word.text.trim(), lang: word.lang, hint: word.hint.trim(),
          emoji: word.emoji.trim(), image_path: word.image_path || null,
          audio_path: word.audio_path || null, pos: index,
        })),
      });
      if (error) throw error;
      toast.success('تم حفظ الدرس والكلمات');
      navigate('/teacher/lessons');
    } catch (error: unknown) {
      toast.error('فشل حفظ الدرس: ' + (error instanceof Error ? error.message : 'حاولي مرة أخرى'));
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) return <div className="mx-auto max-w-4xl space-y-4"><Skeleton className="h-10 w-48" /><Skeleton className="h-64 w-full" /></div>;

  return <div className="mx-auto max-w-4xl space-y-6 font-staff">
    <div className="flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 text-sm text-slate-500">
        <Link to="/teacher/lessons" className="hover:text-indigo-600">الدروس</Link><span>/</span>
        <span className="font-bold text-slate-800">{isNew ? 'درس جديد' : 'تعديل الدرس'}</span>
      </div>
      <Button theme="staff" variant="outline" type="button" onClick={() => setShowPreview(value => !value)} className="text-xs">
        <Eye className="me-1.5 h-4 w-4" /><span>{showPreview ? 'إخفاء المعاينة' : 'معاينة تجربة الطالب'}</span>
      </Button>
    </div>

    <form onSubmit={handleSave} className="space-y-6">
      <Card theme="staff" className="space-y-4 p-6">
        <div><h2 className="text-xl font-bold text-slate-800">بيانات الدرس</h2>
          <p className="mt-1 text-sm text-slate-500">الوصف اختياري، والعنوان هو المطلوب فقط.</p></div>
        <div><label htmlFor="lesson-title" className="mb-1 block text-sm font-medium text-slate-700">عنوان الدرس</label>
          <Input id="lesson-title" theme="staff" placeholder="مثال: كلمات بحرف الميم" value={title}
            onChange={event => setTitle(event.target.value)} required maxLength={100} /></div>
        <div><label htmlFor="lesson-description" className="mb-1 block text-sm font-medium text-slate-700">وصف أو تعليمات (اختياري)</label>
          <textarea id="lesson-description" rows={2} maxLength={500}
            className="w-full rounded-staff border border-staff-border p-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            placeholder="ملاحظات أو توجيه للطلاب" value={description} onChange={event => setDescription(event.target.value)} /></div>
      </Card>

      <Card theme="staff" className="space-y-5 p-6">
        <div><h2 className="text-xl font-bold text-slate-800">طريقة التدريب والمساعدة</h2>
          <p className="mt-1 text-sm text-slate-500">اختاري الحروف والصوت والتلميحات المناسبة لفصلك.</p></div>
        <fieldset className="space-y-2"><legend className="mb-2 text-sm font-semibold text-slate-800">حروف لوحة الطالب</legend>
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="letter-mode" checked={settings.letter_mode === 'all'} onChange={() => updateSettings('letter_mode', 'all')} />كل الحروف</label>
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="letter-mode" checked={settings.letter_mode === 'word'} onChange={() => updateSettings('letter_mode', 'word')} />حروف الكلمة فقط، بترتيب متغير</label>
          <label className="flex items-center gap-2 text-sm"><input type="radio" name="letter-mode" checked={settings.letter_mode === 'custom'} onChange={() => updateSettings('letter_mode', 'custom')} />حروف أختارها بالإضافة لحروف الإجابة</label>
          {settings.letter_mode === 'custom' && <div className="max-w-lg">
            <label htmlFor="custom-letters" className="mb-1 block text-xs text-slate-600">اكتبي الحروف الإضافية</label>
            <Input id="custom-letters" theme="staff" value={settings.custom_letters} maxLength={80}
              onChange={event => updateSettings('custom_letters', event.target.value)} placeholder="مثال: ابجدهوز" />
            <p className="mt-1 text-xs text-slate-500">حروف الإجابة بتظهر تلقائيًا، عشان تفضل الكلمة قابلة للحل.</p>
          </div>}
        </fieldset>
        <div className="grid gap-2 sm:grid-cols-2">
          <SettingToggle label="تشغيل نطق الكلمات" description="يقدر الطالب يسمع الكلمة المسجلة أو نطق الجهاز." checked={settings.allow_audio} onChange={value => updateSettings('allow_audio', value)} />
          <SettingToggle label="إعادة النطق ببطء" checked={settings.allow_slow_audio} onChange={value => updateSettings('allow_slow_audio', value)} />
          <SettingToggle label="نطق الكلمة تلقائيًا" description="يبدأ الصوت عند ظهور كل كلمة." checked={settings.auto_play_audio} onChange={value => updateSettings('auto_play_audio', value)} />
          <SettingToggle label="السماح بالتلميح" checked={settings.allow_hints} onChange={value => updateSettings('allow_hints', value)} />
          <SettingToggle label="إظهار معنى التلميح" checked={settings.show_word_hint} onChange={value => updateSettings('show_word_hint', value)} />
          <SettingToggle label="السماح بإجابة الميكروفون" checked={settings.allow_microphone} onChange={value => updateSettings('allow_microphone', value)} />
        </div>
        {settings.allow_hints && <div className="max-w-xs"><label htmlFor="hint-limit" className="mb-1 block text-sm font-medium text-slate-700">عدد التلميحات لكل كلمة</label>
          <Input id="hint-limit" theme="staff" type="number" min={0} max={10} value={settings.hint_limit}
            onChange={event => updateSettings('hint_limit', Math.max(0, Math.min(10, Number(event.target.value) || 0)))} />
          <p className="mt-1 text-xs text-slate-500">اكتبي صفر للسماح بتلميحات غير محدودة.</p></div>}
        <div className="max-w-xs"><label htmlFor="exam-attempts" className="mb-1 block text-sm font-medium text-slate-700">عدد محاولات وضع الاختبار</label>
          <Input id="exam-attempts" theme="staff" type="number" min={1} max={5} value={settings.exam_attempts}
            onChange={event => updateSettings('exam_attempts', Math.max(1, Math.min(5, Number(event.target.value) || 1)))} /></div>
      </Card>

      <Card theme="staff" className="space-y-4 p-6">
        <div className="flex flex-col justify-between gap-2 border-b pb-4 sm:flex-row sm:items-center">
          <div><h2 className="text-xl font-bold text-slate-800">قائمة الكلمات ({words.length})</h2>
            <p className="mt-0.5 text-xs text-slate-500">يتم التعرف تلقائيًا على العربية أو الإنجليزية. الصورة والتلميح اختياريان.</p></div>
          <div className="flex flex-wrap items-center gap-2">
            <Button theme="staff" variant="outline" type="button" className="text-xs" onClick={() => setShowBulk(value => !value)}><Sparkles className="me-1 h-3.5 w-3.5" />إضافة سريعة</Button>
            <Button theme="staff" variant="secondary" type="button" className="text-xs" onClick={handleAddWord}><Plus className="me-1 h-3.5 w-3.5" />إضافة كلمة</Button>
          </div>
        </div>
        {showBulk && <div className="space-y-3 rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
          <p className="text-xs font-semibold text-indigo-900">كل سطر: <code className="rounded bg-white px-1.5 py-0.5 text-indigo-700">الكلمة | التلميح (اختياري) | الرمز (اختياري)</code></p>
          <textarea aria-label="إضافة كلمات سريعة" rows={4} className="w-full rounded-lg border border-indigo-200 bg-white p-2.5 font-mono text-xs"
            placeholder={'تفاح\nقلم | نكتب به | ✏️'} value={bulkInput} onChange={event => setBulkInput(event.target.value)} />
          <div className="flex justify-end gap-2"><Button theme="staff" variant="outline" type="button" onClick={() => setShowBulk(false)}>إلغاء</Button>
            <Button theme="staff" variant="primary" type="button" onClick={handleBulkParse}>إدراج الكلمات</Button></div>
        </div>}
        <div className="space-y-4">{words.map((word, index) => {
          const key = word.id ?? `new-${index}`;
          const image = previewUrl(word.image_path);
          const audio = previewUrl(word.audio_path);
          return <div key={key} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-start gap-2"><span className="pt-2 text-xs font-bold text-slate-400">{index + 1}</span>
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[minmax(0,1fr)_8rem]">
                <Input theme="staff" aria-label={`الكلمة ${index + 1}`} placeholder="الكلمة" value={word.text} maxLength={80}
                  onChange={event => handleWordChange(index, 'text', event.target.value)} required className="font-bold" />
                <div className="flex gap-2"><Input theme="staff" aria-label={`رمز الكلمة ${index + 1}`} placeholder="رمز (اختياري)" value={word.emoji || ''} maxLength={16}
                  onChange={event => handleWordChange(index, 'emoji', event.target.value)} className="text-center" />
                  <span className="self-center text-xs text-slate-500">{word.lang === 'ar' ? 'عربي' : 'EN'}</span></div>
              </div>
              <Button theme="staff" variant="ghost" type="button" disabled={!!recordingWord || requestingMicrophone || Object.values(mediaBusy).some(Boolean)} onClick={() => handleRemoveWord(index)} className="p-2 text-rose-600" title="حذف الكلمة" aria-label={`حذف الكلمة ${index + 1}`}><Trash2 className="h-4 w-4" /></Button>
            </div>
            <Input theme="staff" aria-label={`التلميح ${index + 1}`} placeholder="تلميح اختياري" value={word.hint || ''} maxLength={120}
              onChange={event => handleWordChange(index, 'hint', event.target.value)} />
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
                <div className="flex items-center gap-2 text-sm font-semibold"><ImagePlus className="h-4 w-4 text-indigo-600" />صورة اختيارية</div>
                {image && <img src={image} alt={`معاينة صورة ${word.text || 'الكلمة'}`} className="max-h-36 max-w-full rounded-lg object-contain" />}
                <Input theme="staff" aria-label={`رابط الصورة ${index + 1}`} placeholder="رابط HTTPS للصورة أو ارفعي ملفًا" value={word.image_path || ''}
                  onChange={event => handleWordChange(index, 'image_path', event.target.value)} />
                <div className="flex flex-wrap gap-2"><Button theme="staff" variant="outline" type="button" disabled={mediaBusy[key]} onClick={() => imageInputs.current[key]?.click()} className="text-xs">{mediaBusy[key] ? 'جاري الرفع…' : 'اختيار صورة'}</Button>
                  {word.image_path && <Button theme="staff" variant="ghost" type="button" onClick={() => handleWordChange(index, 'image_path', '')} className="text-xs">إزالة الصورة</Button>}</div>
                <input ref={node => { imageInputs.current[key] = node; }} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" aria-label={`رفع صورة ${index + 1}`}
                  onChange={event => { void uploadMedia(key, index, 'image_path', event.target.files?.[0]); event.currentTarget.value = ''; }} />
              </div>
              <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
                <div className="flex items-center gap-2 text-sm font-semibold"><Volume2 className="h-4 w-4 text-indigo-600" />نطق اختياري بصوت المعلّمة</div>
                {audio && <audio controls preload="none" src={audio} className="w-full" aria-label={`معاينة صوت ${word.text || 'الكلمة'}`} />}
                <Input theme="staff" aria-label={`رابط الصوت ${index + 1}`} placeholder="رابط HTTPS للصوت أو ارفعي ملفًا" value={word.audio_path || ''}
                  onChange={event => handleWordChange(index, 'audio_path', event.target.value)} />
                <div className="flex flex-wrap gap-2">
                  {recordingWord === key ? <Button theme="staff" variant="danger" type="button" onClick={stopRecording} className="text-xs"><Mic className="me-1 h-4 w-4" />إيقاف وحفظ التسجيل</Button>
                    : <Button theme="staff" variant="outline" type="button" disabled={!!recordingWord || requestingMicrophone || mediaBusy[key]} onClick={() => void startRecording(key, index)} className="text-xs"><Mic className="me-1 h-4 w-4" />تسجيل صوتي</Button>}
                  <Button theme="staff" variant="outline" type="button" disabled={mediaBusy[key] || recordingWord === key} onClick={() => audioInputs.current[key]?.click()} className="text-xs">{mediaBusy[key] ? 'جاري الرفع…' : 'رفع ملف صوت'}</Button>
                  <Button theme="staff" variant="outline" type="button" disabled={!word.text.trim() || !!recordingWord} onClick={() => testPronunciation(word)} className="text-xs"><Volume2 className="me-1 h-4 w-4" />تجربة النطق</Button>
                  {word.audio_path && <Button theme="staff" variant="ghost" type="button" onClick={() => handleWordChange(index, 'audio_path', '')} className="text-xs">إزالة الصوت</Button>}
                </div>
                {recordingWord === key && <p role="status" className="text-xs text-rose-600">جاري التسجيل: {recordingSeconds} ثانية — يتوقف تلقائيًا بعد دقيقة.</p>}
                <input ref={node => { audioInputs.current[key] = node; }} type="file" accept="audio/webm,audio/ogg,audio/mpeg,audio/wav,audio/mp4" className="hidden" aria-label={`رفع صوت ${index + 1}`}
                  onChange={event => { void uploadMedia(key, index, 'audio_path', event.target.files?.[0]); event.currentTarget.value = ''; }} />
              </div>
            </div>
          </div>;
        })}</div>
      </Card>

      {showPreview && words.length > 0 && <Card theme="staff" className="border-amber-200 bg-amber-50/50 p-6">
        <h3 className="mb-4 flex items-center gap-2 font-bold text-amber-900"><span aria-hidden="true">👀</span>معاينة الطالب</h3>
        <div className="mx-auto max-w-sm rounded-kid border-4 border-amber-200 bg-kid-bg p-6 text-center shadow-kid">
          {previewUrl(words[0].image_path) ? <img src={previewUrl(words[0].image_path)} alt="" className="mx-auto mb-2 max-h-40 rounded-xl object-contain" />
            : words[0].emoji ? <div className="mb-2 text-6xl" aria-hidden="true">{words[0].emoji}</div> : null}
          {settings.show_word_hint && words[0].hint && <p className="mb-4 text-sm text-slate-500">{words[0].hint}</p>}
          <div className="mb-6 flex justify-center gap-2">{words[0].text.split('').map((_, position) => <div key={position} className="flex h-12 w-10 items-center justify-center rounded-xl border-2 border-slate-300 bg-white text-xl font-bold">_</div>)}</div>
          {settings.allow_audio && <Button theme="kid" variant="primary" type="button" onClick={() => testPronunciation(words[0])} className="w-full py-2 text-base"><Volume2 className="me-2 h-5 w-5" />استمع للكلمة</Button>}
        </div>
      </Card>}

      <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
        <Link to="/teacher/lessons"><Button theme="staff" variant="outline" type="button" disabled={isSaving}>إلغاء</Button></Link>
        <Button theme="staff" variant="primary" type="submit" disabled={isSaving || requestingMicrophone || Object.values(mediaBusy).some(Boolean) || !!recordingWord}>
          {isSaving ? 'جاري الحفظ...' : 'حفظ الدرس والكلمات'}</Button>
      </div>
    </form>
  </div>;
};
