import { useEffect, useMemo, useRef, useState } from 'react';
import { useConfig } from '../data/api';
import type { AffectedGroup } from '../data/analysis';
import type { StationAlert } from '../data/alerts';
import { relativeDay } from '../data/mobile';
import { exitScore } from '../data/score';
import { METRO_LINES, METRO_STATIONS, type AuditReportItem, type MappedHazard, type MetroStation, type MetroStationExit } from '../data/stations';
import { ArrowIcon, CheckIcon, GeminiNote, GeminiSpark, LocateIcon, SearchIcon, formatClip, severity } from './icons';

interface MapTabProps {
  stations: MetroStationExit[];
  hazards: MappedHazard[];
  reports: AuditReportItem[];
  selectedStationId: string;
  preferences: string[];
  onSelectStation: (stationId: string) => void;
  onAuditStation: (stationId: string) => void;
  onOpenExit: (stationId: string) => void;
  onMarkFixed: (hazardId: string) => void;
  onConfirmHazard: (hazardId: string) => void;
  alerts?: StationAlert[];
}

const bestOf = (scores: Array<number | null>) => {
  const open = scores.filter((n): n is number => n !== null);
  return open.length ? Math.max(...open) : undefined;
};

const FILTERS: Array<['all' | AffectedGroup, string]> = [
  ['all', 'All hazards'],
  ['wheelchair', 'Wheelchair'],
  ['elderly', 'Elderly'],
  ['pram', 'Pram'],
  ['visually_impaired', 'Low vision'],
];

/* ── Maps JavaScript API loader (no wrapper library) ── */
declare global {
  interface Window {
    __strollMapsReady?: () => void;
    gm_authFailure?: () => void;
  }
}
let mapsPromise: Promise<void> | null = null;
function loadGoogleMaps(key: string): Promise<void> {
  mapsPromise ??= new Promise<void>((resolve, reject) => {
    window.__strollMapsReady = resolve;
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=weekly&loading=async&libraries=marker&callback=__strollMapsReady`;
    script.async = true;
    script.onerror = () => reject(new Error('Google Maps failed to load'));
    document.head.append(script);
  });
  return mapsPromise;
}

/** Teardrop pin from the design (rotated rounded square). */
function pinHtml(h: MappedHazard, selected: boolean, dim: boolean) {
  const sev = severity(h.severity);
  const size = selected ? 40 : 30;
  const fill = h.isFixed ? '#9AA0A6' : sev.pin;
  const ink = !h.isFixed && h.severity === 3 ? '#1F1F1F' : '#FFFFFF';
  const label = h.isFixed ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" style="display:block"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>' : selected ? String(h.severity) : '';
  return `<div class="hz" style="width:${size}px;height:${size}px;opacity:${dim ? 0.25 : 1};transition:opacity .2s;cursor:pointer">
    <div style="width:100%;height:100%;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:${fill};border:3px solid #fff;box-sizing:border-box;box-shadow:0 2px 6px rgba(31,31,31,.3);display:flex;align-items:center;justify-content:center">
      <span style="transform:rotate(45deg);font:700 ${selected ? 14 : 11}px 'Google Sans Flex',sans-serif;color:${ink}">${label}</span>
    </div></div>`;
}

interface StationPin { station: MetroStation; score?: number; open: number; colors: string[] }

/** Fixed metro marker: "M" disc in its line colours (split for interchanges), red badge = open incidents.
 *  The name label hides when zoomed out (.map-far) so the whole network stays readable. */
function stationHtml({ station, score, open, colors }: StationPin) {
  const disc = colors.length > 1 ? `conic-gradient(${colors.map((c, i) => `${c} 0 ${((i + 1) / colors.length) * 100}%`).join(',')})` : colors[0];
  const badge = open ? `<b class="st-badge" style="position:absolute;top:-7px;right:-9px;min-width:17px;height:17px;padding:0 4px;box-sizing:border-box;border-radius:9px;background:#EA4335;color:#fff;font-size:10px;line-height:13px;text-align:center;border:2px solid #fff">${open}</b>` : '';
  return `<div class="st" style="display:flex;align-items:center;gap:6px;background:#fff;border-radius:14px;padding:3px;box-shadow:0 2px 6px rgba(31,31,31,.25);font:600 12px 'Google Sans Flex',sans-serif;color:#1F1F1F;white-space:nowrap;cursor:pointer">
    <span class="st-disc" style="position:relative;width:22px;height:22px;border-radius:11px;background:${disc};color:#fff;font-size:11px;display:flex;align-items:center;justify-content:center"><span class="st-m">M</span>${badge}</span><span class="st-name" style="padding-right:7px">${station.name}${score !== undefined ? ` · ${score}` : ''}</span></div>`;
}

const NEAR_ZOOM = 15;

export function MapTab({ stations, hazards, reports, alerts = [], selectedStationId, onSelectStation, onOpenExit, onMarkFixed, onConfirmHazard }: MapTabProps) {
  const config = useConfig();
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const markersRef = useRef<Map<string, google.maps.marker.AdvancedMarkerElement>>(new Map());
  const meRef = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const [mapsState, setMapsState] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const [filter, setFilter] = useState<'all' | AffectedGroup>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showSummary, setShowSummary] = useState(false);
  const [voted, setVoted] = useState<string[]>([]);
  const [toast, setToast] = useState('');

  const focus = stations.find((s) => s.id === selectedStationId) ?? stations[0];
  const dimmed = (h: MappedHazard) => filter !== 'all' && !h.affects.includes(filter);
  const ranked = useMemo(
    () => [...hazards].sort((a, b) => Number(a.isFixed) - Number(b.isFixed) || b.severity - a.severity),
    [hazards],
  );
  const selected = hazards.find((h) => h.id === selectedId)
    ?? ranked.find((h) => h.stationId === focus.id && !dimmed(h))
    ?? ranked.find((h) => !dimmed(h));

  const stationPins: StationPin[] = useMemo(
    () =>
      METRO_STATIONS.map((station) => ({
        station,
        // A station is as good as its best exit, since that is the one people can choose.
        score: bestOf(stations.filter((e) => e.stationName === station.name).map((e) => exitScore(e, reports, alerts).score)),
        open: hazards.filter((h) => h.stationName === station.name && !h.isFixed).length,
        colors: station.lines.map((line) => METRO_LINES.find((l) => l.name === line)!.color),
      })),
    [reports, hazards, alerts, stations],
  );

  function tapStation(name: string) {
    const map = mapRef.current;
    const station = METRO_STATIONS.find((s) => s.name === name)!;
    if (map && (map.getZoom() ?? 0) < NEAR_ZOOM) {
      map.panTo({ lat: station.lat, lng: station.lng });
      map.setZoom(16);
      return;
    }
    const exit = stations.find((s) => s.stationName === name);
    if (exit) onOpenExit(exit.id);
  }

  /* load Google Maps once a key is known */
  useEffect(() => {
    if (!config) return;
    if (!config.mapsApiKey) return setMapsState('fallback');
    window.gm_authFailure = () => setMapsState('fallback');
    let cancelled = false;
    loadGoogleMaps(config.mapsApiKey)
      .then(async () => {
        if (cancelled || !mapEl.current) return;
        const { Map } = (await google.maps.importLibrary('maps')) as google.maps.MapsLibrary;
        await google.maps.importLibrary('marker');
        const map = new Map(mapEl.current, {
          center: { lat: focus.lat, lng: focus.lng },
          zoom: 16,
          mapId: config.mapId,
          disableDefaultUI: true,
          clickableIcons: false,
          gestureHandling: 'greedy',
        });
        mapRef.current = map;
        const syncZoom = () => {
          const zoom = map.getZoom() ?? 0;
          mapEl.current?.classList.toggle('map-far', zoom < NEAR_ZOOM);
          mapEl.current?.classList.toggle('map-city', zoom < 13);
        };
        map.addListener('zoom_changed', syncZoom);
        syncZoom();
        METRO_LINES.forEach((line) => new google.maps.Polyline({ map, path: line.path.map(([lat, lng]) => ({ lat, lng })), strokeColor: line.color, strokeWeight: 5, strokeOpacity: 0.9 }));
        setMapsState('ready');
      })
      .catch(() => !cancelled && setMapsState('fallback'));
    return () => {
      cancelled = true;
      markersRef.current.forEach((m) => (m.map = null));
      markersRef.current.clear();
      mapRef.current = null;
    };
  }, [config]);

  /* every metro station: fixed markers, same for every user */
  useEffect(() => {
    const map = mapRef.current;
    if (mapsState !== 'ready' || !map) return;
    const markers = stationPins.map((pin) => {
      const el = document.createElement('div');
      el.innerHTML = stationHtml(pin);
      const marker = new google.maps.marker.AdvancedMarkerElement({ map, position: { lat: pin.station.lat, lng: pin.station.lng }, content: el, zIndex: 1, title: `${pin.station.name} metro station` });
      marker.addListener('gmp-click', () => tapStation(pin.station.name));
      return marker;
    });
    return () => markers.forEach((m) => (m.map = null));
  }, [mapsState, stationPins]);

  /* hazard pins (sync on every change) */
  useEffect(() => {
    const map = mapRef.current;
    if (mapsState !== 'ready' || !map) return;
    const live = markersRef.current;
    hazards.forEach((h) => {
      let marker = live.get(h.id);
      if (!marker) {
        marker = new google.maps.marker.AdvancedMarkerElement({ map, position: { lat: h.lat, lng: h.lng }, content: document.createElement('div'), title: h.type });
        marker.addListener('gmp-click', () => setSelectedId(h.id));
        live.set(h.id, marker);
      }
      const isSel = h.id === selected?.id;
      (marker.content as HTMLElement).innerHTML = pinHtml(h, isSel, dimmed(h));
      marker.zIndex = isSel ? 20 : h.isFixed ? 2 : 10;
    });
  }, [mapsState, hazards, selected?.id, filter]);

  /* follow the selected exit */
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.panTo({ lat: focus.lat, lng: focus.lng });
    if ((map.getZoom() ?? 0) < NEAR_ZOOM) map.setZoom(16);
  }, [focus.id, mapsState]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(id);
  }, [toast]);

  function search(event: React.FormEvent) {
    event.preventDefault();
    const q = query.trim().toLowerCase();
    if (!q) return;
    const station = stations.find((s) => `${s.stationName} ${s.exitLabel} ${s.neighborhood}`.toLowerCase().includes(q));
    const hazard = hazards.find((h) => h.type.toLowerCase().includes(q));
    if (station) {
      onSelectStation(station.id);
      setSelectedId(null);
    } else if (hazard) {
      setSelectedId(hazard.id);
      mapRef.current?.panTo({ lat: hazard.lat, lng: hazard.lng });
    } else setToast(`No station or hazard matches “${query.trim()}”`);
  }

  function locate() {
    if (!navigator.geolocation) return setToast('Location is unavailable in this browser.');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const here = { lat: coords.latitude, lng: coords.longitude };
        const map = mapRef.current;
        if (!map) return setToast(`You are at ${here.lat.toFixed(4)}, ${here.lng.toFixed(4)}`);
        map.panTo(here);
        map.setZoom(17);
        if (!meRef.current) {
          const dot = document.createElement('div');
          dot.style.cssText = 'width:18px;height:18px;border-radius:9px;background:#4285F4;border:3px solid #fff;box-shadow:0 0 0 8px rgba(66,133,244,.2),0 1px 4px rgba(0,0,0,.3)';
          meRef.current = new google.maps.marker.AdvancedMarkerElement({ map, content: dot, zIndex: 30, title: 'You are here' });
        }
        meRef.current.position = here;
      },
      (err) => setToast(err.code === err.PERMISSION_DENIED ? 'Location permission is off.' : 'Could not find your location.'),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  }

  const openInView = hazards.filter((h) => !h.isFixed && !dimmed(h));
  const worst = [...openInView].sort((a, b) => b.severity - a.severity)[0];

  return (
    <main className="fixed inset-0 bg-[#F1F3F4]">
      <div ref={mapEl} className="absolute inset-0" aria-label="Map of reported footpath hazards" />
      {mapsState !== 'ready' && (
        <FallbackMap
          hazards={hazards}
          stationPins={stationPins}
          center={focus}
          selectedId={selected?.id}
          dimmed={dimmed}
          loading={mapsState === 'loading'}
          onPick={setSelectedId}
          onStation={tapStation}
        />
      )}

      <div className="absolute inset-x-4 top-[calc(var(--sat)+0px)] z-10 flex flex-col gap-2.5">
        <form onSubmit={search} role="search" className="flex h-[52px] items-center gap-3 rounded-full bg-white pl-[18px] pr-1.5 shadow-[0_2px_6px_rgba(31,31,31,.15)]">
          <span className="text-muted"><SearchIcon /></span>
          <input aria-label="Search a station or place" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a station or place" enterKeyHint="search" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted" />
          <button type="button" onClick={() => setShowSummary((v) => !v)} aria-expanded={showSummary} aria-label="Summarise this area" className="flex h-10 w-10 items-center justify-center rounded-full bg-ai-tint"><GeminiSpark /></button>
        </form>
        <div className="scrollbar-hidden -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {FILTERS.map(([id, label]) => (
            <button key={id} type="button" onClick={() => setFilter(id)} aria-pressed={filter === id} className={`h-9 shrink-0 rounded-full border px-3.5 text-[13px] font-semibold shadow-[0_1px_3px_rgba(31,31,31,.15)] ${filter === id ? 'border-primary bg-primary text-white' : 'border-white bg-white text-muted'}`}>
              {label}
            </button>
          ))}
        </div>
        {showSummary && (
          <div className="animate-sheet rounded-2xl bg-white shadow-[0_2px_6px_rgba(31,31,31,.15)]">
            <GeminiNote label="AREA SUMMARY">
              {openInView.length
                ? `${openInView.length} open hazard${openInView.length === 1 ? '' : 's'} on the map${filter !== 'all' ? ` affect ${FILTERS.find(([id]) => id === filter)![1].toLowerCase()} users` : ''}. Worst: ${worst.type.toLowerCase()} at ${worst.stationName} ${worst.exitLabel.split(' · ')[0]} (${severity(worst.severity).word.toLowerCase()}).`
                : 'No open hazards match this filter. Nice.'}
            </GeminiNote>
          </div>
        )}
      </div>

      <div className="absolute inset-x-0 bottom-[calc(max(var(--sab),14px)+68px)] z-10 flex flex-col items-end">
        <button type="button" onClick={locate} aria-label="My location" className="mb-3 mr-4 flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-white text-primary shadow-[0_2px_6px_rgba(31,31,31,.2)]"><LocateIcon /></button>
        {toast && <p role="status" className="mb-3 self-center rounded-full bg-ink px-4 py-2.5 text-[13px] text-white">{toast}</p>}
        {selected && (
          <section key={selected.id} className="animate-sheet flex w-full flex-col gap-2.5 rounded-t-[28px] bg-white px-5 pb-[18px] pt-2.5 shadow-[0_-2px_10px_rgba(31,31,31,.12)]">
            <span className="h-1 w-9 self-center rounded-full bg-outline" />
            <div className="flex items-center gap-2.5">
              {selected.isFixed ? (
                <span className="rounded-xl bg-[#E6F4EA] px-2.5 py-1 text-[12px] font-semibold text-[#146C2E]">Fixed</span>
              ) : (
                <span className="rounded-xl px-2.5 py-1 text-[12px] font-semibold" style={{ background: severity(selected.severity).bg, color: severity(selected.severity).text }}>{severity(selected.severity).word} · {selected.severity}/5</span>
              )}
              <span className="text-[12px] text-muted">{selected.confirmations} confirmation{selected.confirmations === 1 ? '' : 's'} · {relativeDay(selected.recordedAt)}</span>
            </div>
            <h2 className="text-[19px] font-semibold leading-6">{selected.type}</h2>
            <p className="text-[13px] text-muted">{selected.stationName} · {selected.exitLabel.split(' · ')[0]} · seen at {formatClip(selected.timestampSeconds)} in clip · {selected.reportedBy}</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={selected.isFixed || voted.includes(selected.id)}
                onClick={() => { onConfirmHazard(selected.id); setVoted((v) => [...v, selected.id]); }}
                className="flex h-10 items-center gap-1 rounded-full bg-[#C4EED0] px-4 text-[14px] font-semibold text-[#0D3D1F] disabled:opacity-60"
              >
                {voted.includes(selected.id) && <CheckIcon size={15} />}Still broken ({selected.confirmations})
              </button>
              <button type="button" disabled={selected.isFixed} onClick={() => onMarkFixed(selected.id)} className="h-10 rounded-full border border-outline bg-white px-4 text-[14px] font-semibold disabled:opacity-60">It&rsquo;s fixed</button>
              <button type="button" onClick={() => onOpenExit(selected.stationId)} className="flex h-10 items-center gap-1 px-3 text-[14px] font-semibold text-primary">Exit <ArrowIcon size={15} /></button>
            </div>
          </section>
        )}
      </div>
    </main>
  );
}

/* ── Offline / no-key fallback: same pins, projected onto a plain canvas ── */
interface FallbackProps {
  hazards: MappedHazard[];
  stationPins: StationPin[];
  center: MetroStationExit;
  selectedId?: string;
  dimmed: (h: MappedHazard) => boolean;
  loading: boolean;
  onPick: (id: string) => void;
  onStation: (id: string) => void;
}

function FallbackMap({ hazards, stationPins, center, selectedId, dimmed, loading, onPick, onStation }: FallbackProps) {
  const PX_PER_DEG = 150_000; // ≈ zoom 17
  const cos = Math.cos((center.lat * Math.PI) / 180);
  const x = (lng: number) => `calc(50% + ${(lng - center.lng) * PX_PER_DEG * cos}px)`;
  const y = (lat: number) => `calc(45% + ${(center.lat - lat) * PX_PER_DEG}px)`;
  return (
    <div className="absolute inset-0 overflow-hidden bg-[#F1F3F4]">
      {!loading && (
        <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
          {METRO_LINES.map((line) => (
            <svg key={line.name} x="50%" y="45%" overflow="visible">
              <polyline
                points={line.path.map(([lat, lng]) => `${(lng - center.lng) * PX_PER_DEG * cos},${(center.lat - lat) * PX_PER_DEG}`).join(' ')}
                fill="none"
                stroke={line.color}
                strokeWidth="5"
                strokeLinejoin="round"
              />
            </svg>
          ))}
        </svg>
      )}
      {!loading && stationPins.map((pin) => (
        <button key={pin.station.name} type="button" onClick={() => onStation(pin.station.name)} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: x(pin.station.lng), top: y(pin.station.lat) }} dangerouslySetInnerHTML={{ __html: stationHtml(pin) }} aria-label={`${pin.station.name} metro station`} />
      ))}
      {!loading && hazards.map((h) => (
        <button key={h.id} type="button" onClick={() => onPick(h.id)} aria-label={h.type} className="absolute -translate-x-1/2 -translate-y-full" style={{ left: x(h.lng), top: y(h.lat), zIndex: h.id === selectedId ? 5 : 1 }} dangerouslySetInnerHTML={{ __html: pinHtml(h, h.id === selectedId, dimmed(h)) }} />
      ))}
      {!loading && (
        <p className="absolute left-1/2 top-[calc(var(--sat)+118px)] -translate-x-1/2 whitespace-nowrap rounded-full bg-white/90 px-3 py-1 text-[11px] text-muted shadow-sm">
          Offline map · add a Maps API key for Google Maps
        </p>
      )}
    </div>
  );
}

