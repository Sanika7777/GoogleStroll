import { FileText, MessageSquareText } from 'lucide-react';
import { useState } from 'react';
import type { AuditReportItem } from '../data/stations';
import { ComplaintDialog } from './ComplaintDialog';

export function ComplaintsTab({ reports }: { reports: AuditReportItem[] }) {
  const [selectedReport, setSelectedReport] = useState<AuditReportItem | null>(null);
  const eligibleReports = reports.filter(
    (report) => typeof report.walkabilityScore === 'number',
  );

  return (
    <div className="space-y-5">
      <section>
        <p className="text-sm font-semibold text-teal-700">Community advocacy</p>
        <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-slate-950">
          Complaints
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          Turn an audit into an editable letter for the relevant authority. Review all details before sharing.
        </p>
      </section>

      <div role="note" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
        Drafts are generated locally from audit details. Paulwaat does not submit complaints or confirm jurisdiction.
      </div>

      {selectedReport && (
        <ComplaintDialog report={selectedReport} onClose={() => setSelectedReport(null)} />
      )}

      {eligibleReports.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center shadow-sm">
          <MessageSquareText className="mx-auto text-slate-400" size={28} aria-hidden="true" />
          <h2 className="mt-3 font-display text-lg font-bold text-slate-900">No audits to draft from</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">
            Submit an audit with reviewed findings to prepare a complaint draft.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {eligibleReports.map((report) => (
            <article key={report.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-display text-lg font-bold text-slate-900">{report.stationName}</p>
                  <p className="mt-1 text-sm text-slate-600">{report.exitLabel}</p>
                  <p className="mt-1 text-xs text-slate-500">{report.line} · {report.createdAt}</p>
                </div>
                <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-800">
                  Score {report.walkabilityScore}
                </span>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <span className="inline-flex items-center gap-1.5 text-sm text-slate-600">
                  <FileText size={16} aria-hidden="true" />
                  {report.hazards?.length ?? 0}{' '}
                  {(report.hazards?.length ?? 0) === 1 ? 'finding' : 'findings'}
                  {report.isDemo && <span className="text-xs text-slate-500">· sample</span>}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedReport(report)}
                  className="min-h-11 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white hover:bg-teal-800"
                >
                  Create draft
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
