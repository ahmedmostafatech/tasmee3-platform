import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { Button, Card, Dialog, DialogContent, DialogDescription, DialogTitle, Input } from '@/components/ui';
import { useAuth } from '@/features/auth';
import { adminEdge, adminMutate } from '../api';
import { useAdminData } from '../useAdminData';
import type { AdminClass, AdminStudent, AdminTeacher, PageResult } from '../types';
import { AdminTable, AdminPagination } from '../components/AdminTable';
import { AdminState } from '../components/AdminState';
import { formatAdminDate } from '../format';
import { ConfirmAction, type ConfirmationAction } from '../components/ConfirmAction';

type Section = 'teachers' | 'classes' | 'students';
type Entity = AdminTeacher | AdminClass | AdminStudent;
const titles = { teachers: 'المعلّمون', classes: 'الفصول', students: 'الطلاب' };
const statusLabels = { active: 'نشط', pending: 'في انتظار تأكيد الحساب', suspended: 'موقوف' };
const entityName = (row: Entity) => 'display_name' in row ? row.display_name : row.name;

export function PeoplePage({ section }: { section: Section }) {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const [draft, setDraft] = useState(params.get('query') ?? '');
  const [query, setQuery] = useState(params.get('query') ?? '');
  const [offset, setOffset] = useState(0);
  const [detail, setDetail] = useState<Entity | null>(null);
  const [action, setAction] = useState<ConfirmationAction | null>(null);
  const [showCreateTeacher, setShowCreateTeacher] = useState(false);
  const [passwordTeacher, setPasswordTeacher] = useState<AdminTeacher | null>(null);
  const [notice, setNotice] = useState('');
  const filters = section === 'classes' && params.get('owner') ? { owner_id: params.get('owner') }
    : section === 'students' && params.get('class') ? { class_id: params.get('class') } : {};
  const state = useAdminData<PageResult<Entity>>(section, query, offset, filters);
  const confirm = (title: string, row: Entity, run: (confirmation: string) => Promise<void>, destructive = false) => {
    setAction({ title, description: `${title}: ${entityName(row)}. ستُسجّل العملية في سجل التدقيق.`,
      ...(destructive ? { confirmation: entityName(row) } : {}), run });
  };
  const columns: ColumnDef<Entity>[] = [
    { id: 'name', header: section === 'classes' ? 'الفصل' : 'الاسم', cell: ({ row }) => <button className="text-indigo-700 underline text-start font-semibold" onClick={() => setDetail(row.original)}>{entityName(row.original)}</button> },
    ...(section === 'teachers' ? [
      { id: 'email', header: 'البريد الإلكتروني', cell: ({ row }: { row: { original: Entity } }) => <span dir="ltr">{(row.original as AdminTeacher).email || '—'}</span> },
      { id: 'status', header: 'الحالة', cell: ({ row }: { row: { original: Entity } }) => {
        const status = (row.original as AdminTeacher).status;
        return <span className="admin-status" data-status={status}>{statusLabels[status]}</span>;
      } },
      { id: 'classes', header: 'الفصول', cell: ({ row }: { row: { original: Entity } }) => <Link className="text-indigo-700 underline" to={`/admin/classes?owner=${row.original.id}`}>{(row.original as AdminTeacher).class_count ?? 0} فصل</Link> },
      { id: 'activity', header: 'آخر نشاط', cell: ({ row }: { row: { original: Entity } }) => formatAdminDate((row.original as AdminTeacher).last_activity) },
    ] : section === 'classes' ? [
      { id: 'teacher', header: 'المعلّم', cell: ({ row }: { row: { original: Entity } }) => (row.original as AdminClass).owner_name || '—' },
      { id: 'code', header: 'الكود', cell: ({ row }: { row: { original: Entity } }) => <span dir="ltr" className="font-mono">{(row.original as AdminClass).code}</span> },
      { id: 'students', header: 'الطلاب', cell: ({ row }: { row: { original: Entity } }) => <Link className="text-indigo-700 underline" to={`/admin/students?class=${row.original.id}`}>{(row.original as AdminClass).student_count ?? 0} طالب</Link> },
      { id: 'state', header: 'الحالة', cell: ({ row }: { row: { original: Entity } }) => (row.original as AdminClass).archived ? 'مؤرشف' : 'نشط' },
    ] : [
      { id: 'class', header: 'الفصل', cell: ({ row }: { row: { original: Entity } }) => (row.original as AdminStudent).class_name || '—' },
      { id: 'attempts', header: 'المحاولات', cell: ({ row }: { row: { original: Entity } }) => (row.original as AdminStudent).attempt_count ?? 0 },
      { id: 'lockout', header: 'حالة الدخول', cell: ({ row }: { row: { original: Entity } }) => {
        const student = row.original as AdminStudent;
        return student.archived ? 'مؤرشف' : student.locked_until && new Date(student.locked_until) > new Date() ? `مقفول حتى ${formatAdminDate(student.locked_until)}` : 'متاح';
      } },
    ]),
    { id: 'actions', header: 'الإجراءات', cell: ({ row }) => {
      const item = row.original;
      if (section === 'teachers') {
        const teacher = item as AdminTeacher;
        const self = teacher.id === user?.id;
        return <div className="admin-row-actions">
          <Button theme="staff" variant="outline" disabled={self} onClick={() => confirm(teacher.status === 'suspended' ? 'إلغاء الإيقاف' : 'إيقاف المعلّم', teacher,
            () => adminEdge('admin-user-manage', { action: teacher.status === 'suspended' ? 'unsuspend' : 'suspend', targetUserId: teacher.id }))}>{teacher.status === 'suspended' ? 'إلغاء الإيقاف' : 'إيقاف'}</Button>
          <Button theme="staff" variant="outline" onClick={() => setPasswordTeacher(teacher)}>كلمة المرور</Button>
          <Button theme="staff" variant="danger" disabled={self} onClick={() => confirm('حذف المعلّم', teacher, confirmation => adminEdge('admin-user-manage', { action: 'delete', targetUserId: teacher.id, confirmation }), true)}>حذف</Button>
        </div>;
      }
      if (section === 'classes') {
        const classroom = item as AdminClass;
        return <div className="admin-row-actions">
          <Button theme="staff" variant="outline" onClick={() => confirm(classroom.archived ? 'استعادة الفصل' : 'أرشفة الفصل', classroom,
            () => adminMutate(classroom.archived ? 'restore_class' : 'archive_class', classroom.id))}>{classroom.archived ? 'استعادة' : 'أرشفة'}</Button>
          <Button theme="staff" variant="danger" onClick={() => confirm('حذف الفصل', classroom, confirmation => adminMutate('delete_class', classroom.id, {}, confirmation), true)}>حذف</Button>
        </div>;
      }
      const student = item as AdminStudent;
      return <div className="admin-row-actions">
        <Button theme="staff" variant="outline" onClick={() => confirm(student.archived ? 'استعادة الطالب' : 'أرشفة الطالب', student,
          () => adminMutate(student.archived ? 'restore_student' : 'archive_student', student.id))}>{student.archived ? 'استعادة' : 'أرشفة'}</Button>
        <Button theme="staff" variant="danger" onClick={() => confirm('محو بيانات الطالب نهائيًا', student,
          confirmation => adminEdge('admin-user-manage', { action: 'erase_student', targetStudentId: student.id, confirmation }), true)}>محو البيانات</Button>
      </div>;
    } },
  ];
  return <div className="space-y-6">
    <div className="admin-toolbar"><div><h1 className="admin-title">{titles[section]}</h1><p className="admin-description">بحث ومراجعة الحسابات. كل تعديل إداري مسجّل، والحذف يحتاج كتابة الاسم.</p></div>
      {section === 'teachers' && <Button theme="staff" onClick={() => setShowCreateTeacher(true)}>إضافة معلّم</Button>}
    </div>
    {section === 'classes' && <Card theme="staff"><p className="text-sm">حذف الفصل الذي يحتوي حسابات طلاب يتطلب محو حسابات طلابه أولًا. الأرشفة تُبقي النتائج محفوظة.</p></Card>}
    <form className="admin-search" onSubmit={event => { event.preventDefault(); setQuery(draft); setOffset(0); }}>
      <label>البحث<Input theme="staff" value={draft} onChange={event => setDraft(event.target.value)} maxLength={100} placeholder="الاسم أو الكود أو البريد" /></label>
      <Button theme="staff" type="submit">بحث</Button><Button theme="staff" type="button" variant="outline" onClick={state.reload}>تحديث</Button>
    </form>
    {notice && <p role="status" className="text-emerald-800">{notice}</p>}
    <AdminState {...state} empty={!state.data?.items.length}>
      {state.data && <><AdminTable rows={state.data.items} columns={columns} caption={titles[section]} /><AdminPagination offset={offset} total={state.data.total} onChange={setOffset} /></>}
    </AdminState>
    {action && <ConfirmAction action={action} close={() => setAction(null)} onSuccess={() => { setNotice('تم تنفيذ العملية وتسجيلها.'); state.reload(); }} />}
    {showCreateTeacher && <CreateTeacher close={() => setShowCreateTeacher(false)} onSuccess={() => { setNotice('تم إنشاء حساب المعلّم. شاركه بيانات الدخول التي أدخلتها.'); state.reload(); }} />}
    {passwordTeacher && <TeacherPassword teacher={passwordTeacher} close={() => setPasswordTeacher(null)} onSuccess={() => {
      setNotice('تم تغيير كلمة المرور. شاركها مع المعلّم.'); state.reload();
    }} />}
    {detail && <Dialog open onOpenChange={open => { if (!open) setDetail(null); }}><DialogContent theme="staff" dir="rtl" className="max-h-[90dvh] overflow-y-auto">
      <DialogTitle>{entityName(detail)}</DialogTitle><DialogDescription>تفاصيل للقراءة فقط. استخدم الإجراءات المسجّلة لتغيير الحالة.</DialogDescription>
      <dl className="admin-detail">
        <div><dt>المعرّف</dt><dd dir="ltr">{detail.id}</dd></div>
        <div><dt>تاريخ الإنشاء</dt><dd>{formatAdminDate(detail.created_at)}</dd></div>
        {section === 'teachers' && <><div><dt>البريد</dt><dd dir="ltr">{(detail as AdminTeacher).email || '—'}</dd></div><div><dt>الحالة</dt><dd>{statusLabels[(detail as AdminTeacher).status]}</dd></div><div><dt>آخر نشاط</dt><dd>{formatAdminDate((detail as AdminTeacher).last_activity)}</dd></div></>}
        {section === 'classes' && <><div><dt>المعلّم</dt><dd>{(detail as AdminClass).owner_name}</dd></div><div><dt>عدد الطلاب</dt><dd>{(detail as AdminClass).student_count ?? 0}</dd></div><div><dt>التكليفات</dt><dd>{(detail as AdminClass).assignment_count ?? 0}</dd></div></>}
        {section === 'students' && <><div><dt>الفصل</dt><dd>{(detail as AdminStudent).class_name}</dd></div><div><dt>آخر نشاط</dt><dd>{formatAdminDate((detail as AdminStudent).last_activity)}</dd></div><div><dt>محاولات الدخول غير الناجحة</dt><dd>{(detail as AdminStudent).failed_attempts}</dd></div></>}
      </dl>
    </DialogContent></Dialog>}
  </div>;
}

function CreateTeacher({ close, onSuccess }: { close: () => void; onSuccess: () => void }) {
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError('');
    try { await adminEdge('admin-teacher-invite', { email: email.trim(), displayName: name.trim(), password }); onSuccess(); close(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذّر إنشاء الحساب'); }
    finally { setBusy(false); }
  };
  return <Dialog open onOpenChange={open => { if (!open && !busy) close(); }}><DialogContent theme="staff" dir="rtl">
    <DialogTitle>إضافة معلّم</DialogTitle><DialogDescription>أدخل بيانات الدخول. الحساب يفتح مباشرة من غير رسالة تفعيل.</DialogDescription>
    <form className="admin-form-grid" onSubmit={event => { void submit(event); }}>
      <label>اسم المعلّم<Input theme="staff" required maxLength={60} value={name} onChange={event => setName(event.target.value)} /></label>
      <label>البريد الإلكتروني<Input theme="staff" type="email" dir="ltr" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)} /></label>
      <label>كلمة المرور (10 أحرف على الأقل)<Input theme="staff" type="password" autoComplete="new-password" required minLength={10} maxLength={128} value={password} onChange={event => setPassword(event.target.value)} /></label>
      {error && <p role="alert" className="text-rose-800">{error}</p>}
      <Button theme="staff" disabled={busy || !name.trim() || !email.trim() || password.length < 10}>{busy ? 'جاري إنشاء الحساب…' : 'إنشاء الحساب'}</Button>
    </form>
  </DialogContent></Dialog>;
}

function TeacherPassword({ teacher, close, onSuccess }: { teacher: AdminTeacher; close: () => void; onSuccess: () => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (busy) return;
    setBusy(true); setError('');
    try {
      await adminEdge('admin-user-manage', { action: 'set_password', targetUserId: teacher.id, password });
      onSuccess(); close();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذّر تغيير كلمة المرور'); }
    finally { setBusy(false); }
  };
  return <Dialog open onOpenChange={open => { if (!open && !busy) close(); }}><DialogContent theme="staff" dir="rtl">
    <DialogTitle>كلمة مرور المعلّم</DialogTitle><DialogDescription>اختار كلمة مرور جديدة لحساب {teacher.display_name} وشاركها معاه مباشرة.</DialogDescription>
    <form className="admin-form-grid" onSubmit={event => { void submit(event); }}>
      <label>كلمة المرور الجديدة<Input theme="staff" type="password" autoComplete="new-password" required minLength={10} maxLength={128}
        value={password} onChange={event => setPassword(event.target.value)} disabled={busy} /></label>
      {error && <p role="alert" className="text-rose-800">{error}</p>}
      <Button theme="staff" disabled={busy || password.length < 10}>{busy ? 'جاري الحفظ…' : 'حفظ كلمة المرور'}</Button>
    </form>
  </DialogContent></Dialog>;
}
