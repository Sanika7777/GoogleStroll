import { ACCESSIBILITY_PREFERENCES, formatDistance, snapshotFor } from '../data/mobile';
import { PUNE_METRO_EXITS, shortExit, type AuditReportItem } from '../data/stations';
import { GeminiSpark, GoogleSpark, tone } from './icons';
import { ScoreRing } from './ScoreRing';

interface HomeTabProps {
  reports: AuditReportItem[];
  preferences: string[];
  onTogglePreference: (id: string) => void;
  onAudit: (stationId: string) => void;
  onDetails: (stationId: string) => void;
  onSeeMap: () => void;
}

const NEAREST_ID = 'civil-court-exit-b';
const NEARBY_IDS = ['shivajinagar-exit-a', 'budhwar-peth-exit-2'];

function openHazards(report: AuditReportItem | undefined, fallback: number) {
  if (!report) return fallback;
  return (report.hazards ?? []).filter((_, i) => !report.fixedHazardIds?.includes(`${report.id}-hazard-${i}`)).length;
}

export function HomeTab({ reports, preferences, onTogglePreference, onAudit, onDetails, onSeeMap }: HomeTabProps) {
  const station = PUNE_METRO_EXITS.find((item) => item.id === NEAREST_ID)!;
  const snap = snapshotFor(NEAREST_ID);
  const latest = reports.find((report) => report.stationId === NEAREST_ID);
  const score = latest?.walkabilityScore ?? snap.walkabilityScore;
  const open = openHazards(latest, snap.openHazards);
  const t = tone(score);

  return (
    <main className="flex flex-col gap-4 px-5 pb-[calc(var(--sab)+112px)] pt-[calc(var(--sat)+2px)]">
      <header className="flex items-center justify-between pt-2">
        <div className="flex items-center gap-2.5">
          <GoogleSpark size={32} />
          <div className="flex flex-col">
            <span className="text-[22px] font-bold leading-7 tracking-[-0.3px]">Stroll</span>
            <span className="text-[12px] leading-4 text-muted"><span lang="mr">पादचारी मार्ग</span> · footpaths for all</span>
          </div>
        </div>
        <button type="button" aria-label="Profile" className="h-10 w-10 rounded-full bg-tonal text-[16px] font-bold text-primary">A</button>
      </header>

      <div className="flex flex-col gap-0.5">
        <h1 className="text-[28px] font-semibold leading-9 tracking-[-0.4px]">Namaskar, Aditi</h1>
        <p className="text-[14px] text-muted">You are {formatDistance(snap.distanceMeters)} from {station.stationName} station</p>
      </div>

      <section className="flex flex-col gap-3.5 rounded-[28px] bg-white p-[18px] shadow-[0_1px_3px_rgba(31,31,31,.08)]">
        <div className="flex items-center gap-4">
          <ScoreRing score={score} />
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[12px] font-semibold tracking-[0.4px] text-muted">NEAREST EXIT</span>
            <span className="text-[19px] font-semibold leading-6">{station.stationName} · {station.exitLabel}</span>
            <span className="self-start rounded-xl px-2.5 py-[3px] text-[12px] font-semibold" style={{ background: t.bg, color: t.text }}>
              {t.word} · {open} open hazard{open === 1 ? '' : 's'}
            </span>
          </div>
        </div>
        <div className="flex items-start gap-2.5 rounded-2xl bg-surface p-3">
          <GeminiSpark className="mt-px" />
          <p className="text-[13px] leading-[1.45]">{latest?.summary && !latest.isDemo ? latest.summary : 'Broken slab 20 m from the exit and no ramp at the Shivaji Road crossing. Hard for wheelchairs and prams.'}</p>
        </div>
        <div className="flex gap-2.5">
          <button type="button" onClick={() => onAudit(station.id)} className="h-12 flex-1 rounded-full bg-primary text-[15px] font-semibold text-white active:bg-[#0842a0]">Audit this exit</button>
          <button type="button" onClick={() => onDetails(station.id)} className="h-12 rounded-full border border-outline px-[18px] text-[15px] font-semibold text-primary active:bg-surface">Details</button>
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <h2 className="text-[16px] font-semibold">I&rsquo;m walking with</h2>
        <div className="flex flex-wrap gap-2">
          {ACCESSIBILITY_PREFERENCES.map(({ id, label }) => {
            const on = preferences.includes(id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTogglePreference(id)}
                aria-pressed={on}
                className={`h-11 rounded-full border px-3.5 text-[14px] font-medium transition-colors ${on ? 'border-selected bg-selected text-[#001D35]' : 'border-outline bg-white text-muted'}`}
              >
                {on && '✓ '}{label}
              </button>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[16px] font-semibold">Exits near you</h2>
          <button type="button" onClick={onSeeMap} className="py-2 text-[14px] font-semibold text-primary">See map</button>
        </div>
        <div className="flex gap-2.5">
          {NEARBY_IDS.map((id) => {
            const exit = PUNE_METRO_EXITS.find((item) => item.id === id)!;
            const s = snapshotFor(id);
            const value = reports.find((report) => report.stationId === id)?.walkabilityScore ?? s.walkabilityScore;
            const exitTone = tone(value);
            return (
              <button key={id} type="button" onClick={() => onDetails(id)} className="flex flex-1 flex-col gap-1.5 rounded-[20px] bg-white p-3 text-left active:bg-[#f8fafd]">
                <span className="font-code text-[22px] font-medium leading-7" style={{ color: exitTone.text }}>{value}</span>
                <span className="text-[13px] font-semibold">{exit.stationName} · {shortExit(exit.exitLabel)}</span>
                <span className="text-[12px] text-muted">{exitTone.word} · {formatDistance(s.distanceMeters)}</span>
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}
