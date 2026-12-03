import { Check, Crosshair, MapPin, Search, Sparkles, TriangleAlert } from 'lucide-react';
import { useMemo, useState } from 'react';
import { formatAffectedGroups } from '../data/analysis';
import type { AffectedGroup } from '../data/analysis';
import type { MappedHazard, MetroStationExit } from '../data/stations';

interface MapTabProps {
  stations: MetroStationExit[];
  hazards: MappedHazard[];
  selectedStationId: string;
  preferences: string[];
  onSelectStation: (stationId: string) => void;
  onAuditStation: (stationId: string) => void;
  onOpenExit: (stationId: string) => void;
  onMarkFixed: (hazardId: string) => void;
  onConfirmHazard: (hazardId: string) => void;
}

type SeverityFilter = 'all' | 'critical' | 'moderate' | 'low';
type GroupFilter = 'all' | AffectedGroup;

const GROUP_FILTERS: Array<{ id: GroupFilter; label: string }> = [
  { id: 'all', label: 'All hazards' },
  { id: 'wheelchair', label: 'Wheelchair' },
  { id: 'elderly', label: 'Elderly' },
  { id: 'pram', label: 'Pram' },
];

function markerStyle(severity: number, fixed: boolean) {
  if (fixed) return 'bg-[#34a853] text-white ring-[#d8f0dc]';
  if (severity >= 4) return 'bg-[#ea4335] text-white ring-[#fce8e6]';
  if (severity === 3) return 'bg-[#fbbc04] text-[#3c2f00] ring-[#fff4ce]';
  return 'bg-[#4285f4] text-white ring-[#d3e3fd]';
}

const SCHEMATIC_POSITIONS = [
  { left: 50, top: 49 },
  { left: 31, top: 24 },
  { left: 71, top: 35 },
  { left: 54, top: 71 },
  { left: 82, top: 62 },
  { left: 19, top: 64 },
  { left: 33, top: 43 },
  { left: 79, top: 22 },
];

function markerPosition(index: number) {
  return SCHEMATIC_POSITIONS[index % SCHEMATIC_POSITIONS.length];
}

export function MapTab({
  stations,
  hazards,
  selectedStationId,
  preferences,
  onSelectStation,
  onAuditStation,
  onOpenExit,
  onMarkFixed,
  onConfirmHazard,
}: MapTabProps) {
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('all');
  const [groupFilter, setGroupFilter] = useState<GroupFilter>('all');
  const [stationFilter, setStationFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedHazardId, setSelectedHazardId] = useState<string | null>(null);
  const [showAssistant, setShowAssistant] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [confirmedHazards, setConfirmedHazards] = useState<string[]>([]);
  const uniqueStations = useMemo(
    () => Array.from(new Map(stations.map((station) => [station.stationName, station])).values()),
    [stations],
  );

  const visibleHazards = useMemo(() => hazards.filter((hazard) => {
    const stationMatches = stationFilter === 'all' || hazard.stationId === stationFilter;
    const searchMatches = `${hazard.stationName} ${hazard.exitLabel} ${hazard.type}`.toLowerCase().includes(search.trim().toLowerCase());
    const severityMatches =
      severityFilter === 'all' ||
      (severityFilter === 'critical' && hazard.severity >= 4) ||
      (severityFilter === 'moderate' && hazard.severity === 3) ||
      (severityFilter === 'low' && hazard.severity <= 2);
    const groupMatches = groupFilter === 'all' || hazard.affects.includes(groupFilter);
    return stationMatches && searchMatches && severityMatches && groupMatches;
  }), [hazards, groupFilter, search, severityFilter, stationFilter]);

  const selectedHazard = visibleHazards.find((hazard) => hazard.id === selectedHazardId) ?? visibleHazards[0];
  const selectedStation = stations.find((station) => station.id === (stationFilter === 'all' ? selectedStationId : stationFilter));

  function getCurrentLocation() {
    if (!navigator.geolocation) {
      setLocationMessage('Location is unavailable in this browser.');
      return;
    }
    setLocationMessage('Requesting location permission…');
    navigator.geolocation.getCurrentPosition(
      () => setLocationMessage('Location permission granted. This illustrative map does not plot GPS coordinates.'),
      (error) => setLocationMessage(error.code === error.PERMISSION_DENIED ? 'Location permission was denied.' : 'Could not read the current location.'),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  }

  function handleStillBroken(hazard: MappedHazard) {
    onConfirmHazard(hazard.id);
    setConfirmedHazards((items) => items.includes(hazard.id) ? items : [...items, hazard.id]);
  }

  return (
    <div className="mx-auto max-w-[620px] space-y-3 pb-3">
      <div className="flex items-center gap-2 rounded-full border border-[#dfe3eb] bg-white px-4 shadow-sm">
        <Search size={18} className="shrink-0 text-[#5f6368]" aria-hidden="true" />
        <input
          aria-label="Search stations and hazards"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search station or hazard"
          className="min-h-12 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#7b8085]"
        />
        <button type="button" onClick={() => setShowAssistant((shown) => !shown)} aria-expanded={showAssistant} className="flex min-h-10 items-center gap-1.5 rounded-full bg-[#f3f0ff] px-3 text-xs font-semibold text-[#5b4b8a]">
          <Sparkles size={15} aria-hidden="true" /> Ask Gemini
        </button>
      </div>

      <div className="scrollbar-hidden flex gap-2 overflow-x-auto pb-1">
        {GROUP_FILTERS.map(({ id, label }) => (
          <button key={id} type="button" onClick={() => setGroupFilter(id)} aria-pressed={groupFilter === id} className={`min-h-10 shrink-0 rounded-full border px-4 text-xs font-semibold ${groupFilter === id ? 'border-[#0b57d0] bg-[#e8f0fe] text-[#174ea6]' : 'border-[#dadce0] bg-white text-[#444746]'}`}>
            {label}
          </button>
        ))}
      </div>

      {showAssistant && (
        <div className="gemini-tint rounded-2xl p-3.5 text-sm text-[#3d3a48]">
          <p className="flex items-center gap-2 font-semibold text-[#5b4b8a]"><Sparkles size={16} aria-hidden="true" /> Demo map insight</p>
          <p className="mt-1.5 leading-5">Sample reports show {hazards.filter((hazard) => !hazard.isFixed).length} open findings. Filter by accessibility need to review relevant reports. This summary is not generated by Gemini.</p>
        </div>
      )}

      <div className="flex gap-2">
        <select aria-label="Filter by station" value={stationFilter} onChange={(event) => { setStationFilter(event.target.value); setSelectedHazardId(null); if (event.target.value !== 'all') onSelectStation(event.target.value); }} className="min-h-11 min-w-0 flex-1 rounded-full border border-[#dadce0] bg-white px-4 text-xs font-medium text-[#444746]">
          <option value="all">All metro exits</option>
          {stations.map((station) => <option key={station.id} value={station.id}>{station.stationName} · {station.exitLabel}</option>)}
        </select>
        <select aria-label="Filter by severity" value={severityFilter} onChange={(event) => { setSeverityFilter(event.target.value as SeverityFilter); setSelectedHazardId(null); }} className="min-h-11 rounded-full border border-[#dadce0] bg-white px-3 text-xs font-medium text-[#444746]">
          <option value="all">All severity</option>
          <option value="critical">Critical</option>
          <option value="moderate">Moderate</option>
          <option value="low">Low</option>
        </select>
      </div>

      <section className="relative min-h-[430px] overflow-hidden rounded-[26px] border border-[#dce3ed] bg-[#e9f1fb]" aria-label="Illustrative map">
        <div className="absolute inset-0 opacity-60" style={{ backgroundImage: 'linear-gradient(32deg, transparent 46%, #fff 47%, #fff 51%, transparent 52%), linear-gradient(115deg, transparent 43%, #d2deed 44%, #d2deed 47%, transparent 48%), linear-gradient(#d7e2ee 1px, transparent 1px), linear-gradient(90deg, #d7e2ee 1px, transparent 1px)', backgroundSize: '100% 100%, 100% 100%, 48px 48px, 48px 48px' }} />
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full">
          <polyline points={uniqueStations.filter((station) => station.line === 'Purple Line' || station.stationName === 'Civil Court').map((station) => { const position = markerPosition(uniqueStations.findIndex((item) => item.stationName === station.stationName)); return `${position.left},${position.top}`; }).join(' ')} fill="none" stroke="#4285f4" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          <polyline points={uniqueStations.filter((station) => station.line === 'Aqua Line' || station.stationName === 'Civil Court').map((station) => { const position = markerPosition(uniqueStations.findIndex((item) => item.stationName === station.stationName)); return `${position.left},${position.top}`; }).join(' ')} fill="none" stroke="#34a853" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="absolute left-3 top-3 rounded-xl bg-white/95 px-3 py-2 text-[10px] font-semibold text-[#5f6368] shadow-sm">
          ILLUSTRATIVE MAP · NOT GEOGRAPHICALLY ACCURATE
        </div>

        {uniqueStations.map((station, index) => {
          const position = markerPosition(index);
          const currentStationName = stations.find((item) => item.id === (stationFilter === 'all' ? selectedStationId : stationFilter))?.stationName;
          const active = currentStationName === station.stationName;
          return (
            <button key={station.id} type="button" onClick={() => { onSelectStation(station.id); setStationFilter(station.id); setSelectedHazardId(null); }} aria-label={`Select ${station.stationName} station`} className={`absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 p-2 shadow-md ${active ? 'border-[#0b57d0] bg-white text-[#0b57d0]' : 'border-white bg-white text-[#5f6368]'}`} style={{ left: `${position.left}%`, top: `${position.top}%` }}>
              <MapPin size={16} aria-hidden="true" />
              <span className={`absolute left-1/2 z-10 w-[82px] -translate-x-1/2 rounded-md bg-white/95 px-1.5 py-0.5 text-center text-[9px] font-semibold leading-3 text-[#444746] shadow-sm ${index % 2 === 0 ? 'top-full mt-1' : 'bottom-full mb-1'}`}>{station.stationName}</span>
            </button>
          );
        })}

        {visibleHazards.map((hazard, index) => {
          const stationIndex = uniqueStations.findIndex((station) => station.stationName === hazard.stationName);
          const base = markerPosition(Math.max(0, stationIndex));
          const atStation = visibleHazards.filter((item) => item.stationName === hazard.stationName);
          const offsetIndex = atStation.findIndex((item) => item.id === hazard.id);
          const angle = -Math.PI / 2 + (offsetIndex * 2 * Math.PI) / Math.max(atStation.length, 1);
          const position = {
            left: Math.max(6, Math.min(94, base.left + Math.cos(angle) * 10)),
            top: Math.max(8, Math.min(90, base.top + Math.sin(angle) * 10)),
          };
          const confirmed = confirmedHazards.includes(hazard.id);
          return (
            <button key={hazard.id} type="button" onClick={() => setSelectedHazardId(hazard.id)} aria-label={`${hazard.type}, severity ${hazard.severity} of 5`} className={`absolute z-20 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full ring-4 ${markerStyle(hazard.severity, hazard.isFixed)} ${selectedHazard?.id === hazard.id ? 'outline outline-2 outline-[#1f1f1f]' : ''}`} style={{ left: `${position.left}%`, top: `${position.top}%` }}>
              {hazard.isFixed ? <Check size={17} aria-hidden="true" /> : <TriangleAlert size={16} aria-hidden="true" />}
              {confirmed && <span className="sr-only">Confirmed</span>}
            </button>
          );
        })}

        <button type="button" onClick={getCurrentLocation} aria-label="Get current location" className="absolute bottom-3 right-3 flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#0b57d0] shadow-md active:bg-[#e8f0fe]">
          <Crosshair size={20} aria-hidden="true" />
        </button>
        {locationMessage && <p role="status" className="absolute bottom-[68px] right-3 max-w-[240px] rounded-xl bg-white px-3 py-2 text-xs text-[#444746] shadow-md">{locationMessage}</p>}

        <div className="absolute bottom-3 left-3 flex gap-2 rounded-full bg-white/95 px-3 py-2 text-[10px] font-medium text-[#444746] shadow-sm">
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#4285f4]" /> Low</span>
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#fbbc04]" /> Moderate</span>
          <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-[#ea4335]" /> Critical</span>
        </div>
      </section>

      {visibleHazards.length === 0 ? (
        <div className="rounded-2xl border border-[#e2e7ef] bg-white p-5 text-center">
          <p className="font-semibold text-[#1f1f1f]">No reports match these filters</p>
          <p className="mt-1 text-sm text-[#5f6368]">Try a different station or accessibility filter.</p>
        </div>
      ) : selectedHazard ? (
        <section className="rounded-[24px] border border-[#e2e7ef] bg-white p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${markerStyle(selectedHazard.severity, selectedHazard.isFixed)}`}>
              {selectedHazard.isFixed ? <Check size={17} aria-hidden="true" /> : <TriangleAlert size={17} aria-hidden="true" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#5f6368]">{selectedHazard.stationName} · {selectedHazard.exitLabel}</p>
              <h2 className="mt-1 text-base font-semibold text-[#1f1f1f]">{selectedHazard.type}</h2>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold ${selectedHazard.severity >= 4 ? 'bg-[#fce8e6] text-[#b3261e]' : selectedHazard.severity === 3 ? 'bg-[#fff4ce] text-[#795900]' : 'bg-[#e8f0fe] text-[#174ea6]'}`}>{selectedHazard.isFixed ? 'Fixed' : `Severity ${selectedHazard.severity}`}</span>
          </div>
          <p className="mt-3 text-sm leading-5 text-[#444746]">{selectedHazard.description}</p>
          <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-[#5f6368]">
            <span className="rounded-full bg-[#f1f3f4] px-2.5 py-1">Video · {selectedHazard.timestampSeconds}s</span>
            <span className="rounded-full bg-[#f1f3f4] px-2.5 py-1">Affects {formatAffectedGroups(selectedHazard.affects)}</span>
            <span className="rounded-full bg-[#f1f3f4] px-2.5 py-1">{selectedHazard.confirmations + (confirmedHazards.includes(selectedHazard.id) ? 1 : 0)} confirmations</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" disabled={selectedHazard.isFixed || confirmedHazards.includes(selectedHazard.id)} onClick={() => handleStillBroken(selectedHazard)} className="min-h-11 rounded-full border border-[#c4c7c5] px-3 text-xs font-semibold text-[#1f1f1f] disabled:opacity-60">
              {confirmedHazards.includes(selectedHazard.id) ? 'Confirmed' : 'Still broken'}
            </button>
            <button type="button" disabled={selectedHazard.isFixed} onClick={() => onMarkFixed(selectedHazard.id)} className="min-h-11 rounded-full bg-[#e8f5e9] px-3 text-xs font-semibold text-[#137333] disabled:opacity-60">
              {selectedHazard.isFixed ? 'Marked fixed' : 'It’s fixed'}
            </button>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => onOpenExit(selectedHazard.stationId)} className="min-h-11 rounded-full text-xs font-semibold text-[#0b57d0] active:bg-[#f1f3f4]">Exit details</button>
            <button type="button" onClick={() => onAuditStation(selectedHazard.stationId)} className="min-h-11 rounded-full bg-[#0b57d0] text-xs font-semibold text-white active:bg-[#0842a0]">Audit this exit</button>
          </div>
        </section>
      ) : (
        <section className="rounded-[24px] border border-[#e2e7ef] bg-white p-4">
          <h2 className="font-semibold text-[#1f1f1f]">{selectedStation?.stationName ?? 'Pune Metro'}</h2>
          <p className="mt-1 text-sm text-[#5f6368]">{selectedStation?.exitLabel ?? 'Select a station marker'}</p>
          <p className="mt-2 text-xs text-[#5f6368]">Personalized for: {preferences.length ? preferences.join(', ') : 'all pedestrians'}</p>
          {selectedStation && <button type="button" onClick={() => onOpenExit(selectedStation.id)} className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#0b57d0] px-4 text-sm font-semibold text-white">Open exit details <MapPin size={16} aria-hidden="true" /></button>}
        </section>
      )}
      <p className="px-1 text-center text-[10px] text-[#747775]">Sample community reports · positions are illustrative and do not represent real coordinates.</p>
    </div>
  );
}
