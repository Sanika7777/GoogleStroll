import type { User } from 'firebase/auth';
import { useState } from 'react';
import { api, signOut } from '../data/api';
import type { AuditReportItem } from '../data/stations';

interface ProfileSheetProps {
  user: User;
  reports: AuditReportItem[];
  onClose: () => void;
  onError: (error: unknown) => void;
}

export function ProfileSheet({ user, reports, onClose, onError }: ProfileSheetProps) {
  const [busy, setBusy] = useState(false);
  const hazards = reports.reduce((n, r) => n + (r.hazards?.length ?? 0), 0);

  async function deleteAccount() {
    if (!window.confirm('Delete your Stroll account and all your reports? This cannot be undone.')) return;
    setBusy(true);
    try {
      await api('DELETE', '/api/me');
      await signOut();
    } catch (error) {
      onError(error);
      setBusy(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Your account" className="fixed inset-0 z-[60] flex items-end bg-black/50" onClick={onClose}>
      <div className="animate-sheet flex w-full flex-col gap-4 rounded-t-[28px] bg-white px-5 pb-[max(var(--sab),20px)] pt-2.5" onClick={(e) => e.stopPropagation()}>
        <span className="mx-auto block h-1 w-9 rounded-full bg-outline" />
        <div className="flex items-center gap-3.5">
          <span className="google-ring flex h-14 w-14 shrink-0 items-center justify-center rounded-full">
            <span className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-tonal text-[18px] font-bold text-primary">
              {user.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : (user.displayName?.[0] ?? '·').toUpperCase()}
            </span>
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-[19px] font-semibold">{user.displayName ?? 'Stroll user'}</span>
            <span className="truncate text-[13px] text-muted">{user.email}</span>
          </div>
        </div>
        <p className="rounded-2xl bg-surface px-4 py-3 text-[13px] text-muted">
          {reports.length} audit{reports.length === 1 ? '' : 's'} · {hazards} hazard{hazards === 1 ? '' : 's'} flagged. Your reports are saved to your account and show on the community map with your first name.
        </p>
        <button type="button" onClick={() => void signOut()} disabled={busy} className="h-12 rounded-full border border-outline text-[15px] font-semibold text-primary">Sign out</button>
        <button type="button" onClick={() => void deleteAccount()} disabled={busy} className="h-11 text-[14px] font-semibold text-[#B3261E] disabled:opacity-60">
          {busy ? 'Deleting…' : 'Delete account and reports'}
        </button>
      </div>
    </div>
  );
}
