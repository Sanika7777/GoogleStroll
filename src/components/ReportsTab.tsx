import { useState } from 'react';
import { relativeDay } from '../data/mobile';
import type { AuditReportItem } from '../data/stations';
import { CheckIcon, GEMINI_TINTS } from './icons';

interface ReportsTabProps {
  reports: AuditReportItem[];
  onStartNewAudit: () => void;
  onOpenComplaint: (report: AuditReportItem) => void;
  onViewMap: (stationId: string) => void;
  onDeleteReport: (id: string) => void;
}

// Only steps Stroll can actually observe: posted, emailed, partly fixed (votes), fixed.
const STAGES: Array<[label: string, bg: string, fg: string, bar: string]> = [
  ['Posted', '#F0F4F9', '#444746', '#4285F4'],
  ['Sent', '#E8F0FE', '#0B57D0', '#FBBC04'],
  ['In progress', '#FEF7E0', '#7A5900', '#EA4335'],
  ['Fixed', '#E6F4EA', '#146C2E', '#34A853'],
];
const CARD_COLORS = GEMINI_TINTS.map((t) => t.bg);

function stage(status: AuditReportItem['status']) {
  return { Draft: 0, Queued: 0, Submitted: 0, Sent: 1, Seen: 1, 'In progress': 2, Fixed: 3 }[status];
}

export function ReportsTab({ reports, onStartNewAudit, onOpenComplaint, onViewMap, onDeleteReport }: ReportsTabProps) {
  const [tab, setTab] = useState<'open' | 'done'>('open');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const audits = reports.length;
  const hazards = reports.reduce((n, r) => n + (r.hazards?.length ?? 0), 0);
  const fixed = reports.reduce((n, r) => n + (r.fixedHazardIds?.length ?? 0), 0);
  const level = Math.floor(audits / 5) + 1;
  const toNext = 5 - (audits % 5);
  const openCount = reports.filter((r) => r.status !== 'Fixed').length;
  const list = reports.filter((r) => (tab === 'open') === (r.status !== 'Fixed'));

  return (
    <main className="flex flex-col gap-5 px-5 pb-[calc(var(--sab)+112px)] pt-[calc(var(--sat)+2px)]">
      <header className="flex flex-col gap-2 pt-3">
        <span className="font-code text-[13px] text-muted">// your audits</span>
        <h1 className="text-[40px] font-black leading-[1] tracking-[-1.5px]">My reports</h1>
      </header>

      <section className="flex flex-col gap-5 rounded-[32px] bg-white p-5">
        <div className="flex items-center gap-3">
          <span className="google-ring flex h-14 w-14 items-center justify-center rounded-full">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-[17px] font-black text-primary">L{level}</span>
          </span>
          <div className="flex flex-col">
            <span className="text-[20px] font-extrabold tracking-[-0.4px]">Footpath Guardian</span>
            <span className="text-[13px] text-muted">{toNext} more audit{toNext === 1 ? '' : 's'} to reach level {level + 1}</span>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {[
            { value: audits, label: 'audits', color: '#4285F4' },
            { value: hazards, label: 'hazards', color: '#EA4335' },
            { value: fixed, label: 'fixed', color: '#34A853' },
          ].map((s) => (
            <div key={s.label} className="flex flex-col gap-1 border-t-2 pt-2" style={{ borderColor: s.color }}>
              <span className="text-[40px] font-black leading-none tracking-[-1.5px]" style={{ color: s.color }}>{s.value}</span>
              <span className="text-[13px] font-medium text-muted">{s.label}</span>
            </div>
          ))}
        </div>
      </section>

      <div role="tablist" className="flex gap-2">
        {([['open', `Open (${openCount})`], ['done', `Fixed (${reports.length - openCount})`]] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`flex h-10 items-center gap-1.5 rounded-xl border px-4 text-[14px] font-medium ${tab === id ? 'border-selected bg-selected text-[#001D35]' : 'border-outline bg-white text-muted'}`}
          >
            {tab === id && <CheckIcon />}{label}
          </button>
        ))}
      </div>

      {list.length === 0 && (
        <section className="card-ring gemini-wash flex flex-col items-start gap-3 rounded-[32px] p-6">
          <span className="font-code text-[13px] text-muted">// nothing here yet</span>
          <p className="text-[26px] font-extrabold leading-[1.1] tracking-[-0.8px]">{tab === 'open' ? 'No open reports yet.' : 'Nothing fixed yet.'}</p>
          <p className="text-[14px] text-muted">{tab === 'open' ? 'Film 30 seconds outside any metro exit and Gemini will find the hazards.' : 'Reports move here when you, or two neighbours, mark every hazard fixed.'}</p>
          {tab === 'open' && <button type="button" onClick={onStartNewAudit} className="h-12 rounded-full bg-primary px-6 text-[15px] font-semibold text-white">Record a walk</button>}
        </section>
      )}

      <div className="flex flex-col gap-3">
        {list.map((report, index) => {
          const st = stage(report.status);
          const [chip, , fg] = STAGES[st];
          const n = report.hazards?.length ?? 0;
          const expanded = expandedId === report.id;
          return (
            <article key={report.id} className="rounded-[28px]" style={{ background: CARD_COLORS[index % CARD_COLORS.length] }}>
              <button type="button" onClick={() => setExpandedId(expanded ? null : report.id)} aria-expanded={expanded} className="flex w-full flex-col gap-3 p-5 text-left">
                <span className="flex w-full items-center justify-between">
                  <span className="font-code text-[13px] text-[#444746]">{String(index + 1).padStart(2, '0')} · {relativeDay(report.recordedAt)}</span>
                  <span className="rounded-full bg-white px-3 py-1 text-[12px] font-semibold" style={{ color: fg }}>{chip}</span>
                </span>
                <span className="flex items-end justify-between gap-3">
                  <span className="flex min-w-0 flex-col">
                    <span className="text-[22px] font-extrabold leading-[1.1] tracking-[-0.6px]">{report.stationName}</span>
                    <span className="text-[14px] text-[#444746]">{report.exitLabel.split(' · ')[0]} · {n} hazard{n === 1 ? '' : 's'} · {report.recipient ?? 'PMC'}</span>
                  </span>
                  {report.walkabilityScore !== undefined && <span className="text-[40px] font-black leading-none tracking-[-1.5px]">{report.walkabilityScore}</span>}
                </span>
                <span className="flex w-full gap-1" aria-hidden="true">
                  {STAGES.map(([label, , , bar], i) => <span key={label} className="h-1.5 flex-1 rounded-full" style={{ background: i <= st ? bar : 'rgba(255,255,255,.7)' }} />)}
                </span>
                <span className="flex w-full justify-between font-code text-[11px] text-[#444746]">{STAGES.map(([label]) => <span key={label}>{label}</span>)}</span>
              </button>
              {expanded && (
                <div className="animate-sheet flex flex-col gap-3 px-5 pb-5">
                  {report.summary && <p className="rounded-2xl bg-white/70 p-3 text-[13px] leading-[1.45]">{report.summary}</p>}
                  <div className="flex gap-2">
                    <button type="button" onClick={() => onViewMap(report.stationId)} className="h-11 rounded-full bg-white px-4 text-[14px] font-semibold">View on map</button>
                    <button type="button" onClick={() => onOpenComplaint(report)} className="h-11 flex-1 rounded-full bg-primary px-4 text-[14px] font-semibold text-white">{st === 0 ? 'Send complaint' : 'Complaint'}</button>
                  </div>
                  {report.mine && (
                    <button type="button" onClick={() => onDeleteReport(report.id)} className="h-10 self-start rounded-full px-1 text-[13px] font-semibold text-[#B3261E]">Delete report</button>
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
