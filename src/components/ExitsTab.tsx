import { ArrowLeft, ChevronRight, Sparkles } from 'lucide-react';
import type { MetroStationExit } from '../data/stations';
import { EXIT_SNAPSHOTS, scoreTone } from '../data/mobile';
import { ScoreRing } from './ScoreRing';

interface ExitsTabProps {
  selectedStationId: string;
  stations: MetroStationExit[];
  onSelectStation: (id: string) => void;
  onBack: () => void;
  onAudit: (id: string) => void;
  onReport: (id: string) => void;
}

export function ExitsTab({ selectedStationId, stations, onSelectStation, onBack, onAudit, onReport }: ExitsTabProps) {
  const selectedStation = stations.find((station) => station.id === selectedStationId) ?? stations[0];
  const exitOptions = selectedStation?.stationName === 'Civil Court'
    ? stations.filter((station) => station.stationName === 'Civil Court').sort((a, b) => a.exitLabel.localeCompare(b.exitLabel))
    : selectedStation ? [selectedStation] : [];
  const selectedExitIndex = Math.max(0, exitOptions.findIndex((station) => station.id === selectedStationId));
  const exit = exitOptions[selectedExitIndex];
  const snapshot = EXIT_SNAPSHOTS.find((item) => item.id === exit?.id);
  const score = snapshot ?? {
    id: exit?.id ?? 'sample-exit',
    stationName: exit?.stationName ?? 'Pune Metro',
    exitLabel: exit?.exitLabel ?? 'Metro exit',
    line: exit?.line ?? 'Purple Line',
    neighborhood: exit?.neighborhood ?? 'Pune',
    walkabilityScore: 58,
    openHazards: 0,
    wheelchairScore: 55,
    elderlyScore: 58,
    pramScore: 56,
    lowVisionScore: 61,
    distanceMeters: 0,
  };
  const tone = scoreTone(score.walkabilityScore);
  const accessibility = [
    { label: 'Wheelchair', value: score.wheelchairScore },
    { label: 'Elderly', value: score.elderlyScore },
    { label: 'Pram', value: score.pramScore },
    { label: 'Low vision', value: score.lowVisionScore },
  ];

  return (
    <div className="mx-auto max-w-[560px] space-y-4 pb-3">
      <div className="flex items-center gap-3 px-1 pt-1">
        <button type="button" onClick={onBack} className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#444746] active:bg-[#eef2f8]" aria-label="Back">
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <div>
          <p className="text-xs font-medium text-[#5f6368]">Station and exit</p>
          <h1 className="text-xl font-semibold text-[#1f1f1f]">{selectedStation?.stationName ?? 'Pune Metro'}</h1>
        </div>
        <p className="px-1 text-[11px] text-[#747775]">Sample exit details and scores · not verified community measurements.</p>
      </div>

      <section className="rounded-[26px] border border-[#e2e7ef] bg-white p-4">
        {selectedStation?.stationName === 'Civil Court' ? (
          <div className="flex gap-2">
            {exitOptions.map((option, index) => {
              const active = index === selectedExitIndex;
              const label = option.exitLabel.replace('Exit ', '');
              return <button key={option.id} type="button" onClick={() => onSelectStation(option.id)} aria-pressed={active} className={`min-h-11 flex-1 rounded-full text-sm font-semibold ${active ? 'bg-[#0b57d0] text-white' : 'bg-[#f1f3f4] text-[#444746] active:bg-[#e8eaed]'}`}>Exit {label}</button>;
            })}
          </div>
        ) : (
          <p className="rounded-full bg-[#e8f0fe] px-4 py-2 text-center text-sm font-semibold text-[#174ea6]">{selectedStation?.exitLabel ?? 'Select a metro exit'}</p>
        )}
        <div className="mt-5 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#5f6368]">Walkability score</p>
            <p className="mt-2 inline-flex rounded-full px-3 py-1 text-xs font-semibold" style={{ backgroundColor: tone.surface, color: tone.color }}>{tone.label}</p>
          </div>
          <ScoreRing score={score.walkabilityScore} size={92} />
        </div>
        <div className="mt-4 rounded-2xl bg-[#f7f9fc] p-3">
          <div className="flex items-center justify-between text-xs text-[#5f6368]">
            <span>Score trend · sample reports</span>
            <span className="font-code">42 → {score.walkabilityScore}</span>
          </div>
          <svg viewBox="0 0 240 48" className="mt-2 h-12 w-full" role="img" aria-label="Illustrative score trend">
            <path d="M4 37 C35 34 44 31 68 33 S107 20 130 25 S170 15 190 18 S218 9 236 11" fill="none" stroke="#0b57d0" strokeWidth="3" strokeLinecap="round" />
            <circle cx="236" cy="11" r="4" fill="#0b57d0" />
          </svg>
        </div>
      </section>

      <section className="gemini-tint rounded-[24px] p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#5b4b8a]"><Sparkles size={17} aria-hidden="true" /> Gemini-style demo summary</div>
        <p className="mt-2 text-sm leading-5 text-[#3d3a48]">This sample exit has {score.openHazards} open hazard{score.openHazards === 1 ? '' : 's'}. Check curb transitions and keep the pedestrian route clear. This is sample text, not an AI analysis.</p>
      </section>

      <section className="rounded-[24px] border border-[#e2e7ef] bg-white p-4">
        <h2 className="text-base font-semibold text-[#1f1f1f]">Accessibility scores</h2>
        <div className="mt-3 space-y-3">
          {accessibility.map(({ label, value }) => (
            <div key={label}>
              <div className="mb-1 flex justify-between text-xs text-[#444746]"><span>{label}</span><span className="font-code font-semibold">{value}</span></div>
              <div className="h-2 overflow-hidden rounded-full bg-[#e8eaed]"><div className="h-full rounded-full bg-[#4285f4]" style={{ width: `${value}%` }} /></div>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-3 gap-2">
        {[
          { label: 'Total audits', value: '12' },
          { label: 'Open hazards', value: String(score.openHazards) },
          { label: 'Fixed hazards', value: '4' },
        ].map((stat) => (
          <div key={stat.label} className="rounded-2xl bg-white p-3 text-center">
            <p className="font-code text-xl font-semibold text-[#1f1f1f]">{stat.value}</p>
            <p className="mt-1 text-[10px] leading-tight text-[#5f6368]">{stat.label}</p>
          </div>
        ))}
      </div>

      <div className="sticky bottom-[84px] grid grid-cols-2 gap-2 rounded-[24px] border border-[#e2e7ef] bg-white/95 p-3 shadow-[0_-4px_18px_rgba(31,41,55,.08)] backdrop-blur">
        <button type="button" onClick={() => exit && onAudit(exit.id)} disabled={!exit} className="min-h-12 rounded-full bg-[#0b57d0] px-3 text-sm font-semibold text-white active:bg-[#0842a0] disabled:opacity-50">Audit exit</button>
        <button type="button" onClick={() => exit && onReport(exit.id)} disabled={!exit} className="min-h-12 rounded-full border border-[#c4c7c5] px-3 text-sm font-semibold text-[#1f1f1f] active:bg-[#f4f6f9] disabled:opacity-50">Report</button>
      </div>
    </div>
  );
}
