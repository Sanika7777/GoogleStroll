import { ChevronDown, ChevronUp, FileText, MapPin, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { ScoreRing } from './ScoreRing';
import type { AuditReportItem } from '../data/stations';

interface ReportsTabProps {
  reports: AuditReportItem[];
  onStartNewAudit: () => void;
  onOpenComplaint: (report: AuditReportItem) => void;
  onViewMap: (stationId: string) => void;
  onDeleteReport: (id: string) => void;
}

type ReportTab = 'Open' | 'Resolved';

function progressForStatus(status: AuditReportItem['status']) {
  if (status === 'Fixed') return 100;
  if (status === 'In progress') return 72;
  if (status === 'Seen') return 48;
  if (status === 'Sent') return 26;
  return 12;
}

function statusStyle(status: AuditReportItem['status']) {
  if (status === 'Fixed') return 'bg-[#e8f5e9] text-[#137333]';
  if (status === 'In progress') return 'bg-[#e8f0fe] text-[#174ea6]';
  if (status === 'Seen') return 'bg-[#fff4ce] text-[#795900]';
  return 'bg-[#f1f3f4] text-[#444746]';
}

export function ReportsTab({ reports, onStartNewAudit, onOpenComplaint, onViewMap, onDeleteReport }: ReportsTabProps) {
  const [tab, setTab] = useState<ReportTab>('Open');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const openCount = reports.filter((report) => report.status !== 'Fixed').length;
  const resolvedCount = reports.length - openCount;
  const filtered = reports.filter((report) => tab === 'Resolved' ? report.status === 'Fixed' : report.status !== 'Fixed');
  const userReports = reports.filter((report) => !report.isDemo);
  const userSubmitted = userReports.length;
  const hazardCount = userReports.reduce((sum, report) => sum + (report.hazards?.length ?? 0), 0);
  const fixedCount = userReports.reduce((sum, report) => sum + (report.fixedHazardIds?.length ?? 0), 0);
  const level = Math.floor((12 + userSubmitted) / 5) + 1;
  const levelProgress = ((12 + userSubmitted) % 5) * 20;

  return (
    <div className="mx-auto max-w-[620px] space-y-4 pb-3">
      <header className="px-1 pt-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-[#0b57d0]">Your contribution</p>
        <h1 className="mt-1 text-[26px] font-semibold tracking-tight text-[#1f1f1f]">My Reports</h1>
        <p className="mt-1 text-sm text-[#5f6368]">Track the footpaths you’ve helped improve.</p>
      </header>

      <section className="rounded-[26px] bg-[#0b57d0] p-4 text-white">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-xs font-medium text-[#d3e3fd]"><Sparkles size={14} aria-hidden="true" /> FOOTPATH GUARDIAN</p>
            <h2 className="mt-2 text-xl font-semibold">Level {level} Guardian</h2>
            <p className="mt-1 text-xs text-[#d3e3fd]">{12 + userSubmitted} community audits · demo level</p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/25"><div className="h-full rounded-full bg-white" style={{ width: `${levelProgress || 16}%` }} /></div>
            <p className="mt-1.5 text-[10px] text-[#d3e3fd]">{5 - ((12 + userSubmitted) % 5)} audits to next level</p>
          </div>
          <div className="flex h-[84px] w-[84px] shrink-0 items-center justify-center rounded-full bg-white/15">
            <ScoreRing score={levelProgress || 16} size={68} label="Guardian progress" valueLabel="%" />
          </div>
        </div>
      </section>

      <section className="grid grid-cols-3 gap-2">
        {[
          { label: 'Audits', value: 12 + userSubmitted },
          { label: 'Hazards', value: 31 + hazardCount },
          { label: 'Fixed', value: 4 + fixedCount },
        ].map((stat) => (
          <article key={stat.label} className="rounded-[20px] border border-[#e2e7ef] bg-white p-3 text-center">
            <p className="font-code text-[21px] font-semibold text-[#1f1f1f]">{stat.value}</p>
            <p className="mt-0.5 text-[11px] text-[#5f6368]">{stat.label}</p>
          </article>
        ))}
      </section>

      <div role="tablist" aria-label="Report status" className="grid grid-cols-2 rounded-full bg-[#e8eaed] p-1">
        {(['Open', 'Resolved'] as const).map((label) => {
          const active = tab === label;
          const count = label === 'Open' ? openCount : resolvedCount;
          return (
            <button key={label} type="button" role="tab" aria-selected={active} onClick={() => setTab(label)} className={`min-h-11 rounded-full text-sm font-semibold ${active ? 'bg-white text-[#1f1f1f] shadow-sm' : 'text-[#5f6368]'}`}>
              {label} <span className="ml-1 text-xs">{count}</span>
            </button>
          );
        })}
      </div>

      <p className="rounded-xl bg-[#e8f0fe] px-3 py-2.5 text-xs leading-5 text-[#174ea6]">
        Sample reports are illustrative, not verified. Reports you submit stay in this browser.
      </p>

      {filtered.length === 0 ? (
        <section className="rounded-[24px] border border-[#e2e7ef] bg-white px-5 py-9 text-center">
          <FileText size={28} className="mx-auto text-[#8a8d91]" aria-hidden="true" />
          <h2 className="mt-3 font-semibold text-[#1f1f1f]">No {tab.toLowerCase()} reports</h2>
          <p className="mt-1 text-sm text-[#5f6368]">Your audit history will appear here.</p>
          <button type="button" onClick={onStartNewAudit} className="mt-4 min-h-11 rounded-full bg-[#0b57d0] px-5 text-sm font-semibold text-white">Record an audit</button>
        </section>
      ) : (
        <div className="space-y-3">
          {filtered.map((report) => {
            const expanded = expandedId === report.id;
            const progress = progressForStatus(report.status);
            return (
              <article key={report.id} className="overflow-hidden rounded-[24px] border border-[#e2e7ef] bg-white">
                <button type="button" onClick={() => setExpandedId(expanded ? null : report.id)} aria-expanded={expanded} className="flex min-h-[82px] w-full items-center gap-3 p-4 text-left active:bg-[#f8fafd]">
                  <ScoreRing score={report.walkabilityScore ?? 0} size={58} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-[#1f1f1f]">{report.stationName} · {report.exitLabel}</span>
                    <span className="mt-1 block text-xs text-[#5f6368]">{report.createdAt} · {report.hazards?.length ?? 0} hazards</span>
                    <span className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold ${statusStyle(report.status)}`}>{report.status}</span>
                  </span>
                  <span className="flex h-10 w-10 items-center justify-center text-[#747775]">{expanded ? <ChevronUp size={18} aria-hidden="true" /> : <ChevronDown size={18} aria-hidden="true" />}</span>
                </button>
                <div className="px-4 pb-4">
                  <div className="flex items-center justify-between text-[10px] text-[#5f6368]"><span>Sent</span><span>Seen</span><span>In progress</span><span>Fixed</span></div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#e8eaed]"><div className={`h-full rounded-full ${report.status === 'Fixed' ? 'bg-[#34a853]' : 'bg-[#4285f4]'}`} style={{ width: `${progress}%` }} /></div>
                </div>
                {expanded && (
                  <div className="border-t border-[#edf0f4] bg-[#fbfcfe] p-4">
                    <p className="text-xs leading-5 text-[#444746]">{report.summary ?? report.notes}</p>
                    {report.hazards?.length ? (
                      <ul className="mt-3 space-y-2">
                        {report.hazards.map((hazard, index) => (
                          <li key={`${report.id}-${index}`} className="rounded-2xl border border-[#e2e7ef] bg-white p-3">
                            <p className="text-sm font-semibold text-[#1f1f1f]">{hazard.type}</p>
                            <p className="mt-1 text-xs text-[#5f6368]">Severity {hazard.severity}/5 · Video {hazard.timestamp_sec}s</p>
                            <p className="mt-1 text-xs leading-5 text-[#444746]">{hazard.description}</p>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => onViewMap(report.stationId)} className="flex min-h-11 items-center justify-center gap-1 rounded-full border border-[#c4c7c5] text-xs font-semibold text-[#1f1f1f]"><MapPin size={14} aria-hidden="true" /> View map</button>
                      <button type="button" onClick={() => onOpenComplaint(report)} className="min-h-11 rounded-full bg-[#0b57d0] text-xs font-semibold text-white">Generate complaint</button>
                    </div>
                    {!report.isDemo && (
                      <button type="button" onClick={() => onDeleteReport(report.id)} className="mt-2 min-h-11 w-full rounded-full text-xs font-semibold text-[#b3261e] active:bg-[#fce8e6]">Remove this local demo report</button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
      <button type="button" onClick={onStartNewAudit} className="min-h-12 w-full rounded-full border border-[#c4c7c5] bg-white text-sm font-semibold text-[#0b57d0]">+ Record a new audit</button>
    </div>
  );
}
