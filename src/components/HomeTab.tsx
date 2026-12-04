import type { User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { ACCESSIBILITY_PREFERENCES, formatDistance } from '../data/mobile';
import { PUNE_METRO_EXITS, shortExit, type AuditReportItem, type MetroStationExit } from '../data/stations';
import { GeminiSpark, GoogleSpark, tone } from './icons';
import { ScoreRing } from './ScoreRing';

interface HomeTabProps {
  user: User;
  /** Everyone's reports, newest first. */
  reports: AuditReportItem[];
  preferences: string[];
  onTogglePreference: (id: string) => void;
  onAudit: (stationId: string) => void;
  onDetails: (stationId: string) => void;
  onSeeMap: () => void;
  onOpenProfile: () => void;
}

// Without location, feature the central interchange and two neighbours.
const DEFAULT_IDS = ['civil-court-exit-b', 'shivajinagar-exit-a', 'budhwar-peth-exit-2'];

const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.round(Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180)) * 111_320);

function openHazards(report: AuditReportItem) {
  return (report.hazards ?? []).filter((_, i) => !report.fixedHazardIds?.includes(`${report.id}-hazard-${i}`)).length;
}

function greeting(now = new Date()) {
  const hour = now.getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

export function HomeTab({ user, reports, preferences, onTogglePreference, onAudit, onDetails, onSeeMap, onOpenProfile }: HomeTabProps) {
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);

  function locate() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setHere({ lat: p.coords.latitude, lng: p.coords.longitude }); setLocating(false); },
      () => setLocating(false),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 120_000 },
    );
  }

  // The nearest exit is the point of Home, so ask straight away; the link below covers "not now".
  useEffect(locate, []);

  const byDistance = here ? [...PUNE_METRO_EXITS].sort((a, b) => metres(here, a) - metres(here, b)) : null;
  const station = byDistance?.[0] ?? PUNE_METRO_EXITS.find((e) => e.id === DEFAULT_IDS[0])!;
  const nearby: MetroStationExit[] = byDistance
    ? byDistance.filter((e) => e.stationName !== station.stationName).filter((e, i, all) => all.findIndex((x) => x.stationName === e.stationName) === i).slice(0, 2)
    : DEFAULT_IDS.slice(1).map((id) => PUNE_METRO_EXITS.find((e) => e.id === id)!);

  const scoreFor = (id: string) => {
    const latest = reports.find((r) => r.stationId === id);
    return { score: latest?.walkabilityScore, open: latest ? openHazards(latest) : 0, summary: latest?.summary };
  };
  const main = scoreFor(station.id);
  const firstName = user.displayName?.split(' ')[0] ?? '';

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
        <button type="button" onClick={onOpenProfile} aria-label="Your account" className="h-10 w-10 overflow-hidden rounded-full bg-tonal text-[16px] font-bold text-primary">
          {user.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : (firstName[0] ?? '·').toUpperCase()}
        </button>
      </header>

      <div className="flex flex-col gap-0.5">
        <h1 className="text-[28px] font-semibold leading-9 tracking-[-0.4px]">{greeting()}{firstName ? `, ${firstName}` : ''}</h1>
        {here ? (
          <p className="text-[14px] text-muted">You are {formatDistance(metres(here, station))} from {station.stationName} station</p>
        ) : (
          <button type="button" onClick={locate} disabled={locating} className="self-start py-1 text-[14px] font-semibold text-primary">
            {locating ? 'Finding you…' : 'Use my location to find the nearest exit'}
          </button>
        )}
      </div>

      <section className="flex flex-col gap-3.5 rounded-[28px] bg-white p-[18px] shadow-[0_1px_3px_rgba(31,31,31,.08)]">
        <div className="flex items-center gap-4">
          {main.score !== undefined ? (
            <ScoreRing score={main.score} />
          ) : (
            <span className="flex h-[84px] w-[84px] shrink-0 items-center justify-center rounded-full border-[9px] border-hairline font-code text-[22px] text-muted">?</span>
          )}
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[12px] font-semibold tracking-[0.4px] text-muted">{here ? 'NEAREST EXIT' : 'FEATURED EXIT'}</span>
            <span className="text-[19px] font-semibold leading-6">{station.stationName} · {station.exitLabel}</span>
            {main.score !== undefined ? (
              <span className="self-start rounded-xl px-2.5 py-[3px] text-[12px] font-semibold" style={{ background: tone(main.score).bg, color: tone(main.score).text }}>
                {tone(main.score).word} · {main.open} open hazard{main.open === 1 ? '' : 's'}
              </span>
            ) : (
              <span className="self-start rounded-xl bg-[#E8F0FE] px-2.5 py-[3px] text-[12px] font-semibold text-primary">Not audited yet · be the first</span>
            )}
          </div>
        </div>
        <div className="flex items-start gap-2.5 rounded-2xl bg-surface p-3">
          <GeminiSpark className="mt-px" />
          <p className="text-[13px] leading-[1.45]">
            {main.summary ?? 'Nobody has walked this exit with Stroll yet. Record 30 seconds of the footpath and Gemini will score it.'}
          </p>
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
          <h2 className="text-[16px] font-semibold">{here ? 'Exits near you' : 'Other exits'}</h2>
          <button type="button" onClick={onSeeMap} className="py-2 text-[14px] font-semibold text-primary">See map</button>
        </div>
        <div className="flex gap-2.5">
          {nearby.map((exit) => {
            const { score } = scoreFor(exit.id);
            const exitTone = score === undefined ? null : tone(score);
            return (
              <button key={exit.id} type="button" onClick={() => onDetails(exit.id)} className="flex flex-1 flex-col gap-1.5 rounded-[20px] bg-white p-3 text-left active:bg-[#f8fafd]">
                <span className="font-code text-[22px] font-medium leading-7" style={{ color: exitTone?.text ?? '#444746' }}>{score ?? '–'}</span>
                <span className="text-[13px] font-semibold">{exit.stationName} · {shortExit(exit.exitLabel)}</span>
                <span className="text-[12px] text-muted">{exitTone ? exitTone.word : 'Not audited'}{here ? ` · ${formatDistance(metres(here, exit))}` : ''}</span>
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}
