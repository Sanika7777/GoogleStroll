import { ArrowRight, ChevronRight, MapPin, Sparkles } from 'lucide-react';
import type { AuditReportItem } from '../data/stations';
import {
  ACCESSIBILITY_PREFERENCES,
  EXIT_SNAPSHOTS,
  formatDistance,
  scoreTone,
} from '../data/mobile';
import { ScoreRing } from './ScoreRing';

interface HomeTabProps {
  reports: AuditReportItem[];
  preferences: string[];
  onTogglePreference: (id: string) => void;
  onAudit: (stationId: string) => void;
  onDetails: (stationId: string) => void;
  onSeeMap: () => void;
}

export function HomeTab({
  reports,
  preferences,
  onTogglePreference,
  onAudit,
  onDetails,
  onSeeMap,
}: HomeTabProps) {
  const nearest = EXIT_SNAPSHOTS.find((exit) => exit.id === 'civil-court-exit-b') ?? EXIT_SNAPSHOTS[0];
  const nearestReport = reports.find((report) => report.stationId === nearest.id);
  const nearestScore = nearestReport?.walkabilityScore ?? nearest.walkabilityScore;
  const nearestOpenHazards = nearestReport
    ? (nearestReport.hazards ?? []).reduce(
        (count, _, index) => count + (nearestReport.fixedHazardIds?.includes(`${nearestReport.id}-hazard-${index}`) ? 0 : 1),
        0,
      )
    : nearest.openHazards;
  const tone = scoreTone(nearestScore);
  const recent = reports.slice(0, 2);

  return (
    <div className="mx-auto max-w-[500px] space-y-4 pb-2">
      <div className="px-1 pt-1">
        <div>
          <p className="text-[13px] font-semibold tracking-wide text-[#0b57d0]">PUNE METRO · ACCESSIBILITY</p>
          <h1 className="mt-2 text-[26px] font-semibold leading-tight tracking-[-0.04em] text-[#1f1f1f]">
            Namaskar, Aditi
          </h1>
          <p className="mt-1 text-sm text-[#5f6368]">Your next walk, made more accessible.</p>
        </div>
      </div>

      <section className="rounded-[24px] border border-[#e2e7ef] bg-white p-4 shadow-[0_2px_8px_rgba(31,41,55,.04)]">
        <div className="flex items-center gap-2 text-sm text-[#5f6368]">
          <MapPin size={16} className="text-[#0b57d0]" aria-hidden="true" />
          <span>Nearest station</span>
          <span className="ml-auto font-code text-xs">{formatDistance(nearest.distanceMeters)} away</span>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[19px] font-semibold tracking-tight text-[#1f1f1f]">{nearest.stationName}</h2>
            <p className="mt-1 text-sm text-[#5f6368]">Purple Line · Shivaji Road</p>
          </div>
          <span className="rounded-full bg-[#e8f0fe] px-3 py-1.5 text-xs font-semibold text-[#174ea6]">80m</span>
        </div>
      </section>

      <section className="rounded-[28px] border border-[#e2e7ef] bg-white p-5 shadow-[0_2px_8px_rgba(31,41,55,.04)]">
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[.08em] text-[#5f6368]">Nearest exit</p>
            <h2 className="mt-1 text-[21px] font-semibold tracking-tight text-[#1f1f1f]">{nearest.stationName} {nearest.exitLabel}</h2>
            <span className="mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold" style={{ backgroundColor: tone.surface, color: tone.color }}>
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: tone.color }} />
              {tone.label}
            </span>
          </div>
          <ScoreRing score={nearestScore} size={86} />
        </div>
        <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#f7f9fc] px-3.5 py-3">
          <span className="text-sm text-[#444746]">Open hazards</span>
          <span className="rounded-full bg-[#fce8e6] px-2.5 py-1 text-xs font-bold text-[#b3261e]">{nearestOpenHazards}</span>
        </div>
        <div className="gemini-tint mt-4 rounded-2xl p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#5b4b8a]">
            <Sparkles size={15} aria-hidden="true" />
            Gemini-style demo summary
          </div>
          <p className="mt-2 text-sm leading-5 text-[#3d3a48]">
            Broken paving and a narrow section may affect a smooth, step-free walk. Sample summary — not AI analysis.
          </p>
        </div>
        <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
          <button type="button" onClick={() => onAudit(nearest.id)} className="min-h-12 rounded-full bg-[#0b57d0] px-4 text-sm font-semibold text-white active:bg-[#0842a0]">
            Audit this exit
          </button>
          <button type="button" onClick={() => onDetails(nearest.id)} className="min-h-12 rounded-full border border-[#c4c7c5] px-5 text-sm font-semibold text-[#1f1f1f] active:bg-[#f4f6f9]">
            Details
          </button>
        </div>
      </section>

      <section className="rounded-[24px] border border-[#e2e7ef] bg-white p-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#1f1f1f]">I’m walking with</h2>
            <p className="mt-0.5 text-xs text-[#5f6368]">Personalize the accessibility view</p>
          </div>
          <span className="text-xs text-[#5f6368]">{preferences.length} selected</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {ACCESSIBILITY_PREFERENCES.map(({ id, label, icon }) => {
            const active = preferences.includes(id);
            return (
              <button
                type="button"
                key={id}
                onClick={() => onTogglePreference(id)}
                aria-pressed={active}
                className={`min-h-11 rounded-full border px-3.5 text-[13px] font-medium transition-colors ${active ? 'border-[#a8c7fa] bg-[#e8f0fe] text-[#174ea6]' : 'border-[#dadce0] bg-white text-[#444746] active:bg-[#f7f9fc]'}`}
              >
                <span className="mr-1.5" aria-hidden="true">{icon}</span>{label}
              </button>
            );
          })}
        </div>
      </section>

      <section className="rounded-[24px] border border-[#e2e7ef] bg-white p-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#1f1f1f]">Nearby exits</h2>
            <p className="mt-0.5 text-xs text-[#5f6368]">Demo scores · not verified reports</p>
          </div>
          <button type="button" onClick={onSeeMap} className="inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-sm font-semibold text-[#0b57d0]">
            See map <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
        <div className="mt-2 divide-y divide-[#edf0f4]">
          {['shivajinagar-exit-a', 'budhwar-peth-exit-2'].map((id) => EXIT_SNAPSHOTS.find((exit) => exit.id === id)).filter((exit) => exit !== undefined).map((exit) => {
            const report = reports.find((item) => item.stationId === exit.id);
            const score = report?.walkabilityScore ?? exit.walkabilityScore;
            const openHazards = report
              ? (report.hazards ?? []).reduce((count, _, index) => count + (report.fixedHazardIds?.includes(`${report.id}-hazard-${index}`) ? 0 : 1), 0)
              : exit.openHazards;
            const exitTone = scoreTone(score);
            return (
              <button key={exit.id} type="button" onClick={() => onDetails(exit.id)} className="flex min-h-[68px] w-full items-center gap-3 py-2 text-left active:bg-[#f7f9fc]">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#f1f3f4] text-[#5f6368]"><MapPin size={18} aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-[#1f1f1f]">{exit.stationName} {exit.exitLabel}</span>
                  <span className="mt-1 block text-xs text-[#5f6368]">{formatDistance(exit.distanceMeters)} · {openHazards} open hazards</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="font-code text-sm font-semibold" style={{ color: exitTone.color }}>{score}</span>
                  <ChevronRight size={17} className="text-[#8a8d91]" aria-hidden="true" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {recent.length > 0 && (
        <p className="px-1 text-center text-[11px] text-[#747775]">
          Demo dataset · {recent.length} recent example reports shown in My Reports
        </p>
      )}
    </div>
  );
}
