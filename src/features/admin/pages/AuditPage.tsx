import { useState } from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { Button, Input } from '@/components/ui';
import { downloadCsv } from '@/features/results/csv';
import { useAdminData } from '../useAdminData';
import type { AuditEvent, PageResult } from '../types';
import { AdminState } from '../components/AdminState';
import { formatAdminDate } from '../format';
import { AdminTable, AdminPagination } from '../components/AdminTable';

export function AuditPage() {
  const [actor, setActor] = useState(''); const [action, setAction] = useState('');
  const [from, setFrom] = useState(''); const [to, setTo] = useState('');
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [offset, setOffset] = useState(0);
  const state = useAdminData<PageResult<AuditEvent>>('audit', '', offset, filters);
  const columns: ColumnDef<AuditEvent>[] = [
    { accessorKey: 'action', header: 'الإجراء' },
    { accessorKey: 'actor_role', header: 'الدور' },
    { id: 'actor', header: 'الفاعل', cell: ({ row }) => <span className="font-mono text-xs" dir="ltr">{row.original.actor_id || 'النظام'}</span> },
    { id: 'target', header: 'الهدف', cell: ({ row }) => <span className="text-xs break-all">{row.original.target_type}: {row.original.target_id}</span> },
    { id: 'at', header: 'التوقيت', cell: ({ row }) => formatAdminDate(row.original.at) },
    { id: 'meta', header: 'تفاصيل', cell: ({ row }) => <details><summary className="cursor-pointer text-indigo-700">عرض التفاصيل</summary><pre className="whitespace-pre-wrap max-w-xs text-xs" dir="ltr">{JSON.stringify(row.original.meta, null, 2)}</pre></details> },
  ];
  const exportPage = () => downloadCsv(`tasmee3-audit-page-${offset / 25 + 1}.csv`, [
    ['التوقيت', 'الفاعل', 'الدور', 'الإجراء', 'نوع الهدف', 'الهدف', 'التفاصيل'],
    ...(state.data?.items ?? []).map(item => [item.at, item.actor_id, item.actor_role, item.action, item.target_type, item.target_id, JSON.stringify(item.meta)]),
  ]);
  return <div className="space-y-6"><div className="admin-toolbar"><div><h1 className="admin-title">سجل التدقيق</h1><p className="admin-description">عمليات الإدارة والأحداث المسجّلة. التصدير يشمل الصفحة المعروضة فقط ويحمي من صيغ جداول البيانات.</p></div><Button theme="staff" variant="outline" disabled={!state.data?.items.length || state.loading || !!state.error} onClick={exportPage}>تصدير الصفحة CSV</Button></div>
    <form className="admin-search" onSubmit={event => {
      event.preventDefault();
      setFilters({ ...(actor ? { actor_id: actor } : {}), ...(action ? { action } : {}),
        ...(from ? { from: new Date(`${from}T00:00:00`).toISOString() } : {}), ...(to ? { to: new Date(`${to}T23:59:59.999`).toISOString() } : {}) });
      setOffset(0);
    }}>
      <label>معرّف الفاعل<Input theme="staff" value={actor} onChange={event => setActor(event.target.value)} pattern="[0-9a-fA-F-]{36}" maxLength={36} dir="ltr" /></label>
      <label>الإجراء<Input theme="staff" value={action} onChange={event => setAction(event.target.value)} maxLength={100} dir="ltr" /></label>
      <label>من يوم<Input theme="staff" type="date" value={from} max={to || undefined} onChange={event => setFrom(event.target.value)} /></label>
      <label>إلى يوم<Input theme="staff" type="date" value={to} min={from || undefined} onChange={event => setTo(event.target.value)} /></label>
      <Button theme="staff">تصفية</Button>
    </form>
    <AdminState {...state} empty={!state.data?.items.length}>{state.data && <><AdminTable rows={state.data.items} columns={columns} caption="سجل التدقيق" /><AdminPagination offset={offset} total={state.data.total} onChange={setOffset} /></>}</AdminState>
  </div>;
}
