import { useState } from 'react';
import { Button, Dialog, DialogContent, DialogDescription, DialogTitle, Input } from '@/components/ui';

export interface ConfirmationAction {
  title: string;
  description: string;
  confirmation?: string;
  run: (confirmation: string) => Promise<void>;
}

export function ConfirmAction({ action, close, onSuccess }: { action: ConfirmationAction; close: () => void; onSuccess: () => void }) {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    if (busy || (action.confirmation && typed !== action.confirmation)) return;
    setBusy(true); setError('');
    try { await action.run(typed); onSuccess(); close(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'تعذّر تنفيذ العملية'); }
    finally { setBusy(false); }
  };
  return <Dialog open onOpenChange={open => { if (!open && !busy) close(); }}>
    <DialogContent theme="staff" dir="rtl" onEscapeKeyDown={event => { if (busy) event.preventDefault(); }} onPointerDownOutside={event => { if (busy) event.preventDefault(); }}>
      <DialogTitle>{action.title}</DialogTitle><DialogDescription>{action.description}</DialogDescription>
      {action.confirmation && <div className="space-y-2">
        <label htmlFor="admin-confirmation">للتأكيد اكتب: <strong>{action.confirmation}</strong></label>
        <Input id="admin-confirmation" theme="staff" value={typed} onChange={event => setTyped(event.target.value)} disabled={busy} autoComplete="off" />
      </div>}
      {error && <p role="alert" className="text-rose-800">{error}</p>}
      <div className="flex gap-3">
        <Button theme="staff" variant={action.confirmation ? 'danger' : 'primary'} disabled={busy || (!!action.confirmation && typed !== action.confirmation)} onClick={() => { void submit(); }}>{busy ? 'جاري التنفيذ…' : 'تأكيد العملية'}</Button>
        <Button theme="staff" variant="outline" disabled={busy} onClick={close}>إلغاء</Button>
      </div>
    </DialogContent>
  </Dialog>;
}
