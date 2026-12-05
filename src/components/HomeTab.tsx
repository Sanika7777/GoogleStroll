import type { User } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { ALERT_KINDS, type StationAlert } from '../data/alerts';
import { ACCESSIBILITY_PREFERENCES, formatDistance, timeAgo } from '../data/mobile';
import { METRO_LINES, PUNE_METRO_EXITS, shortExit, type AuditReportItem, type MetroStationExit } from '../data/stations';
import { ArrowIcon, CheckIcon, GeminiSpark, GoogleSpark, PinIcon, VideoIcon, tone } from './icons';
import { ScoreRing } from './ScoreRing';
import { exitScore } from '../data/score';

interface HomeTabProps {
  user: User;
  /** Everyone's reports, newest first. */
  reports: AuditReportItem[];
  alerts?: StationAlert[];
  preferences: string[];
  onTogglePreference: (id: string) => void;
  onAudit: (stationId: string) => void;
  onDetails: (stationId: string) => void;
  onSeeMap: () => void;
  onOpenProfile: () => void;
  onAsk: () => void;
  onGuide?: (exitId: string) => void;
}

// Without location, feature the central interchange and two neighbours.
const DEFAULT_IDS = ['civil-court-exit-b', 'shivajinagar-exit-a', 'budhwar-peth-exit-2'];

const metres = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.round(Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180)) * 111_320);

const lineColor = (line: string) => METRO_LINES.find((l) => l.name === line)?.color ?? '#444746';

function greeting(now = new Date()) {
  const hour = now.getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

export function HomeTab({ user, reports, alerts = [], preferences, onTogglePreference, onAudit, onDetails, onSeeMap, onOpenProfile, onAsk, onGuide }: HomeTabProps) {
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
    const live = exitScore(PUNE_METRO_EXITS.find((e) => e.id === id)!, reports, alerts);
    return { score: live.score ?? undefined, open: live.openHazards, summary: latest?.summary, audited: Boolean(latest) };
  };
  const main = scoreFor(station.id);
  const firstName = user.displayName?.split(' ')[0] ?? '';

  const mainTone = main.score === undefined ? null : tone(main.score);

  return (
    <main className="flex flex-col gap-5 px-5 pb-[calc(var(--sab)+112px)] pt-[calc(var(--sat)+2px)]">
      <header className="flex items-center justify-between pt-2">
        <div className="flex items-center gap-2">
          <GoogleSpark size={28} />
          <span className="text-[20px] font-bold tracking-[-0.3px]">Stroll</span>
        </div>
        <button type="button" onClick={onOpenProfile} aria-label="Your account" className="h-10 w-10 overflow-hidden rounded-full bg-tonal text-[16px] font-bold text-primary">
          {user.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : (firstName[0] ?? '·').toUpperCase()}
        </button>
      </header>

      <div className="flex flex-col gap-2">
        <span className="font-code text-[13px] text-muted">// <span lang="mr">पादचारी मार्ग</span> · footpaths for all</span>
        <h1 className="text-[40px] font-black leading-[1.05] tracking-[-1.5px] text-ink">
          {`${greeting()}${firstName ? `, ${firstName}` : ''}`}
        </h1>
        {here ? (
          <p className="text-[15px] text-muted">You are {formatDistance(metres(here, station))} from {station.stationName} station.</p>
        ) : (
          <button type="button" onClick={locate} disabled={locating} className="flex items-center gap-1.5 self-start py-1 text-[15px] font-semibold text-primary">
            <PinIcon size={16} /> {locating ? 'Finding you…' : 'Use my location to find the nearest exit'}
          </button>
        )}
      </div>

      <button type="button" onClick={onAsk} className="gemini-border flex items-center gap-3.5 rounded-[28px] bg-white p-4 text-left">
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex items-center gap-1.5 text-[20px] font-black tracking-[-0.4px]"><GeminiSpark size={18} /> Ask Stroll</span>
          <span className="text-[13px] leading-[1.4] text-muted">Speak or type in English, <span lang="mr">मराठी</span> or <span lang="hi">हिंदी</span>. It checks exits, finds helplines and emails your complaint.</span>
        </span>
        <span className="gemini-action flex h-12 w-12 shrink-0 items-center justify-center rounded-full" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
        </span>
      </button>

      {onGuide && (
        <button type="button" onClick={() => onGuide(station.id)} className="card-ring flex items-center gap-3.5 rounded-[28px] bg-white p-4 text-left">
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-[18px] font-black tracking-[-0.3px]">Walk guide</span>
            <span className="text-[13px] leading-[1.4] text-muted">Gemini Live watches the path through your camera and warns you about hazards as you walk.</span>
          </span>
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-white" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="13" cy="4" r="2" /><path d="M10 22l2-7 3 3v4M7 13l3-4 4 1 3 3M10 9l-1 5" /></svg>
          </span>
        </button>
      )}

      <section className="card-ring gemini-wash flex flex-col gap-4 rounded-[32px] p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-code text-[13px] text-muted">// {here ? 'nearest exit' : 'featured exit'}</span>
          {here && (
            <span className="flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[12px] font-semibold text-primary shadow-[0_0_0_1px_#e9eef6]">
              <PinIcon size={13} /> {formatDistance(metres(here, station))}
            </span>
          )}
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="flex items-center gap-1.5 text-[13px] font-semibold" style={{ color: lineColor(station.line) }}>
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: lineColor(station.line) }} /> {station.line}
            </span>
            <span className="text-[28px] font-extrabold leading-[1.05] tracking-[-0.9px]">{station.stationName}</span>
            <span className="text-[15px] text-muted">{station.exitLabel}</span>
          </div>
          <ScoreRing score={main.score} size={84} />
        </div>
        {alerts.filter((a) => a.exitId === station.id).map((a) => (
          <button key={a.id} type="button" onClick={() => onDetails(station.id)} className="flex items-center gap-2 self-start rounded-full bg-[#FCE8E6] px-3 py-1.5 text-left text-[13px] font-semibold text-[#B3261E]">
            <span className="h-2 w-2 shrink-0 rounded-full bg-[#EA4335]" /> {ALERT_KINDS[a.kind]} · {timeAgo(a.createdAt)}
          </button>
        ))}
        {mainTone && (
          <span className="self-start rounded-full px-3 py-1 text-[13px] font-semibold" style={{ background: mainTone.bg, color: mainTone.text }}>
            {mainTone.word} · {main.open} open hazard{main.open === 1 ? '' : 's'}
          </span>
        )}
        <div className="flex items-start gap-2.5 rounded-2xl bg-white/85 p-3 shadow-[0_0_0_1px_#e9eef6]">
          <GeminiSpark className="mt-px" />
          <p className="text-[13px] leading-[1.45]">
            {main.summary ?? (
              <><span className="font-semibold">Not audited yet.</span> The score is a starting estimate from Maha Metro facilities and station data. Film 30 seconds of the footpath and Gemini checks it hazard by hazard.</>
            )}
          </p>
        </div>
        <div className="flex gap-2.5">
          <button type="button" onClick={() => onAudit(station.id)} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-primary text-[15px] font-semibold text-white active:bg-[#0842a0]">
            <VideoIcon size={18} /> {main.audited ? 'Audit this exit' : 'Be the first to audit'}
          </button>
          <button type="button" onClick={() => onDetails(station.id)} className="h-12 rounded-full border border-outline bg-white px-5 text-[15px] font-semibold text-primary">Details</button>
        </div>
      </section>

      <section className="flex flex-col gap-2.5">
        <span className="font-code text-[13px] text-muted">// i’m walking with</span>
        <div className="flex flex-wrap gap-2">
          {ACCESSIBILITY_PREFERENCES.map(({ id, label }) => {
            const on = preferences.includes(id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTogglePreference(id)}
                aria-pressed={on}
                className={`flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-[14px] font-medium transition-colors ${on ? 'border-selected bg-selected text-[#001D35]' : 'border-outline bg-white text-muted'}`}
              >
                {on && <CheckIcon />}{label}
              </button>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[26px] font-black tracking-[-0.8px]">{here ? 'Exits near you' : 'Other exits'}</h2>
          <button type="button" onClick={onSeeMap} className="flex items-center gap-1 py-2 text-[14px] font-semibold text-primary">See map <ArrowIcon size={15} /></button>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {nearby.map((exit, i) => {
            const { score, audited } = scoreFor(exit.id);
            const exitTone = score === undefined ? null : tone(score);
            return (
              <button key={exit.id} type="button" onClick={() => onDetails(exit.id)} className="card-ring flex flex-col gap-2 rounded-[24px] bg-white p-4 text-left">
                <span className="font-code text-[12px] text-muted">// 0{i + 2}</span>
                {score === undefined ? (
                  <span className="flex h-10 items-center"><GeminiSpark size={34} /></span>
                ) : (
                  <span className="text-[40px] font-black leading-none tracking-[-1.5px]" style={{ color: exitTone?.text }}>{score}</span>
                )}
                <span className="text-[15px] font-bold leading-tight">{exit.stationName} · {shortExit(exit.exitLabel)}</span>
                <span className="text-[12px] text-muted">{exitTone ? `${exitTone.word}${audited ? '' : ' · estimate'}` : 'Not open yet'}{here ? ` · ${formatDistance(metres(here, exit))}` : ''}</span>
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}
