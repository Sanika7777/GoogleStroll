import { useEffect, useMemo, useState } from 'react';
import { ALERT_KINDS, type AlertKind } from '../data/alerts';
import { AFFECTED_GROUP_LABELS, type AffectedGroup } from '../data/analysis';
import { relativeDay } from '../data/mobile';
import { GoogleSpark, severity, tone } from './icons';

interface DashboardExit {
  exitId: string;
  station: string;
  exit: string;
  line: string;
  lat: number;
  lng: number;
  score: number | null;
  audits: number;
  lastAudit: string;
  authority: 'PMC' | 'Maha Metro';
  emailedAt: string | null;
  repliedAt: string | null;
  fixed: number;
  priority: number;
  open: Array<{ type: string; severity: number; affects: AffectedGroup[]; confirmations: number; description: string }>;
}

interface DashboardData {
  generatedAt: string;
  exits: DashboardExit[];
  alerts: Array<{ station: string; exit: string; kind: AlertKind; note: string; since: string; stillOut: number }>;
}

const csvCell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

/** One row per open hazard, so it drops straight into a work-order sheet. */
function downloadCsv(exits: DashboardExit[]) {
  const header = ['Priority rank', 'Station', 'Exit', 'Line', 'Authority', 'Stroll score', 'Hazard', 'Severity (1-5)', 'Confirmations', 'Affects', 'Description', 'Last audit', 'Complaint emailed', 'Latitude', 'Longitude'];
  const rows = exits.flatMap((e, rank) =>
    e.open.map((h) => [rank + 1, e.station, e.exit, e.line, e.authority, e.score, h.type, h.severity, h.confirmations, h.affects.map((a) => AFFECTED_GROUP_LABELS[a]).join('; '), h.description, e.lastAudit.slice(0, 10), e.emailedAt?.slice(0, 10) ?? '', e.lat, e.lng]),
  );
  const csv = [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `stroll-open-hazards-${new Date().toISOString().slice(0, 10)}.csv` });
  a.click();
  URL.revokeObjectURL(url);
}

export function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');
  const [authority, setAuthority] = useState<'all' | 'PMC' | 'Maha Metro'>('all');

  useEffect(() => {
    fetch('/api/dashboard').then((r) => (r.ok ? r.json() : Promise.reject())).then(setData).catch(() => setError('Could not load the dashboard. Please refresh.'));
  }, []);

  const exits = useMemo(() => (data?.exits ?? []).filter((e) => authority === 'all' || e.authority === authority), [data, authority]);
  const openCount = exits.reduce((n, e) => n + e.open.length, 0);
  const severe = exits.reduce((n, e) => n + e.open.filter((h) => h.severity >= 4).length, 0);
  const fixed = exits.reduce((n, e) => n + e.fixed, 0);
  const unanswered = exits.filter((e) => e.emailedAt && !e.repliedAt && e.open.length).length;

  return (
    <main className="mx-auto flex min-h-dvh max-w-6xl flex-col gap-6 bg-surface px-4 py-8 text-ink sm:px-8">
      <header className="flex flex-wrap items-center gap-3">
        <GoogleSpark size={28} />
        <div className="flex flex-col">
          <span className="text-[22px] font-black tracking-[-0.5px]">Stroll for PMC and Maha Metro</span>
          <span className="text-[13px] text-muted">Footpath hazards outside Pune Metro exits, found by commuters and Gemini. Updated every minute.</span>
        </div>
        <div className="ml-auto flex gap-1 rounded-full bg-hairline p-1" role="radiogroup" aria-label="Authority">
          {(['all', 'PMC', 'Maha Metro'] as const).map((a) => (
            <button key={a} type="button" role="radio" aria-checked={authority === a} onClick={() => setAuthority(a)} className={`h-9 rounded-full px-4 text-[13px] font-semibold ${authority === a ? 'bg-white text-primary shadow-[0_1px_3px_rgba(31,31,31,.15)]' : 'text-muted'}`}>
              {a === 'all' ? 'All' : a}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => downloadCsv(exits)} disabled={!openCount} className="h-10 rounded-full bg-primary px-5 text-[14px] font-semibold text-white disabled:opacity-50">Download CSV</button>
      </header>

      {error && <p role="alert" className="rounded-2xl bg-[#FCE8E6] px-4 py-3 text-[14px] text-[#B3261E]">{error}</p>}
      {!data && !error && <div className="shimmer h-40 rounded-3xl" />}

      {data && (
        <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Open hazards', openCount],
              ['Severe (4-5)', severe],
              ['Emailed, no reply yet', unanswered],
              ['Fixed so far', fixed],
            ].map(([label, value]) => (
              <div key={label} className="flex flex-col gap-1 rounded-3xl bg-white p-4 shadow-[0_0_0_1px_#e9eef6]">
                <span className="text-[34px] font-black leading-none tracking-[-1px]">{value}</span>
                <span className="text-[13px] text-muted">{label}</span>
              </div>
            ))}
          </section>

          {data.alerts.length > 0 && (
            <section className="flex flex-col gap-2 rounded-3xl bg-[#FCE8E6] p-5">
              <h2 className="text-[15px] font-bold text-[#B3261E]">Live lift, escalator and gate alerts</h2>
              {data.alerts.map((a, i) => (
                <p key={i} className="text-[14px]"><span className="font-semibold">{a.station}, {a.exit}:</span> {ALERT_KINDS[a.kind]}{a.note ? `, ${a.note}` : ''} <span className="text-muted">(since {relativeDay(a.since)}{a.stillOut ? `, ${a.stillOut} confirmations` : ''})</span></p>
              ))}
            </section>
          )}

          <section className="overflow-x-auto rounded-3xl bg-white p-5 shadow-[0_0_0_1px_#e9eef6]">
            <h2 className="mb-1 text-[15px] font-semibold">Exits ranked by priority</h2>
            <p className="mb-3 text-[12px] text-muted">Priority = sum of open hazard severity, multiplied up by independent "still broken" confirmations (max 3 each).</p>
            {exits.length === 0 ? <p className="text-[14px] text-muted">No audited exits yet.</p> : (
              <table className="w-full min-w-[760px] text-left text-[13px]">
                <thead className="text-muted">
                  <tr><th className="py-2 font-semibold">#</th><th className="font-semibold">Exit</th><th className="font-semibold">Score</th><th className="font-semibold">Open hazards</th><th className="font-semibold">Authority</th><th className="font-semibold">Complaint</th><th className="text-right font-semibold">Priority</th></tr>
                </thead>
                <tbody>
                  {exits.map((e, i) => (
                    <tr key={e.exitId} className="border-t border-hairline align-top">
                      <td className="py-3 font-code">{i + 1}</td>
                      <td className="py-3">
                        <a href={`https://www.google.com/maps/search/?api=1&query=${e.lat},${e.lng}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary">{e.station}</a>
                        <div className="text-muted">{e.exit} · {e.line}</div>
                        <div className="text-[12px] text-muted">{e.audits} audit{e.audits === 1 ? '' : 's'}, last {relativeDay(e.lastAudit)}</div>
                      </td>
                      <td className="py-3">{e.score === null ? '-' : <span className="rounded-full px-2.5 py-1 font-semibold" style={{ background: tone(e.score).bg, color: tone(e.score).text }}>{e.score}</span>}</td>
                      <td className="py-3">
                        {e.open.length === 0 ? <span className="text-[#146C2E]">All fixed</span> : (
                          <ul className="flex flex-col gap-1">
                            {e.open.map((h, j) => (
                              <li key={j}><span className="font-semibold" style={{ color: severity(h.severity).text }}>{severity(h.severity).word}</span> {h.type}{h.confirmations ? <span className="text-muted"> · {h.confirmations} confirm</span> : ''}</li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td className="py-3">{e.authority}</td>
                      <td className="py-3">{e.repliedAt ? `Replied ${relativeDay(e.repliedAt)}` : e.emailedAt ? `Emailed ${relativeDay(e.emailedAt)}` : 'Not emailed'}</td>
                      <td className="py-3 text-right font-code font-semibold">{e.priority}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
          <p className="text-[12px] text-muted">No personal data is shown. Scores start from Maha Metro&apos;s published accessibility facilities and station data, then move with commuter reports. Hazards are found by Gemini in 30-second commuter videos and reviewed by the commuter before posting.</p>
        </>
      )}
    </main>
  );
}
