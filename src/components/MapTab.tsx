import { ArrowRight, MapPin } from 'lucide-react';
import { useState } from 'react';
import {
  PUNE_METRO_EXITS,
  type MetroLine,
  type MetroStationExit,
} from '../data/stations';

interface MapTabProps {
  selectedStationId: string;
  onSelectStation: (stationId: string) => void;
  onAuditStation: (stationId: string) => void;
}

type LineFilter = 'All' | MetroLine;

const LINE_FILTERS: LineFilter[] = ['All', 'Purple Line', 'Aqua Line'];

export function MapTab({
  selectedStationId,
  onSelectStation,
  onAuditStation,
}: MapTabProps) {
  const [lineFilter, setLineFilter] = useState<LineFilter>('All');

  const visibleStations = PUNE_METRO_EXITS.filter((station) =>
    lineFilter === 'All' ? true : station.line === lineFilter,
  );

  const activeStation: MetroStationExit =
    visibleStations.find((s) => s.id === selectedStationId) ??
    visibleStations[0] ??
    PUNE_METRO_EXITS[0];

  return (
    <div className="space-y-5">
      <section className="space-y-1">
        <p className="text-xs font-semibold text-teal-700">Pune Metro Network</p>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 text-balance">
          Station Exit Map
        </h1>
        <p className="text-sm leading-relaxed text-slate-600">
          Tap a station pin to inspect exit details and start an audit.
        </p>
      </section>

      <div
        role="group"
        aria-label="Filter Pune Metro lines"
        className="grid grid-cols-3 gap-1.5 rounded-xl border border-teal-900/10 bg-white p-1"
      >
        {LINE_FILTERS.map((line) => {
          const isSelected = lineFilter === line;
          return (
            <button
              key={line}
              type="button"
              onClick={() => setLineFilter(line)}
              aria-pressed={isSelected}
              className={`min-h-[44px] whitespace-nowrap rounded-lg px-2 text-xs font-semibold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-teal-700 ${
                isSelected
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 active:bg-teal-50'
              }`}
            >
              {line === 'All' ? 'All Lines' : line}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        <div className="rounded-2xl border border-teal-900/10 bg-white p-3 sm:p-4 lg:col-span-7">
          <div className="relative h-72 w-full overflow-hidden rounded-xl border border-teal-900/10 bg-[#eef7f6] sm:h-80">
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="absolute inset-0 h-full w-full"
            >
              <defs>
                <pattern
                  id="pune-grid"
                  width="12.5"
                  height="12.5"
                  patternUnits="userSpaceOnUse"
                >
                  <path
                    d="M 12.5 0 L 0 0 0 12.5"
                    fill="none"
                    stroke="rgba(15, 118, 110, 0.08)"
                    strokeWidth="0.4"
                  />
                </pattern>
              </defs>
              <rect width="100" height="100" fill="url(#pune-grid)" />

              {(lineFilter === 'All' || lineFilter === 'Purple Line') && (
                <path
                  d="M 48 14 L 48 38 L 54 50 L 52 84"
                  fill="none"
                  stroke="#0f766e"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              )}

              {(lineFilter === 'All' || lineFilter === 'Aqua Line') && (
                <path
                  d="M 10 64 L 34 56 L 54 50 L 86 38"
                  fill="none"
                  stroke="#14b8a6"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
              )}
            </svg>

            {visibleStations.map((station) => {
              const isSelected = station.id === activeStation.id;
              return (
                <button
                  key={station.id}
                  type="button"
                  onClick={() => onSelectStation(station.id)}
                  aria-label={`${station.stationName} ${station.exitLabel}`}
                  aria-pressed={isSelected}
                  style={{
                    left: `${station.corridorX}%`,
                    top: `${station.corridorY}%`,
                  }}
                  className="absolute flex min-h-[48px] min-w-[48px] -translate-x-1/2 -translate-y-1/2 flex-col items-center justify-center focus-visible:outline-2 focus-visible:outline-teal-800"
                >
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full border-2 transition-transform duration-150 ${
                      isSelected
                        ? 'scale-110 border-white bg-teal-700 text-white shadow-md'
                        : 'border-teal-700 bg-white text-teal-700'
                    }`}
                  >
                    <MapPin size={14} aria-hidden="true" />
                  </span>
                  <span
                    className={`mt-1 whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                      isSelected
                        ? 'bg-teal-900 text-white'
                        : 'bg-white/95 text-slate-800'
                    }`}
                  >
                    {station.stationName}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
            <span>Placeholder Corridor Schematic</span>
            <span>{visibleStations.length} exits shown</span>
          </div>
        </div>

        <div className="space-y-3 lg:col-span-5">
          <div className="rounded-2xl border border-teal-900/10 bg-white p-4 sm:p-5">
            <p className="text-xs font-semibold text-teal-700">
              Selected Station Exit
            </p>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-900">
              {activeStation.stationName}
            </h2>
            <p className="mt-0.5 text-sm font-medium text-slate-700">
              {activeStation.exitLabel}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {activeStation.line} · {activeStation.neighborhood}
            </p>

            <button
              type="button"
              onClick={() => onAuditStation(activeStation.id)}
              className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-teal-700 px-4 text-sm font-semibold text-white transition-transform duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-700"
            >
              <span>Audit This Exit</span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          </div>

          <div className="rounded-2xl border border-teal-900/10 bg-white p-2">
            {visibleStations.map((station, index) => {
              const isSelected = station.id === activeStation.id;
              return (
                <button
                  key={station.id}
                  type="button"
                  onClick={() => onSelectStation(station.id)}
                  className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors duration-150 ${
                    index > 0 ? 'border-t border-slate-100' : ''
                  } ${isSelected ? 'bg-teal-50/80' : 'active:bg-slate-50'}`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {station.stationName}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {station.exitLabel} · {station.line}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-teal-700">
                    {isSelected ? 'Selected' : 'View'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
