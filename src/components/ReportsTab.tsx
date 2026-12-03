import { useState } from 'react';
import { relativeDay } from '../data/mobile';
import type { AuditReportItem } from '../data/stations';

interface ReportsTabProps {
  reports: AuditReportItem[];
  onStartNewAudit: () => void;
  onOpenComplaint: (report: AuditReportItem) => void;
  onViewMap: (stationId: string) => void;
  onDeleteReport: (id: string) => void;
}

const STAGE_COLORS = ['#4285F4', '#FBBC04', '#EA4335', '#34A853'];
const STAGE_CHIPS: Record<number, [string, string, string]> = {
  0: ['Posted', '#F0F4F9', '#444746'],
  1: ['Sent', '#E8F0FE', '#0B57D0'],
  2: ['Seen', '#FEF7E0', '#7A5900'],
  3: ['In progress', '#FCE8E6', '#B3261E'],
  4: ['Fixed', '#E6F4EA', '#146C2E'],
};

function stage(status: AuditReportItem['status']) {
  return { Draft: 0, Queued: 0, Submitted: 0, Sent: 1, Seen: 2, 'In progress': 3, Fixed: 4 }[status];
}

// ponytail: guardian level is a demo baseline (12 audits) + this browser's reports; move server-side with accounts.
const BASELINE = { audits: 12, hazards: 31, fixed: 4 };

export function ReportsTab({ reports, onStartNewAudit, onOpenComplaint, onViewMap, onDeleteReport }: ReportsTabProps) {
  const [tab, setTab] = useState<'open' | 'done'>('open');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const mine = reports.filter((r) => !r.isDemo);
  const audits = BASELINE.audits + mine.length;
  const hazards = BASELINE.hazards + mine.reduce((n, r) => n + (r.hazards?.length ?? 0), 0);
  const fixed = BASELINE.fixed + mine.reduce((n, r) => n + (r.fixedHazardIds?.length ?? 0), 0);
  const level = Math.floor(audits / 5) + 1;
  const toNext = 5 - (audits % 5);
  const openCount = reports.filter((r) => r.status !== 'Fixed').length;
  const list = reports.filter((r) => (tab === 'open') === (r.status !== 'Fixed'));

  return (
    <main className="flex flex-col gap-3.5 px-5 pb-[calc(var(--sab)+112px)] pt-[calc(var(--sat)+2px)]">
      <h1 className="pt-2 text-[28px] font-semibold leading-9 tracking-[-0.4px]">My reports</h1>

      <section className="flex flex-col gap-3.5 rounded-[28px] bg-white px-[18px] py-4">
        <div className="flex items-center gap-3">
          <span className="google-ring flex h-12 w-12 items-center justify-center rounded-full">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white font-bold text-primary">L{level}</span>
          </span>
          <div className="flex flex-col gap-0.5">
            <span className="text-[17px] font-semibold">Footpath Guardian</span>
            <span className="text-[13px] text-muted">{toNext} more audit{toNext === 1 ? '' : 's'} to reach level {level + 1}</span>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            { value: audits, label: 'audits', bg: '#E8F0FE', color: '#0B57D0' },
            { value: hazards, label: 'hazards', bg: '#FCE8E6', color: '#B3261E' },
            { value: fixed, label: 'fixed', bg: '#E6F4EA', color: '#146C2E' },
          ].map((s) => (
            <div key={s.label} className="flex flex-col rounded-2xl px-3 py-2.5" style={{ background: s.bg }}>
              <span className="text-[22px] font-bold leading-7" style={{ color: s.color }}>{s.value}</span>
              <span className="text-[12px] text-muted">{s.label}</span>
            </div>
          ))}
        </div>
      </section>

      <div role="tablist" className="flex gap-2">
        {([['open', `Open (${openCount})`], ['done', `Resolved (${reports.length - openCount})`]] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`h-11 rounded-full border px-4 text-[14px] font-semibold ${tab === id ? 'border-selected bg-selected text-[#001D35]' : 'border-outline bg-white text-muted'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {list.length === 0 && (
        <section className="flex flex-col items-center gap-3 rounded-[20px] bg-white px-5 py-8 text-center">
          <p className="text-[15px] font-semibold">No {tab === 'open' ? 'open' : 'resolved'} reports yet</p>
          <button type="button" onClick={onStartNewAudit} className="h-11 rounded-full bg-primary px-5 text-[14px] font-semibold text-white">Record a walk</button>
        </section>
      )}

      <div className="flex flex-col gap-2.5">
        {list.map((report) => {
          const st = stage(report.status);
          const [chip, bg, fg] = STAGE_CHIPS[st];
          const n = report.hazards?.length ?? 0;
          const when = st === 4 ? `fixed ${relativeDay(report.recordedAt)}` : st === 0 ? `posted ${relativeDay(report.recordedAt)}` : `sent ${relativeDay(report.recordedAt)}`;
          const expanded = expandedId === report.id;
          return (
            <article key={report.id} className="rounded-[20px] bg-white">
              <button type="button" onClick={() => setExpandedId(expanded ? null : report.id)} aria-expanded={expanded} className="flex w-full flex-col gap-2.5 px-4 py-3.5 text-left">
                <span className="flex w-full items-start justify-between gap-2.5">
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-[15px] font-semibold">{report.stationName} · {report.exitLabel.split(' · ')[0]}</span>
                    <span className="text-[12px] text-muted">{report.recipient ?? 'PMC'} · {n} hazard{n === 1 ? '' : 's'} · {when}</span>
                  </span>
                  <span className="shrink-0 rounded-xl px-2.5 py-1 text-[12px] font-semibold" style={{ background: bg, color: fg }}>{chip}</span>
                </span>
                <span className="flex w-full gap-1" aria-hidden="true">
                  {STAGE_COLORS.map((c, i) => <span key={c} className="h-1.5 flex-1 rounded-full" style={{ background: i < st ? c : '#E9EEF6' }} />)}
                </span>
                <span className="flex w-full justify-between text-[11px] text-muted"><span>Sent</span><span>Seen</span><span>In progress</span><span>Fixed</span></span>
              </button>
              {expanded && (
                <div className="animate-sheet flex flex-col gap-2 border-t border-hairline px-4 py-3">
                  {report.summary && <p className="text-[13px] leading-[1.45] text-muted">{report.summary}</p>}
                  <div className="flex gap-2">
                    <button type="button" onClick={() => onViewMap(report.stationId)} className="h-10 rounded-full border border-outline px-4 text-[13px] font-semibold text-primary">View on map</button>
                    <button type="button" onClick={() => onOpenComplaint(report)} className="h-10 flex-1 rounded-full bg-primary px-4 text-[13px] font-semibold text-white">Complaint draft</button>
                  </div>
                  {!report.isDemo && (
                    <button type="button" onClick={() => onDeleteReport(report.id)} className="h-10 self-start rounded-full px-2 text-[13px] font-semibold text-[#B3261E]">Delete report</button>
                  )}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </main>
  );
}
