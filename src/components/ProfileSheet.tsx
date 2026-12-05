import type { User } from 'firebase/auth';
import { useState } from 'react';
import { api, checkGmailFollowups, signOut, type AuthorityMail } from '../data/api';
import type { StationAlert } from '../data/alerts';
import { relativeDay } from '../data/mobile';
import { shortExit, type AuditReportItem } from '../data/stations';
import { CheckIcon } from './icons';

interface ProfileSheetProps {
  user: User;
  reports: AuditReportItem[];
  /** Alerts this user posted, including expired ones. */
  alerts: StationAlert[];
  admin?: boolean;
  onReportUpdated: (report: AuditReportItem) => void;
  onClose: () => void;
  onError: (error: unknown) => void;
}

const WEEKS = 12;
const dayKey = (d: Date) => d.toLocaleDateString('en-CA'); // local YYYY-MM-DD

/** Columns of 7 days (oldest first) ending this week, with how many things the user did each day. */
function activityGrid(dates: string[], now = new Date()) {
  const counts = new Map<string, number>();
  dates.forEach((iso) => counts.set(dayKey(new Date(iso)), (counts.get(dayKey(new Date(iso))) ?? 0) + 1));
  const start = new Date(now);
  start.setDate(now.getDate() - now.getDay() - (WEEKS - 1) * 7); // Sunday, WEEKS-1 weeks ago
  return Array.from({ length: WEEKS }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const day = new Date(start);
      day.setDate(start.getDate() + w * 7 + d);
      return day > now ? null : counts.get(dayKey(day)) ?? 0;
    }),
  );
}

/** Posted, Emailed, Replied, Fixed: only steps Stroll can actually see. */
function progress(r: AuditReportItem) {
  const total = r.hazards?.length ?? 0;
  const fixed = r.fixedHazardIds?.length ?? 0;
  const to = r.sentTo ?? r.recipient ?? 'PMC';
  const sent = Boolean(r.sentAt) || ['Sent', 'Seen'].includes(r.status);
  return [
    { label: 'Posted', done: true, when: relativeDay(r.createdAt) },
    { label: `Emailed ${to}`, done: sent, when: r.sentAt ? relativeDay(r.sentAt) : '' },
    { label: `${to} replied`, done: Boolean(r.repliedAt), when: r.repliedAt ? relativeDay(r.repliedAt) : '' },
    { label: total ? `${fixed}/${total} fixed` : 'Fixed', done: total > 0 && fixed === total, when: '' },
  ];
}

export function ProfileSheet({ user, reports, alerts, admin, onReportUpdated, onClose, onError }: ProfileSheetProps) {
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [inbox, setInbox] = useState<AuthorityMail[] | null>(null);
  const [found, setFound] = useState(0);

  const hazards = reports.reduce((n, r) => n + (r.hazards?.length ?? 0), 0);
  const fixed = reports.reduce((n, r) => n + (r.fixedHazardIds?.length ?? 0), 0);
  const sent = reports.filter((r) => r.sentAt || ['Sent', 'Seen'].includes(r.status)).length;
  const replied = reports.filter((r) => r.repliedAt).length;
  const activity = [...reports.flatMap((r) => [r.createdAt, ...(r.sentAt ? [r.sentAt] : [])]), ...alerts.map((a) => a.createdAt)];
  const grid = activityGrid(activity);
  const activeDays = grid.flat().filter((n) => n).length;

  async function checkEmail() {
    setChecking(true);
    try {
      const { replies, inbox: mail } = await checkGmailFollowups(reports);
      const fresh = replies.filter((r) => !reports.find((x) => x.id === r.reportId)?.repliedAt);
      for (const reply of fresh) {
        const { report } = await api<{ report: AuditReportItem }>('POST', `/api/reports/${reply.reportId}/reply`, { repliedAt: reply.at });
        onReportUpdated(report);
      }
      setFound(replies.length);
      setInbox(mail);
    } catch (error) {
      onError(error);
    } finally {
      setChecking(false);
    }
  }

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
      <div className="animate-sheet flex max-h-[92dvh] w-full flex-col gap-5 overflow-y-auto rounded-t-[28px] bg-white px-5 pb-[max(var(--sab),20px)] pt-2.5" onClick={(e) => e.stopPropagation()}>
        <span className="mx-auto block h-1 w-9 shrink-0 rounded-full bg-outline" />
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

        <section className="flex flex-col gap-3">
          <span className="font-code text-[13px] text-muted">// your activity</span>
          <div className="grid grid-cols-3 gap-x-3 gap-y-4">
            {[
              { value: reports.length, label: 'audits', color: '#4285F4' },
              { value: hazards, label: 'hazards flagged', color: '#D96570' },
              { value: alerts.length, label: 'lift and gate alerts', color: '#1BA1E3' },
              { value: sent, label: 'complaints emailed', color: '#9B72CB' },
              { value: replied, label: 'authority replies', color: '#4285F4' },
              { value: fixed, label: 'hazards fixed', color: '#34A853' },
            ].map((s) => (
              <div key={s.label} className="flex flex-col gap-1 border-t-2 pt-2" style={{ borderColor: s.color }}>
                <span className="text-[30px] font-black leading-none tracking-[-1px]">{s.value}</span>
                <span className="text-[12px] leading-tight text-muted">{s.label}</span>
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-2 rounded-2xl bg-surface p-3.5">
            <span className="text-[13px] font-semibold">{activeDays} active day{activeDays === 1 ? '' : 's'} in the last {WEEKS} weeks</span>
            <div className="flex gap-[3px]" role="img" aria-label={`Activity grid: ${activeDays} active days in the last ${WEEKS} weeks`}>
              {grid.map((week, w) => (
                <div key={w} className="flex flex-1 flex-col gap-[3px]">
                  {week.map((n, d) => (
                    <span key={d} className="aspect-square rounded-[3px]" style={{ background: n === null ? 'transparent' : n === 0 ? '#E9EEF6' : n === 1 ? '#A8C7FA' : n === 2 ? '#7B8CE8' : '#0B57D0' }} />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>

        {reports.length > 0 && (
          <section className="flex flex-col gap-3">
            <span className="font-code text-[13px] text-muted">// report progress</span>
            {reports.slice(0, 10).map((r) => (
              <div key={r.id} className="flex flex-col gap-2.5 rounded-2xl border border-hairline p-3.5">
                <span className="text-[14px] font-bold">{r.stationName} · {shortExit(r.exitLabel)}</span>
                <ol className="grid grid-cols-4 gap-1">
                  {progress(r).map((step, i) => (
                    <li key={step.label} className="flex flex-col gap-1.5">
                      <span className="flex items-center">
                        <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${step.done ? 'bg-primary text-white' : 'border-2 border-outline bg-white'}`}>
                          {step.done && <CheckIcon size={12} />}
                        </span>
                        {i < 3 && <span className={`h-0.5 flex-1 ${step.done ? 'bg-primary' : 'bg-hairline'}`} />}
                      </span>
                      <span className={`text-[11px] font-semibold leading-tight ${step.done ? 'text-ink' : 'text-muted'}`}>{step.label}</span>
                      {step.when && <span className="text-[11px] leading-tight text-muted">{step.when}</span>}
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </section>
        )}

        <section className="flex flex-col gap-2.5">
          <span className="font-code text-[13px] text-muted">// follow-ups from PMC and Maha Metro</span>
          <button type="button" onClick={() => void checkEmail()} disabled={checking} className="h-12 rounded-full bg-primary text-[15px] font-semibold text-white disabled:opacity-60">
            {checking ? 'Checking Gmail…' : inbox ? 'Check again' : 'Check my Gmail for replies'}
          </button>
          <p className="text-[12px] leading-4 text-muted">Read-only and in your browser. Stroll looks at your complaint threads and mail from PMC and Maha Metro addresses, and saves only the date a reply arrived.</p>
          {inbox && (
            <>
              <p className="text-[13px] font-semibold">{found ? `${found} complaint${found === 1 ? '' : 's'} got a reply in the same thread.` : 'No replies in your complaint threads yet.'}</p>
              {inbox.length === 0 && <p className="text-[13px] text-muted">No mail from PMC or Maha Metro in the last 6 months.</p>}
              {inbox.map((m) => (
                <a key={m.id} href={`https://mail.google.com/mail/u/0/#all/${m.threadId}`} target="_blank" rel="noopener noreferrer" className="flex flex-col gap-0.5 rounded-2xl bg-surface p-3">
                  <span className="flex justify-between gap-2 text-[12px] text-muted"><span className="truncate">{m.from.replace(/<.*>/, '').trim() || m.from}</span><span className="shrink-0">{relativeDay(m.date)}</span></span>
                  <span className="text-[14px] font-semibold leading-snug">{m.subject || '(no subject)'}</span>
                  <span className="line-clamp-2 text-[12px] leading-4 text-muted">{m.snippet}</span>
                </a>
              ))}
            </>
          )}
        </section>

        <div className="flex gap-2.5">
          <a href="/dashboard" target="_blank" rel="noopener" className="flex h-11 flex-1 items-center justify-center rounded-full bg-tonal text-[14px] font-semibold text-primary">City dashboard</a>
          {admin && <a href="/admin" target="_blank" rel="noopener" className="flex h-11 flex-1 items-center justify-center rounded-full bg-tonal text-[14px] font-semibold text-primary">Admin</a>}
        </div>
        <button type="button" onClick={() => void signOut()} disabled={busy} className="h-12 shrink-0 rounded-full border border-outline text-[15px] font-semibold text-primary">Sign out</button>
        <button type="button" onClick={() => void deleteAccount()} disabled={busy} className="h-11 shrink-0 text-[14px] font-semibold text-[#B3261E] disabled:opacity-60">
          {busy ? 'Deleting…' : 'Delete account and reports'}
        </button>
      </div>
    </div>
  );
}
