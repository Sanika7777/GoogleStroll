import { ArrowRight, CircleAlert, MapPin, Plus, Route, ShieldCheck } from 'lucide-react';
import type { AuditReportItem, MetroStationExit } from '../data/stations';

interface DashboardTabProps {
  reports: AuditReportItem[];
  stations: MetroStationExit[];
  onRecord: () => void;
  onOpenMap: () => void;
  onOpenReports: () => void;
}

function averageScore(reports: AuditReportItem[]): number {
  const scores = reports
    .map((report) => report.walkabilityScore)
    .filter((score): score is number => typeof score === 'number');
  return scores.length
    ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length)
    : 0;
}

export function DashboardTab({
  reports,
  stations,
  onRecord,
  onOpenMap,
  onOpenReports,
}: DashboardTabProps) {
  const hazards = reports.flatMap((report) => report.hazards ?? []);
  const criticalCount = hazards.filter((hazard) => hazard.severity >= 4).length;
  const coveredCount = new Set(reports.map((report) => report.stationId)).size;

  return (
    <div className="space-y-6">
      <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold text-teal-700">Pune Metro · Community mobility</p>
          <h1 className="mt-1 font-display text-3xl font-bold tracking-tight text-slate-950">
            Walkability dashboard
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
            Help make the last stretch to the metro safer and more accessible for everyone.
          </p>
        </div>
        <button
          type="button"
          onClick={onRecord}
          className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
        >
          <Plus size={18} aria-hidden="true" />
          Submit an audit
        </button>
      </section>

      <div
        role="note"
        className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-950"
      >
        <ShieldCheck className="mt-0.5 shrink-0 text-blue-700" size={18} aria-hidden="true" />
        <p>
          <strong>Demo dataset.</strong> Example reports are illustrative, not verified community
          findings. Audits you submit are saved in this browser.
        </p>
      </div>

      <section aria-label="Community audit summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Audits submitted" value={reports.length} detail="Demo + this browser" Icon={Route} />
        <StatCard label="Average walkability" value={`${averageScore(reports)}`} suffix="/ 100" detail="Across scored audits" Icon={ShieldCheck} />
        <StatCard label="Critical hazards" value={criticalCount} detail="Severity 4 or 5" Icon={CircleAlert} />
        <StatCard label="Stations covered" value={`${coveredCount} / ${stations.length}`} detail="Pune Metro exits" Icon={MapPin} />
      </section>

      <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">Station coverage</h2>
              <p className="mt-1 text-sm text-slate-500">A schematic view of demo audit activity</p>
            </div>
            <button type="button" onClick={onOpenMap} className="inline-flex min-h-10 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-teal-700 hover:bg-blue-50">
              Explore map <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
          <div className="mx-4 mb-4 overflow-hidden rounded-xl border border-slate-100 bg-[#f3f6fb] p-3 sm:mx-5">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Illustrative, non-geographic metro station diagram" className="h-52 w-full">
              {(['Purple Line', 'Aqua Line'] as const).map((line) => (
                <polyline
                  key={line}
                  points={stations.filter((station) => station.line === line).map((station) => `${station.corridorX ?? 50},${station.corridorY ?? 50}`).join(' ')}
                  fill="none"
                  stroke={line === 'Purple Line' ? '#0b57d0' : '#64748b'}
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {stations.map((station) => {
                const active = reports.some((report) => report.stationId === station.id);
                return (
                  <g key={station.id} transform={`translate(${station.corridorX ?? 50} ${station.corridorY ?? 50})`}>
                    <circle r={active ? 2 : 1.5} fill={active ? '#0b57d0' : '#fff'} stroke="#0b57d0" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                    {active && <circle r="3" fill="none" stroke="#0b57d0" strokeOpacity=".25" strokeWidth="1" vectorEffect="non-scaling-stroke" />}
                  </g>
                );
              })}
            </svg>
            <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
              <span>Illustrative schematic · not to scale</span>
              <span>{coveredCount} stations with sample or local reports</span>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">Recent reports</h2>
              <p className="mt-1 text-sm text-slate-500">Latest audit activity</p>
            </div>
            <button type="button" onClick={onOpenReports} className="min-h-10 rounded-lg px-2 text-sm font-semibold text-teal-700 hover:bg-blue-50">
              View all
            </button>
          </div>
          <ul className="mt-3 divide-y divide-slate-100">
            {reports.slice(0, 4).map((report) => (
              <li key={report.id} className="flex items-center justify-between gap-3 py-3 first:pt-1">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-slate-800">{report.stationName}</p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">{report.exitLabel} · {report.createdAt}</p>
                </div>
                <span className="shrink-0 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-blue-800">
                  {report.walkabilityScore ?? '—'}
                </span>
              </li>
            ))}
          </ul>
          <button type="button" onClick={onRecord} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50 text-sm font-semibold text-blue-800 hover:bg-blue-100">
            <Plus size={17} aria-hidden="true" /> Start a new audit
          </button>
        </section>
      </div>
    </div>
  );
}

function StatCard({
  label,
  value,
  suffix,
  detail,
  Icon,
}: {
  label: string;
  value: string | number;
  suffix?: string;
  detail: string;
  Icon: typeof Route;
}) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-medium text-slate-600">{label}</p>
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
          <Icon size={18} aria-hidden="true" />
        </span>
      </div>
      <p className="mt-4 font-display text-3xl font-bold tracking-tight text-slate-950">
        {value}<span className="ml-1 text-base font-semibold text-slate-500">{suffix}</span>
      </p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </article>
  );
}
