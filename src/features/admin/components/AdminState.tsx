import type { ReactNode } from 'react';
import { Button, Card } from '@/components/ui';

export function AdminState({ loading, error, empty = false, reload, children }: {
  loading: boolean; error: string | null; empty?: boolean; reload: () => void; children: ReactNode;
}) {
  if (loading) return <Card theme="staff"><p role="status">جاري تحميل البيانات…</p></Card>;
  if (error) return <Card theme="staff" className="space-y-4"><p role="alert">{error}</p><Button theme="staff" onClick={reload}>إعادة المحاولة</Button></Card>;
  if (empty) return <Card theme="staff"><p>لا توجد بيانات مطابقة. جرّب تغيير البحث أو إضافة بيانات جديدة.</p></Card>;
  return <>{children}</>;
}

