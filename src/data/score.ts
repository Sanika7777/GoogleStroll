import type { AlertKind } from './alerts';
import type { AuditReportItem, MetroLine, MetroStationExit } from './stations';

/**
 * Stroll score for an exit, 0-100: a baseline from public station facts, minus what commuters
 * report (open hazards, confirmations, lift/gate alerts). Fixing a hazard removes its penalty,
 * so the score climbs back as complaints get resolved.
 *
 * Sources for the baseline (checked 5 Dec 2026):
 * - Maha Metro Pune, "Facilities available for PWD" (punemetrorail.org commuters guide): at its
 *   stations, lifts entrance to platform, low ticket and water counters, tactile pathways,
 *   accessible restrooms, wheelchairs, assistance on request, ramps at essential locations.
 *   Maha Metro runs the Purple and Aqua lines; no equivalent list was found for the Pink Line.
 * - Wikipedia, "List of Pune Metro stations": opening date, elevated/underground, and
 *   interchanges with Indian Railways / bus terminals.
 * The weights below are Stroll's own judgement, shown to users as a breakdown.
 */
export const WEIGHTS = {
  base: 85, // an open metro station nobody has reported a problem at
  pwdFacilities: 7, // operator publishes the PWD facility list above
  newStation: 5, // opened in the last 12 months
  underground: -5, // step-free access depends on lifts alone
  hub: -3, // rail / bus terminal interchange: crowded, traffic-heavy approach roads
  hazardPerSeverity: 3, // each open hazard: 3 x severity (1-5)
  confirmationPerSeverity: 1, // each "still broken" vote: 1 x severity, up to 3 votes per hazard
  maxConfirmations: 3,
  alert: { lift: -8, escalator: -8, gate: -8, other: -3 } as Record<AlertKind, number>,
  floor: 5,
} as const;

interface StationFacts {
  /** ISO date the station opened; null = under construction. */
  opened: string | null;
  /** Lines whose platforms are underground here. */
  underground?: MetroLine[];
  /** Interchange with Indian Railways or a bus terminal. */
  hub?: boolean;
}

/** Keyed by METRO_STATIONS name. Mangalwar Peth is the station Wikipedia lists as RTO Pune. */
export const STATION_FACTS: Record<string, StationFacts> = {
  'Agriculture College': { opened: '2026-11-04' },
  Anandnagar: { opened: '2022-03-06' },
  Aundh: { opened: '2026-11-04' },
  'Balewadi High Street': { opened: '2026-11-25' },
  'Balewadi Phata': { opened: '2026-11-25' },
  'Baner Gaon': { opened: null },
  'Bhosalenagar RBI': { opened: null },
  Bopodi: { opened: '2023-08-01' },
  'Bund Garden': { opened: '2024-03-06' },
  'Chhatrapati Sambhaji Udyan': { opened: '2023-08-01' },
  Dapodi: { opened: '2023-08-01', hub: true },
  'Deccan Gymkhana': { opened: '2023-08-01' },
  'District Court': { opened: '2023-08-01', underground: ['Purple Line'] },
  'Garware College': { opened: '2022-03-06' },
  'Hinjawadi Phase 1': { opened: '2026-11-04' },
  'Hinjawadi Phase 2 Circle 1': { opened: '2026-11-04' },
  'Hinjawadi Phase 2 Circle 2': { opened: '2026-11-04' },
  'Kalyani Nagar': { opened: '2024-03-06' },
  Kasarwadi: { opened: '2022-03-06', hub: true },
  'Kasba Peth': { opened: '2024-09-29', underground: ['Purple Line'] },
  Khadki: { opened: '2025-06-21', hub: true },
  'Maan Bus Depot': { opened: '2026-11-04' },
  'Maan MIDC Circle - Phase 2': { opened: '2026-11-04' },
  'Mahatma Phule Mandai': { opened: '2024-09-29', underground: ['Purple Line'] },
  'Mangalwar Peth': { opened: '2023-08-01' },
  'Mitcon Balewadi': { opened: '2026-11-04' },
  'Nashik Phata': { opened: '2022-03-06' },
  PMC: { opened: '2023-08-01' },
  'Padmabhushan Chowk': { opened: '2026-11-04' },
  'Paud Phata': { opened: '2022-03-06' },
  PCMC: { opened: '2022-03-06' },
  Phugewadi: { opened: '2022-03-06' },
  'Pune Railway Station': { opened: '2023-08-01', hub: true },
  'R K Laxman Museum Balewadi': { opened: '2026-11-04' },
  Ramwadi: { opened: '2024-03-06' },
  'Range Hills': { opened: null },
  'Ruby Hall Clinic': { opened: '2023-08-01' },
  'Sakal Nagar': { opened: '2026-11-04' },
  'Sant Tukaram Nagar': { opened: '2022-03-06' },
  'Shivaji Nagar': { opened: '2023-08-01', underground: ['Purple Line', 'Pink Line'], hub: true },
  'Shree Shiv Chhatrapati Shivaji Maharaj Chowk Hinjawadi': { opened: '2026-11-04' },
  'Shree Shiv Chhatrapati Sports Complex Mahalunge': { opened: '2026-11-04' },
  'SNDT College': { opened: '2022-03-06' },
  Swargate: { opened: '2024-09-29', underground: ['Purple Line'], hub: true },
  Vanaz: { opened: '2022-03-06' },
  'Wakad Chowk': { opened: '2026-11-04' },
  Yerwada: { opened: '2024-08-21' },
};

export interface ScoreFactor {
  label: string;
  points: number;
}

export interface ExitScore {
  /** null when the station is not open yet. */
  score: number | null;
  factors: ScoreFactor[];
  openHazards: number;
  fixedHazards: number;
}

const MAHA_METRO_LINES: MetroLine[] = ['Purple Line', 'Aqua Line'];

/** Baseline from public facts only, before any commuter reports. */
export function baseline(exit: MetroStationExit, now = new Date()): { score: number | null; factors: ScoreFactor[] } {
  const facts = STATION_FACTS[exit.stationName];
  if (!facts?.opened) return { score: null, factors: [{ label: 'Station not open yet', points: 0 }] };
  const factors: ScoreFactor[] = [{ label: 'Open metro station, nothing reported', points: WEIGHTS.base }];
  if (MAHA_METRO_LINES.includes(exit.line)) factors.push({ label: 'Maha Metro PWD facilities: lifts, tactile paths, ramps', points: WEIGHTS.pwdFacilities });
  if (now.getTime() - new Date(facts.opened).getTime() < 365 * 86_400_000) factors.push({ label: 'Opened in the last year', points: WEIGHTS.newStation });
  if (facts.underground?.includes(exit.line)) factors.push({ label: 'Underground: step-free only by lift', points: WEIGHTS.underground });
  if (facts.hub) factors.push({ label: 'Rail or bus terminal interchange: busy approach', points: WEIGHTS.hub });
  return { score: Math.min(100, factors.reduce((n, f) => n + f.points, 0)), factors };
}

/**
 * Live score. `reports` may be every report (any order); only the newest audit of this exit
 * counts, since it describes the footpath as it is now.
 */
export function exitScore(exit: MetroStationExit, reports: AuditReportItem[], alerts: Array<{ exitId: string; kind: AlertKind }>, now = new Date()): ExitScore {
  const base = baseline(exit, now);
  const latest = reports.filter((r) => r.stationId === exit.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const hazards = latest?.hazards ?? [];
  const isFixed = (i: number) => latest?.fixedHazardIds?.includes(`${latest.id}-hazard-${i}`) ?? false;
  const open = hazards.filter((_, i) => !isFixed(i));
  const fixedHazards = hazards.length - open.length;
  if (base.score === null) return { score: null, factors: base.factors, openHazards: open.length, fixedHazards };

  const factors = [...base.factors];
  const hazardPoints = open.reduce((n, h) => n + h.severity * WEIGHTS.hazardPerSeverity, 0);
  if (open.length) factors.push({ label: `${open.length} open hazard${open.length === 1 ? '' : 's'} in the latest audit`, points: -hazardPoints });
  const votes = open.reduce((n, h) => n + Math.min(h.confirmations ?? 0, WEIGHTS.maxConfirmations), 0);
  const votePoints = open.reduce((n, h) => n + Math.min(h.confirmations ?? 0, WEIGHTS.maxConfirmations) * h.severity * WEIGHTS.confirmationPerSeverity, 0);
  if (votes) factors.push({ label: `${votes} "still broken" confirmation${votes === 1 ? '' : 's'}`, points: -votePoints });
  const live = alerts.filter((a) => a.exitId === exit.id);
  if (live.length) factors.push({ label: `${live.length} live lift or gate alert${live.length === 1 ? '' : 's'}`, points: live.reduce((n, a) => n + WEIGHTS.alert[a.kind], 0) });

  const raw = factors.reduce((n, f) => n + f.points, 0);
  return { score: Math.max(WEIGHTS.floor, Math.min(100, raw)), factors, openHazards: open.length, fixedHazards };
}
