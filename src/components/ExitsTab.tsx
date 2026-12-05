import { useState } from 'react';
import { ALERT_HOURS, ALERT_KINDS, alternativeExit, type AlertKind, type StationAlert } from '../data/alerts';
import { AFFECTED_GROUPS } from '../data/analysis';
import { relativeDay, timeAgo } from '../data/mobile';
import { METRO_STATIONS, shortExit, type AuditReportItem, type MetroStationExit } from '../data/stations';
import { BackIcon, GeminiNote, VideoIcon, tone } from './icons';
import { ScoreRing } from './ScoreRing';
import { exitScore } from '../data/score';

interface ExitsTabProps {
  selectedStationId: string;
  stations: MetroStationExit[];
  reports: AuditReportItem[];
  /** Live access alerts for every exit. */
  alerts: StationAlert[];
  onReportAlert: (exitId: string, kind: AlertKind, note: string) => Promise<void>;
  onAlertVote: (id: string, vote: 'still' | 'working') => void;
  onSelectStation: (id: string) => void;
  onBack: () => void;
  onAudit: (id: string) => void;
  onReport: (id: string) => void;
}

const GROUPS = ['Wheelchair', 'Elderly', 'Pram', 'Low vision'];

function Sparkline({ points, color }: { points: number[]; color: string }) {
  const lo = Math.min(...points) - 4;
  const hi = Math.max(...points) + 4;
  const step = 112 / Math.max(1, points.length - 1);
  const coords = points.map((v, i) => `${4 + i * step},${(48 - ((v - lo) / (hi - lo)) * 44).toFixed(1)}`).join(' ');
  return (
    <svg width="120" height="52" viewBox="0 0 120 52" aria-hidden="true">
      <polyline points={coords} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const ALERT_RED = { bg: '#FCE8E6', text: '#B3261E', dot: '#EA4335' };

/** Lifts, escalators and gates: live commuter alerts for one exit, plus where to go instead. */
function AccessCard({ exit, alerts, alternative, onSelectStation, onReportAlert, onAlertVote }: {
  exit: MetroStationExit;
  alerts: StationAlert[];
  alternative?: MetroStationExit;
  onSelectStation: (id: string) => void;
  onReportAlert: ExitsTabProps['onReportAlert'];
  onAlertVote: ExitsTabProps['onAlertVote'];
}) {
  const [form, setForm] = useState(false);
  const [kind, setKind] = useState<AlertKind>('lift');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit() {
    setBusy(true);
    setError('');
    try {
      await onReportAlert(exit.id, kind, note);
      setForm(false);
      setNote('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not post the alert.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card-ring flex flex-col gap-3 rounded-[32px] bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-code text-[13px] text-muted">// lifts, escalators, gates</span>
        {!alerts.length && <span className="rounded-full bg-[#E6F4EA] px-2.5 py-1 text-[12px] font-semibold text-[#146C2E]">No reports</span>}
      </div>

      {alerts.map((a) => (
        <div key={a.id} className="flex flex-col gap-2 rounded-2xl p-3.5" style={{ background: ALERT_RED.bg }}>
          <span className="flex items-center gap-2 text-[15px] font-bold" style={{ color: ALERT_RED.text }}>
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: ALERT_RED.dot }} /> {ALERT_KINDS[a.kind]}
          </span>
          {a.note && <p className="text-[13px] leading-[1.4]">{a.note}</p>}
          <span className="text-[12px] text-muted">
            {a.mine ? 'You' : a.authorName} reported {timeAgo(a.createdAt)}{a.stillOut ? ` · ${a.stillOut} more say still out` : ''}
          </span>
          <div className="flex gap-2">
            <button type="button" onClick={() => onAlertVote(a.id, 'still')} className="h-9 flex-1 rounded-full bg-white text-[13px] font-semibold text-ink">Still out</button>
            <button type="button" onClick={() => onAlertVote(a.id, 'working')} className="h-9 flex-1 rounded-full bg-white text-[13px] font-semibold text-[#146C2E]">Working now</button>
          </div>
        </div>
      ))}

      {alternative && (
        <button type="button" onClick={() => onSelectStation(alternative.id)} className="flex items-center justify-between gap-2 rounded-2xl bg-[#E8F0FE] px-3.5 py-3 text-left">
          <span className="text-[14px] font-semibold text-primary">Use {alternative.exitLabel.split(' · ')[0]} instead: no faults reported there</span>
          <span aria-hidden="true" className="text-primary">›</span>
        </button>
      )}
      {alerts.length > 0 && !alternative && <p className="text-[12px] text-muted">No other exit at this station is known to be clear. Call Maha Metro on 1800 270 5501 before you travel.</p>}

      {form ? (
        <div className="flex flex-col gap-2.5">
          <div role="radiogroup" aria-label="What is wrong" className="flex flex-wrap gap-2">
            {(Object.keys(ALERT_KINDS) as AlertKind[]).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={kind === k}
                onClick={() => setKind(k)}
                className={`h-10 rounded-xl border px-3.5 text-[14px] font-medium ${kind === k ? 'border-selected bg-selected text-[#001D35]' : 'border-outline bg-white text-muted'}`}
              >
                {ALERT_KINDS[k]}
              </button>
            ))}
          </div>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={140}
            placeholder="Optional: e.g. platform 2 lift, barricaded"
            aria-label="Details"
            className="h-11 rounded-xl border border-outline px-3.5 text-[14px] outline-none focus:border-primary"
          />
          {error && <p role="alert" className="text-[12px] text-[#B3261E]">{error}</p>}
          <p className="text-[12px] text-muted">Shows to everyone for {ALERT_HOURS} hours, longer if others confirm it.</p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setForm(false)} className="h-11 rounded-full border border-outline px-4 text-[14px] font-semibold text-primary">Cancel</button>
            <button type="button" onClick={() => void submit()} disabled={busy} className="h-11 flex-1 rounded-full bg-primary text-[14px] font-semibold text-white disabled:opacity-60">{busy ? 'Posting…' : 'Post alert'}</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setForm(true)} className="self-start py-1 text-[14px] font-semibold text-primary">Report a lift, escalator or gate problem</button>
      )}
    </section>
  );
}

export function ExitsTab({ selectedStationId, stations, reports, alerts, onReportAlert, onAlertVote, onSelectStation, onBack, onAudit, onReport }: ExitsTabProps) {
  const exit = stations.find((s) => s.id === selectedStationId) ?? stations[0];
  const siblings = stations.filter((s) => s.stationName === exit.stationName).sort((a, b) => a.exitLabel.localeCompare(b.exitLabel));
  const lines = new Set(siblings.map((s) => s.line));
  const station = METRO_STATIONS.find((s) => s.name === exit.stationName);
  const exitReports = reports.filter((r) => r.stationId === exit.id); // newest first
  const exitAlerts = alerts.filter((a) => a.exitId === exit.id);
  const alternative = alternativeExit(exit.id, alerts, stations);
  const latest = exitReports[0];
  const audited = Boolean(latest);
  const live = exitScore(exit, reports, alerts);
  const score = live.score;
  const trend = exitReports.slice(0, 8).map((r) => r.walkabilityScore ?? 0).reverse();
  const open = latest ? (latest.hazards ?? []).filter((_, i) => !latest.fixedHazardIds?.includes(`${latest.id}-hazard-${i}`)) : [];
  // Per-group scores: the latest score minus the open hazards that affect each group.
  const groupScores = AFFECTED_GROUPS.map((g) => Math.max(5, (score ?? 0) - open.filter((h) => h.affects.includes(g)).reduce((n, h) => n + h.severity * 4, 0)));
  const stats = { audits: exitReports.length, open: open.length, fixed: exitReports.reduce((n, r) => n + (r.fixedHazardIds?.length ?? 0), 0) };
  const exitName = exit.exitLabel.split(' · ')[0];
  const t = score === null ? null : tone(score);
  const delta = trend[trend.length - 1] - trend[0];
  const auditLabel = /^exit /i.test(exitName) ? `Audit exit ${shortExit(exit.exitLabel)}` : `Audit ${exitName.toLowerCase()}`;

  return (
    <main className="flex flex-col gap-4 px-5 pb-[calc(var(--sab)+178px)] pt-[calc(var(--sat)+2px)]">
      <header className="flex flex-col gap-2 pt-2">
        <button type="button" onClick={onBack} aria-label="Back" className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full active:bg-white"><BackIcon /></button>
        <span className="font-code text-[13px] text-muted">// {(station?.lines.length ?? lines.size) > 1 ? 'interchange station' : exit.line.toLowerCase()} · {siblings.length} exit{siblings.length === 1 ? '' : 's'}</span>
        <h1 className="text-[40px] font-black leading-[1] tracking-[-1.5px]">{exit.stationName}</h1>
      </header>

      <div role="tablist" aria-label="Station exits" className="flex gap-1 rounded-3xl bg-hairline p-1">
        {siblings.map((s) => {
          const active = s.id === exit.id;
          return (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectStation(s.id)}
              className={`h-10 flex-1 truncate rounded-full px-2 text-[14px] font-semibold transition-colors ${active ? 'bg-white text-primary shadow-[0_1px_3px_rgba(31,31,31,.15)]' : 'text-muted'}`}
            >
              {s.exitLabel.split(' · ')[0]}
              {alerts.some((a) => a.exitId === s.id) && <span aria-label="has an access alert" className="ml-1 inline-block h-2 w-2 rounded-full align-middle" style={{ background: ALERT_RED.dot }} />}
            </button>
          );
        })}
      </div>

      <AccessCard key={exit.id} exit={exit} alerts={exitAlerts} alternative={alternative} onSelectStation={onSelectStation} onReportAlert={onReportAlert} onAlertVote={onAlertVote} />

      <section className="card-ring gemini-wash flex flex-col gap-4 rounded-[32px] p-5">
        <span className="font-code text-[13px] text-muted">// {exitName.toLowerCase()} score</span>
        {score === null ? (
          <span className="text-[30px] font-extrabold leading-[1.05] tracking-[-1px]">Not open yet.</span>
        ) : (
          <div className="flex items-center gap-4">
            <ScoreRing score={score} size={104} caption={audited ? 'live score' : 'estimate'} />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="self-start rounded-full px-3 py-1 text-[13px] font-semibold" style={{ background: t!.bg, color: t!.text }}>{t!.word}</span>
              <span className="text-[13px] leading-snug text-muted">
                {!audited ? 'From public station data. No one has audited this exit yet.' : trend.length > 1 ? `Footpath audits ${delta >= 0 ? 'up' : 'down'} ${Math.abs(delta)} over the last ${trend.length}` : `From 1 audit · ${relativeDay(latest?.recordedAt)}`}
              </span>
              {trend.length > 1 && <Sparkline points={trend} color="#4285F4" />}
            </div>
          </div>
        )}
        <details className="rounded-2xl bg-white/85 px-3.5 py-2.5 shadow-[0_0_0_1px_#e9eef6]">
          <summary className="cursor-pointer text-[13px] font-semibold text-primary">Why this score</summary>
          <ul className="mt-2 flex flex-col gap-1.5">
            {live.factors.map((f) => (
              <li key={f.label} className="flex justify-between gap-3 text-[13px]">
                <span className="text-muted">{f.label}</span>
                <span className="shrink-0 font-code font-semibold" style={{ color: f.points < 0 ? '#B3261E' : '#146C2E' }}>{f.points > 0 && f.label !== live.factors[0].label ? '+' : ''}{f.points}</span>
              </li>
            ))}
          </ul>
          {live.fixedHazards > 0 && <p className="mt-2 text-[12px] text-muted">{live.fixedHazards} fixed hazard{live.fixedHazards === 1 ? ' no longer counts' : 's no longer count'} against this exit.</p>}
          <p className="mt-2 text-[11px] leading-4 text-muted">Starting points use Maha Metro&apos;s published facilities for disabled passengers and each station&apos;s layout, age and interchanges. Commuter reports move it from there.</p>
        </details>
        {audited ? <GeminiNote>{latest?.summary}</GeminiNote> : (
          <GeminiNote>Record a 30-second walk from this {exitName.toLowerCase()} and Gemini will check it for wheelchair users, elderly people, prams and low vision.</GeminiNote>
        )}
      </section>

      {score !== null && (
        <section className="card-ring flex flex-col gap-3 rounded-[32px] bg-white p-5">
          <span className="font-code text-[13px] text-muted">// who can use this exit</span>
          {groupScores.map((value, i) => (
            <div key={GROUPS[i]} className="flex items-center gap-2.5">
              <span className="w-[92px] text-[13px] text-muted">{GROUPS[i]}</span>
              <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-hairline">
                <span className="block h-full rounded-full" style={{ width: `${value}%`, background: tone(value).ring }} />
              </span>
              <span className="w-7 text-right font-code text-[13px]">{value}</span>
            </div>
          ))}
        </section>
      )}

      {audited && (
        <div className="flex gap-2.5">
          {[
            { value: stats.audits, label: 'audits', color: '#4285F4' },
            { value: stats.open, label: 'open hazards', color: '#D96570' },
            { value: stats.fixed, label: 'fixed', color: '#9B72CB' },
          ].map((stat) => (
            <div key={stat.label} className="flex flex-1 flex-col gap-1 border-t-2 pt-2" style={{ borderColor: stat.color }}>
              <span className="text-[40px] font-black leading-none tracking-[-1.5px]">{stat.value}</span>
              <span className="text-[13px] font-medium text-muted">{stat.label}</span>
            </div>
          ))}
        </div>
      )}

      <div className="fixed inset-x-0 bottom-[calc(max(var(--sab),14px)+68px)] z-30 flex gap-2.5 bg-gradient-to-t from-surface from-60% to-transparent px-5 pb-3 pt-6">
        <button type="button" onClick={() => onAudit(exit.id)} className="flex h-[52px] flex-1 items-center justify-center gap-2 rounded-full bg-primary text-[15px] font-semibold text-white active:bg-[#0842a0]"><VideoIcon size={18} /> {auditLabel}</button>
        <button type="button" onClick={() => onReport(exit.id)} className="h-[52px] rounded-full border border-outline bg-white px-[18px] text-[15px] font-semibold text-primary">Report</button>
      </div>
    </main>
  );
}
