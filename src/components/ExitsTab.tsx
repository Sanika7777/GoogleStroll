import { AFFECTED_GROUPS } from '../data/analysis';
import { EXIT_SNAPSHOTS, relativeDay, snapshotFor } from '../data/mobile';
import { METRO_STATIONS, shortExit, type AuditReportItem, type MetroStationExit } from '../data/stations';
import { BackIcon, GeminiNote, tone } from './icons';

interface ExitsTabProps {
  selectedStationId: string;
  stations: MetroStationExit[];
  reports: AuditReportItem[];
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

export function ExitsTab({ selectedStationId, stations, reports, onSelectStation, onBack, onAudit, onReport }: ExitsTabProps) {
  const exit = stations.find((s) => s.id === selectedStationId) ?? stations[0];
  const siblings = stations.filter((s) => s.stationName === exit.stationName).sort((a, b) => a.exitLabel.localeCompare(b.exitLabel));
  const lines = new Set(siblings.map((s) => s.line));
  const station = METRO_STATIONS.find((s) => s.name === exit.stationName);
  const snap = snapshotFor(exit.id);
  const hasSnap = EXIT_SNAPSHOTS.some((s) => s.id === exit.id);
  // Your own audit wins; for exits without a scorecard, fall back to sample community reports.
  const latest = reports.find((r) => r.stationId === exit.id && (!r.isDemo || !hasSnap));
  const audited = hasSnap || Boolean(latest);
  const score = latest?.walkabilityScore ?? snap.walkabilityScore;
  const open = latest ? (latest.hazards ?? []).filter((_, i) => !latest.fixedHazardIds?.includes(`${latest.id}-hazard-${i}`)) : [];
  // Without history, derive per-group scores from the open hazards that affect each group.
  const groupScores = hasSnap ? snap.groupScores : AFFECTED_GROUPS.map((g) => Math.max(5, score - open.filter((h) => h.affects.includes(g)).reduce((n, h) => n + h.severity * 4, 0)));
  const stats = hasSnap
    ? { audits: snap.audits, open: snap.openHazards, fixed: snap.fixed }
    : { audits: latest ? 1 : 0, open: open.length, fixed: latest?.fixedHazardIds?.length ?? 0 };
  const exitName = exit.exitLabel.split(' · ')[0];
  const t = tone(score);
  const scoreColor = score >= 70 ? '#146C2E' : score >= 40 ? '#B06000' : '#B3261E';
  const delta = snap.trend[snap.trend.length - 1] - snap.trend[0];
  const auditLabel = /^exit /i.test(exitName) ? `Audit exit ${shortExit(exit.exitLabel)}` : `Audit ${exitName.toLowerCase()}`;

  return (
    <main className="flex flex-col gap-3.5 px-5 pb-[calc(var(--sab)+178px)] pt-[calc(var(--sat)+2px)]">
      <header className="flex items-center gap-2 pt-2">
        <button type="button" onClick={onBack} aria-label="Back" className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full active:bg-white"><BackIcon /></button>
        <div className="flex flex-col">
          <h1 className="text-[22px] font-semibold leading-7 tracking-[-0.3px]">{exit.stationName}</h1>
          <span className="text-[13px] text-muted">{(station?.lines.length ?? lines.size) > 1 ? 'Interchange station' : exit.line} · {siblings.length} exit{siblings.length === 1 ? '' : 's'}</span>
        </div>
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
            </button>
          );
        })}
      </div>

      {!audited && (
        <section className="flex flex-col gap-3 rounded-[28px] bg-white p-[18px]">
          <span className="text-[12px] font-semibold uppercase tracking-[0.4px] text-muted">{exitName} score</span>
          <span className="text-[28px] font-semibold leading-8">No audits yet</span>
          <GeminiNote>Record a 30-second walk from this {exitName.toLowerCase()} and Gemini will score it for wheelchair users, elderly people, prams and low vision.</GeminiNote>
        </section>
      )}

      {audited && <>
      <section className="flex flex-col gap-3 rounded-[28px] bg-white p-[18px]">
        <div className="flex items-end justify-between">
          <div className="flex flex-col gap-0.5">
            <span className="text-[12px] font-semibold uppercase tracking-[0.4px] text-muted">{exitName} score</span>
            <span className="flex items-baseline gap-1.5">
              <span className="text-[48px] font-bold leading-none" style={{ color: scoreColor }}>{score}</span>
              <span className="text-[15px] text-muted">/100 · {t.word}</span>
            </span>
            <span className="text-[13px] text-muted">{hasSnap ? `${delta >= 0 ? '▲' : '▼'} ${Math.abs(delta)} in 8 weeks` : `From ${stats.audits} audit · ${relativeDay(latest?.recordedAt)}`}</span>
          </div>
          {hasSnap && <Sparkline points={snap.trend} color={scoreColor} />}
        </div>
        <GeminiNote>{latest?.summary ?? snap.summary}</GeminiNote>
      </section>

      <section className="flex flex-col gap-3 rounded-3xl bg-white px-[18px] py-4">
        <h2 className="text-[16px] font-semibold">Who can use this exit</h2>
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

      <div className="flex gap-2.5">
        {[
          { value: stats.audits, label: 'audits', color: '#1F1F1F' },
          { value: stats.open, label: 'open hazards', color: '#B3261E' },
          { value: stats.fixed, label: 'fixed', color: '#146C2E' },
        ].map((stat) => (
          <div key={stat.label} className="flex flex-1 flex-col gap-0.5 rounded-[20px] bg-white px-3.5 py-3">
            <span className="text-[22px] font-bold leading-7" style={{ color: stat.color }}>{stat.value}</span>
            <span className="text-[12px] text-muted">{stat.label}</span>
          </div>
        ))}
      </div>

      </>}

      <div className="fixed inset-x-0 bottom-[calc(max(var(--sab),14px)+68px)] z-30 flex gap-2.5 bg-gradient-to-t from-surface from-60% to-transparent px-5 pb-3 pt-6">
        <button type="button" onClick={() => onAudit(exit.id)} className="h-[52px] flex-1 rounded-full bg-primary text-[15px] font-semibold text-white active:bg-[#0842a0]">{auditLabel}</button>
        <button type="button" onClick={() => onReport(exit.id)} className="h-[52px] rounded-full border border-outline bg-white px-[18px] text-[15px] font-semibold text-primary">Report</button>
      </div>
    </main>
  );
}
