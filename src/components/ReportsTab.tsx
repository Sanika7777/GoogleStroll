import { ChevronDown, ChevronUp, FileText, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { AuditReportItem } from '../data/stations';

interface ReportsTabProps {
  reports: AuditReportItem[];
  onDeleteReport: (id: string) => void;
  onStartNewAudit: () => void;
}

type StatusFilter = 'All' | 'Draft' | 'Queued';

const STATUS_FILTERS: StatusFilter[] = ['All', 'Draft', 'Queued'];

export function ReportsTab({
  reports,
  onDeleteReport,
  onStartNewAudit,
}: ReportsTabProps) {
  const [filter, setFilter] = useState<StatusFilter>('All');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filteredReports = reports.filter((item) =>
    filter === 'All' ? true : item.status === filter,
  );

  return (
    <div className="space-y-5">
      <section className="flex items-end justify-between gap-3">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-teal-700">Audit Log</p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 text-balance">
            My Reports
          </h1>
          <p className="text-sm text-slate-600">
            Saved walkability drafts and queued exit audits.
          </p>
        </div>

        <button
          type="button"
          onClick={onStartNewAudit}
          className="flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white transition-transform duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          <Plus size={18} aria-hidden="true" />
          <span>New</span>
        </button>
      </section>

      <div
        role="group"
        aria-label="Filter reports by status"
        className="grid grid-cols-3 gap-1.5 rounded-xl border border-teal-900/10 bg-white p-1"
      >
        {STATUS_FILTERS.map((status) => {
          const isSelected = filter === status;
          return (
            <button
              key={status}
              type="button"
              onClick={() => setFilter(status)}
              aria-pressed={isSelected}
              className={`min-h-[44px] whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-teal-700 ${
                isSelected
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 active:bg-teal-50'
              }`}
            >
              {status}
            </button>
          );
        })}
      </div>

      {filteredReports.length === 0 ? (
        <div className="rounded-2xl border border-teal-900/10 bg-white px-5 py-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-teal-700">
            <FileText size={22} aria-hidden="true" />
          </div>
          <h2 className="mt-3 font-display text-base font-semibold text-slate-900">
            No {filter === 'All' ? '' : `${filter.toLowerCase()} `}reports yet
          </h2>
          <p className="mx-auto mt-1 max-w-xs text-sm text-slate-500">
            Start an audit from the Record tab to save a walkability report for any Pune Metro exit.
          </p>
          <button
            type="button"
            onClick={onStartNewAudit}
            className="mt-5 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white transition-transform duration-150 active:scale-[0.98]"
          >
            <Plus size={18} aria-hidden="true" />
            <span>Record First Audit</span>
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-teal-900/10 bg-white">
          {filteredReports.map((report, index) => {
            const isExpanded = expandedId === report.id;
            return (
              <div
                key={report.id}
                className={index > 0 ? 'border-t border-slate-100' : ''}
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedId((prev) => (prev === report.id ? null : report.id))
                  }
                  aria-expanded={isExpanded}
                  className="flex min-h-[68px] w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors duration-150 active:bg-teal-50/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-700"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {report.stationName} · {report.exitLabel}
                    </p>
                    <p className="mt-1 text-xs text-slate-500 tabular-nums">
                      {report.status} · {report.line} · {report.createdAt}
                    </p>
                  </div>
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center text-slate-400">
                    {isExpanded ? (
                      <ChevronUp size={18} aria-hidden="true" />
                    ) : (
                      <ChevronDown size={18} aria-hidden="true" />
                    )}
                  </span>
                </button>

                {isExpanded && (
                  <div className="border-t border-slate-100 bg-[#f8fbfb] px-4 py-3.5">
                    <p className="text-xs font-semibold text-slate-700">
                      Focus Checks
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {report.focusAreas.join(' · ')}
                    </p>

                    <p className="mt-3 text-xs font-semibold text-slate-700">
                      Notes
                    </p>
                    <p className="mt-1 text-sm text-slate-700">{report.notes}</p>

                    <div className="mt-3 flex justify-end">
                      <button
                        type="button"
                        onClick={() => onDeleteReport(report.id)}
                        className="flex min-h-[44px] items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-slate-600 transition-colors active:bg-slate-200"
                      >
                        <Trash2 size={15} aria-hidden="true" />
                        <span>Remove Draft</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
