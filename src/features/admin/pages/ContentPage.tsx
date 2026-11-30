import { useState, type FormEvent } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, Input } from '@/components/ui';
import { adminMutate } from '../api';
import type { AdminTemplate, AdminWord, PageResult, TemplateWord } from '../types';
import { useAdminData } from '../useAdminData';
import { AdminState } from '../components/AdminState';
import { AdminTable, AdminPagination } from '../components/AdminTable';
import { ConfirmAction, type ConfirmationAction } from '../components/ConfirmAction';

export function ContentPage() {
  const [section, setSection] = useState<'content' | 'words'>('content');
  const [draft, setDraft] = useState(''); const [query, setQuery] = useState(''); const [offset, setOffset] = useState(0);
  const [editor, setEditor] = useState<AdminTemplate | 'new' | null>(null);
  const [action, setAction] = useState<ConfirmationAction | null>(null);
  const [notice, setNotice] = useState('');
  const state = useAdminData<PageResult<AdminTemplate | AdminWord>>(section, query, offset);
  const columns: ColumnDef<AdminTemplate | AdminWord>[] = section === 'content' ? [
    { id: 'title', header: 'القالب', cell: ({ row }) => <span className="font-bold">{(row.original as AdminTemplate).title}</span> },
    { id: 'count', header: 'الكلمات', cell: ({ row }) => (row.original as AdminTemplate).word_count ?? (row.original as AdminTemplate).words?.length ?? 0 },
    { id: 'published', header: 'النشر', cell: ({ row }) => (row.original as AdminTemplate).template_published ? 'منشور للمعلّمين' : 'مسوّدة' },
    { id: 'actions', header: 'الإجراءات', cell: ({ row }) => {
      const template = row.original as AdminTemplate;
      return <div className="admin-row-actions">
        <Button theme="staff" variant="outline" onClick={() => setEditor(template)}>تعديل</Button>
        <Button theme="staff" variant="outline" onClick={() => setAction({ title: template.template_published ? 'إلغاء نشر القالب' : 'نشر القالب', description: template.title,
          run: () => adminMutate(template.template_published ? 'unpublish_template' : 'publish_template', template.id) })}>{template.template_published ? 'إلغاء النشر' : 'نشر'}</Button>
        <Button theme="staff" variant="danger" onClick={() => setAction({ title: 'حذف القالب', description: 'حذف القالب وكلماته نهائيًا. ستُسجّل العملية في سجل التدقيق.', confirmation: template.title,
          run: confirmation => adminMutate('delete_template', template.id, {}, confirmation) })}>حذف</Button>
      </div>;
    } },
  ] : [
    { id: 'word', header: 'الكلمة', cell: ({ row }) => (row.original as AdminWord).text },
    { id: 'lang', header: 'اللغة', cell: ({ row }) => (row.original as AdminWord).lang === 'ar' ? 'عربي' : 'English' },
    { id: 'emoji', header: 'الصورة الرمزية', cell: ({ row }) => (row.original as AdminWord).emoji || '—' },
    { id: 'lesson', header: 'الدرس', cell: ({ row }) => (row.original as AdminWord).lesson_title || '—' },
    { id: 'owner', header: 'المالك', cell: ({ row }) => (row.original as AdminWord).owner_name || '—' },
    { id: 'hint', header: 'التلميح', cell: ({ row }) => (row.original as AdminWord).hint || '—' },
  ];
  return <div className="space-y-6">
    <div className="admin-toolbar"><div><h1 className="admin-title">المحتوى والقوالب</h1><p className="admin-description">إدارة القوالب المنشورة ومراجعة الكلمات والصور الرمزية على مستوى المنصة.</p></div>
      <Button theme="staff" onClick={() => setEditor('new')}>قالب جديد</Button>
    </div>
    <div className="flex gap-3" role="group" aria-label="نوع المحتوى">
      <Button theme="staff" variant={section === 'content' ? 'primary' : 'outline'} onClick={() => { setSection('content'); setOffset(0); }}>مكتبة القوالب</Button>
      <Button theme="staff" variant={section === 'words' ? 'primary' : 'outline'} onClick={() => { setSection('words'); setOffset(0); }}>مراجعة الكلمات</Button>
    </div>
    <form className="admin-search" onSubmit={event => { event.preventDefault(); setQuery(draft); setOffset(0); }}><label>البحث في المحتوى<Input theme="staff" maxLength={100} value={draft} onChange={event => setDraft(event.target.value)} /></label><Button theme="staff">بحث</Button></form>
    {notice && <p role="status" className="text-emerald-800">{notice}</p>}
    <AdminState {...state} empty={!state.data?.items.length}>{state.data && <>
      <AdminTable rows={state.data.items} columns={columns} caption={section === 'content' ? 'القوالب' : 'الكلمات'} />
      <AdminPagination total={state.data.total} offset={offset} onChange={setOffset} />
    </>}</AdminState>
    {editor && <TemplateEditor template={editor === 'new' ? null : editor} close={() => setEditor(null)} onSuccess={() => { setNotice('تم حفظ القالب وتسجيل العملية.'); state.reload(); }} />}
    {action && <ConfirmAction action={action} close={() => setAction(null)} onSuccess={() => { setNotice('تم تنفيذ العملية وتسجيلها.'); state.reload(); }} />}
  </div>;
}

function TemplateEditor({ template, close, onSuccess }: { template: AdminTemplate | null; close: () => void; onSuccess: () => void }) {
  const [title, setTitle] = useState(template?.title ?? '');
  const [description, setDescription] = useState(template?.description ?? '');
  const [words, setWords] = useState<TemplateWord[]>(template?.words?.map(word => ({ ...word })) ?? [{ text: '', lang: 'en', hint: '', emoji: '', pos: 0 }]);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const update = (index: number, patch: Partial<TemplateWord>) => setWords(current => current.map((word, i) => i === index ? { ...word, ...patch } : word));
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (busy) return;
    if (!title.trim() || !words.length || words.some(word => !word.text.trim())) { setError('اكتب عنوان القالب وكلمة واحدة على الأقل، وامسح الصفوف الفارغة.'); return; }
    setBusy(true); setError('');
    try {
      await adminMutate('save_template', template?.id ?? null, {
        title: title.trim(), description: description.trim(), template_published: template?.template_published ?? false,
        words: words.map((word, pos) => ({ ...word, text: word.text.trim(), pos })),
      });
      onSuccess(); close();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذّر حفظ القالب'); }
    finally { setBusy(false); }
  };
  return <Dialog open onOpenChange={open => { if (!open && !busy) close(); }}><DialogContent theme="staff" dir="rtl" className="max-w-4xl max-h-[90dvh] overflow-y-auto">
    <DialogTitle>{template ? 'تعديل القالب' : 'إنشاء قالب'}</DialogTitle><DialogDescription>القالب يظهر للمعلّمين بعد النشر. التعديلات تؤثر على القالب الأصلي، ولا تغيّر النسخ التي أخذها المعلّمون.</DialogDescription>
    <form className="admin-form-grid" onSubmit={event => { void submit(event); }}>
      <label>عنوان القالب<Input theme="staff" required maxLength={100} value={title} onChange={event => setTitle(event.target.value)} disabled={busy} /></label>
      <label>الوصف<textarea className="admin-textarea" maxLength={500} value={description} onChange={event => setDescription(event.target.value)} disabled={busy} /></label>
      <div className="admin-table-scroll"><table className="admin-table"><caption className="sr-only">كلمات القالب</caption><thead><tr><th>الكلمة</th><th>اللغة</th><th>التلميح</th><th>الرمز</th><th>حذف</th></tr></thead><tbody>
        {words.map((word, index) => <tr key={index}>
          <td><Input theme="staff" aria-label={`الكلمة ${index + 1}`} maxLength={80} required value={word.text} onChange={event => update(index, { text: event.target.value })} disabled={busy} /></td>
          <td><select className="rounded border p-2 min-h-11" aria-label={`لغة الكلمة ${index + 1}`} value={word.lang} onChange={event => update(index, { lang: event.target.value as 'ar' | 'en' })} disabled={busy}><option value="ar">عربي</option><option value="en">English</option></select></td>
          <td><Input theme="staff" aria-label={`تلميح الكلمة ${index + 1}`} maxLength={120} value={word.hint} onChange={event => update(index, { hint: event.target.value })} disabled={busy} /></td>
          <td><Input theme="staff" aria-label={`رمز الكلمة ${index + 1}`} maxLength={16} value={word.emoji} onChange={event => update(index, { emoji: event.target.value })} disabled={busy} /></td>
          <td><Button theme="staff" type="button" variant="outline" disabled={busy} onClick={() => setWords(current => current.filter((_, i) => i !== index))} aria-label={`حذف الكلمة ${index + 1}`}>حذف</Button></td>
        </tr>)}
      </tbody></table></div>
      <Button theme="staff" type="button" variant="outline" disabled={busy || words.length >= 100} onClick={() => setWords(current => [...current, { text: '', lang: 'en', hint: '', emoji: '', pos: current.length }])}>إضافة كلمة</Button>
      {error && <p role="alert" className="text-rose-800">{error}</p>}
      <Button theme="staff" disabled={busy}>{busy ? 'جاري الحفظ…' : 'حفظ القالب'}</Button>
    </form>
  </DialogContent></Dialog>;
}
