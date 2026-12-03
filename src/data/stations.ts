import type { AnalysisResult, AffectedGroup } from './analysis';

export type MetroLine = 'Purple Line' | 'Aqua Line' | 'Pink Line';

export type TabId = 'home' | 'map' | 'record' | 'reports' | 'exits';
export type AuditReportStatus =
  | 'Draft'
  | 'Queued'
  | 'Submitted'
  | 'Sent'
  | 'Seen'
  | 'In progress'
  | 'Fixed';

export interface MetroStationExit {
  id: string;
  stationName: string;
  exitLabel: string;
  line: MetroLine;
  neighborhood: string;
  lat: number;
  lng: number;
}

export interface AuditReportItem {
  id: string;
  stationId: string;
  stationName: string;
  exitLabel: string;
  line: string;
  focusAreas: string[];
  notes: string;
  createdAt: string;
  status: AuditReportStatus;
  isDemo?: boolean;
  walkabilityScore?: number;
  summary?: string;
  hazards?: AnalysisResult['hazards'];
  videoFileName?: string;
  recordedAt?: string;
  clipDurationSeconds?: number;
  fixedHazardIds?: string[];
  hazardConfirmations?: Record<string, number>;
  lat?: number;
  lng?: number;
  recipient?: 'PMC' | 'Maha Metro';
}

export interface MappedHazard {
  id: string;
  auditId: string;
  stationId: string;
  type: string;
  severity: number;
  timestampSeconds: number;
  description: string;
  affects: AffectedGroup[];
  stationName: string;
  exitLabel: string;
  line: string;
  createdAt: string;
  status: AuditReportStatus;
  confirmations: number;
  isFixed: boolean;
  lat: number;
  lng: number;
  recordedAt?: string;
}

export interface MetroStation {
  name: string;
  lines: MetroLine[];
  lat: number;
  lng: number;
}

/** Every Pune Metro station, from pune_metro_stations.csv (OpenStreetMap). Same for every user.
 *  OSM names folded: District Court → Civil Court, Kasba Peth → Budhwar Peth, Shivaji Nagar → Shivajinagar. */
export const METRO_STATIONS: MetroStation[] = [
  { name: 'Agriculture College', lines: ['Pink Line'], lat: 18.53301, lng: 73.84149 },
  { name: 'Akurdi', lines: ['Purple Line'], lat: 18.65116, lng: 73.78475 },
  { name: 'Anandnagar', lines: ['Aqua Line'], lat: 18.50957, lng: 73.81407 },
  { name: 'Aundh', lines: ['Pink Line'], lat: 18.55031, lng: 73.80826 },
  { name: 'Balewadi High Street', lines: ['Pink Line'], lat: 18.57051, lng: 73.77484 },
  { name: 'Balewadi Phata', lines: ['Pink Line'], lat: 18.56419, lng: 73.77977 },
  { name: 'Baner Gaon', lines: ['Pink Line'], lat: 18.55920, lng: 73.79060 },
  { name: 'Baner Pashan Link Road', lines: ['Pink Line'], lat: 18.55496, lng: 73.79767 },
  { name: 'Bhakti Shakti', lines: ['Purple Line'], lat: 18.66256, lng: 73.77457 },
  { name: 'Bhosalenagar RBI', lines: ['Pink Line'], lat: 18.53637, lng: 73.83669 },
  { name: 'Bopodi', lines: ['Purple Line'], lat: 18.56966, lng: 73.83810 },
  { name: 'Budhwar Peth', lines: ['Purple Line'], lat: 18.52137, lng: 73.85962 },
  { name: 'Bund Garden', lines: ['Aqua Line'], lat: 18.54059, lng: 73.88344 },
  { name: 'Chhatrapati Sambhaji Udyan', lines: ['Aqua Line'], lat: 18.52008, lng: 73.84738 },
  { name: 'Chinchwad', lines: ['Purple Line'], lat: 18.63917, lng: 73.79493 },
  { name: 'Civil Court', lines: ['Purple Line', 'Aqua Line', 'Pink Line'], lat: 18.52730, lng: 73.85689 },
  { name: 'Dapodi', lines: ['Purple Line'], lat: 18.58145, lng: 73.83269 },
  { name: 'Deccan Gymkhana', lines: ['Aqua Line'], lat: 18.51645, lng: 73.84445 },
  { name: 'Garware College', lines: ['Aqua Line'], lat: 18.51199, lng: 73.83805 },
  { name: 'Hinjawadi Phase 1', lines: ['Pink Line'], lat: 18.59097, lng: 73.74630 },
  { name: 'Hinjawadi Phase 2 Circle 1', lines: ['Pink Line'], lat: 18.59659, lng: 73.71716 },
  { name: 'Hinjawadi Phase 2 Circle 2', lines: ['Pink Line'], lat: 18.59420, lng: 73.70922 },
  { name: 'Kalyani Nagar', lines: ['Aqua Line'], lat: 18.54448, lng: 73.90570 },
  { name: 'Kasarwadi', lines: ['Purple Line'], lat: 18.59962, lng: 73.82726 },
  { name: 'Khadki', lines: ['Purple Line'], lat: 18.56226, lng: 73.84208 },
  { name: 'Kothrud', lines: ['Aqua Line'], lat: 18.50389, lng: 73.80767 },
  { name: 'Maan Bus Depot', lines: ['Pink Line'], lat: 18.58810, lng: 73.70290 },
  { name: 'Maan MIDC Circle - Phase 2', lines: ['Pink Line'], lat: 18.58402, lng: 73.69482 },
  { name: 'Mandai', lines: ['Purple Line'], lat: 18.51290, lng: 73.85701 },
  { name: 'Mangalwar Peth', lines: ['Aqua Line'], lat: 18.53007, lng: 73.86510 },
  { name: 'Mitcon Balewadi', lines: ['Pink Line'], lat: 18.57503, lng: 73.76606 },
  { name: 'Nashik Phata', lines: ['Purple Line'], lat: 18.60930, lng: 73.82010 },
  { name: 'Nigdi', lines: ['Purple Line'], lat: 18.65840, lng: 73.77840 },
  { name: 'PCMC', lines: ['Purple Line'], lat: 18.62932, lng: 73.80329 },
  { name: 'PMC', lines: ['Aqua Line'], lat: 18.52274, lng: 73.85335 },
  { name: 'Padmabhushan Chowk', lines: ['Pink Line'], lat: 18.59449, lng: 73.72783 },
  { name: 'Paud Phata', lines: ['Aqua Line'], lat: 18.50888, lng: 73.82214 },
  { name: 'Phugewadi', lines: ['Purple Line'], lat: 18.59111, lng: 73.83115 },
  { name: 'Pune Railway Station', lines: ['Aqua Line'], lat: 18.52976, lng: 73.87241 },
  { name: 'R K Laxman Museum Balewadi', lines: ['Pink Line'], lat: 18.57434, lng: 73.77185 },
  { name: 'Ramwadi', lines: ['Aqua Line'], lat: 18.55703, lng: 73.90856 },
  { name: 'Range Hills', lines: ['Purple Line'], lat: 18.55029, lng: 73.84581 },
  { name: 'Ruby Hall Clinic', lines: ['Aqua Line'], lat: 18.53272, lng: 73.87775 },
  { name: 'SNDT College', lines: ['Aqua Line'], lat: 18.50736, lng: 73.82878 },
  { name: 'Sakal Nagar', lines: ['Pink Line'], lat: 18.54633, lng: 73.81967 },
  { name: 'Sant Tukaram Nagar', lines: ['Purple Line'], lat: 18.61452, lng: 73.81575 },
  { name: 'Shivajinagar', lines: ['Purple Line', 'Pink Line'], lat: 18.53130, lng: 73.84919 },
  { name: 'Shree Shiv Chhatrapati Shivaji Maharaj Chowk Hinjawadi', lines: ['Pink Line'], lat: 18.59239, lng: 73.73736 },
  { name: 'Shree Shiv Chhatrapati Sports Complex Mahalunge', lines: ['Pink Line'], lat: 18.57971, lng: 73.76154 },
  { name: 'Swargate', lines: ['Purple Line'], lat: 18.49975, lng: 73.85746 },
  { name: 'Vanaz', lines: ['Aqua Line'], lat: 18.50719, lng: 73.80519 },
  { name: 'Wakad Chowk', lines: ['Pink Line'], lat: 18.59030, lng: 73.75756 },
  { name: 'Yerawada', lines: ['Aqua Line'], lat: 18.54530, lng: 73.88662 },
];

// Hand-placed exits for stations with sample audits; exit offsets are approximate.
const CURATED_EXITS: MetroStationExit[] = [
  { id: 'civil-court-exit-a', stationName: 'Civil Court', exitLabel: 'Exit A', line: 'Purple Line', neighborhood: 'Shivaji Road', lat: 18.52714, lng: 73.85660 },
  { id: 'civil-court-exit-b', stationName: 'Civil Court', exitLabel: 'Exit B', line: 'Purple Line', neighborhood: 'Shivaji Road', lat: 18.52649, lng: 73.85700 },
  { id: 'civil-court-exit-c', stationName: 'Civil Court', exitLabel: 'Exit C', line: 'Aqua Line', neighborhood: 'Shivaji Road', lat: 18.52702, lng: 73.85800 },
  { id: 'civil-court-exit-d', stationName: 'Civil Court', exitLabel: 'Exit D', line: 'Aqua Line', neighborhood: 'Shivaji Road', lat: 18.52637, lng: 73.85765 },
  { id: 'shivajinagar-exit-a', stationName: 'Shivajinagar', exitLabel: 'Exit A · College Road', line: 'Purple Line', neighborhood: 'Shivajinagar', lat: 18.53217, lng: 73.84966 },
  { id: 'budhwar-peth-exit-2', stationName: 'Budhwar Peth', exitLabel: 'Exit 2', line: 'Purple Line', neighborhood: 'Budhwar Peth', lat: 18.52137, lng: 73.85962 },
  { id: 'mandai-exit-1', stationName: 'Mandai', exitLabel: 'Exit 1', line: 'Purple Line', neighborhood: 'Mandai', lat: 18.51290, lng: 73.85701 },
  { id: 'swargate-gate-b', stationName: 'Swargate', exitLabel: 'Gate B · Jedhe Chowk', line: 'Purple Line', neighborhood: 'Swargate', lat: 18.49975, lng: 73.85746 },
  { id: 'deccan-gate-1', stationName: 'Deccan Gymkhana', exitLabel: 'Gate 1 · JM Road Side', line: 'Aqua Line', neighborhood: 'Deccan', lat: 18.51645, lng: 73.84445 },
  { id: 'vanaz-gate-2', stationName: 'Vanaz', exitLabel: 'Gate 2 · Paud Road', line: 'Aqua Line', neighborhood: 'Kothrud', lat: 18.50719, lng: 73.80519 },
  { id: 'ruby-hall-gate-2', stationName: 'Ruby Hall Clinic', exitLabel: 'Gate 2 · Sassoon Road', line: 'Aqua Line', neighborhood: 'Sangamwadi', lat: 18.53272, lng: 73.87775 },
];


/** Curated exits plus a "Main entrance" for every other station, so any station can be audited. */
export const PUNE_METRO_EXITS: MetroStationExit[] = [
  ...CURATED_EXITS,
  ...METRO_STATIONS.filter((station) => !CURATED_EXITS.some((exit) => exit.stationName === station.name)).map((station) => ({
    id: `${station.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-main`,
    stationName: station.name,
    exitLabel: 'Main entrance',
    line: station.lines[0],
    neighborhood: station.lines.join(' · '),
    lat: station.lat,
    lng: station.lng,
  })),
];

export const METRO_LINES: Array<{ name: MetroLine; color: string; path: Array<[number, number]> }> = [
  { name: 'Purple Line', color: '#9334E6', path: [[18.66256, 73.77457], [18.65840, 73.77840], [18.65116, 73.78475], [18.63917, 73.79493], [18.62932, 73.80329], [18.61452, 73.81575], [18.60930, 73.82010], [18.59962, 73.82726], [18.59111, 73.83115], [18.58145, 73.83269], [18.56966, 73.83810], [18.56226, 73.84208], [18.55029, 73.84581], [18.53130, 73.84919], [18.52730, 73.85689], [18.52137, 73.85962], [18.51290, 73.85701], [18.49975, 73.85746]] },
  { name: 'Aqua Line', color: '#12B5CB', path: [[18.50719, 73.80519], [18.50957, 73.81407], [18.50888, 73.82214], [18.50736, 73.82878], [18.51199, 73.83805], [18.51645, 73.84445], [18.52008, 73.84738], [18.52274, 73.85335], [18.52730, 73.85689], [18.53007, 73.86510], [18.52976, 73.87241], [18.53272, 73.87775], [18.54059, 73.88344], [18.54530, 73.88662], [18.54448, 73.90570], [18.55703, 73.90856]] },
  { name: 'Pink Line', color: '#E52592', path: [[18.58402, 73.69482], [18.58810, 73.70290], [18.59420, 73.70922], [18.59659, 73.71716], [18.59449, 73.72783], [18.59239, 73.73736], [18.59097, 73.74630], [18.59030, 73.75756], [18.57971, 73.76154], [18.57503, 73.76606], [18.57434, 73.77185], [18.57051, 73.77484], [18.56419, 73.77977], [18.55920, 73.79060], [18.55496, 73.79767], [18.55031, 73.80826], [18.54633, 73.81967], [18.53637, 73.83669], [18.53301, 73.84149], [18.53130, 73.84919], [18.52730, 73.85689]] },
];

/** "Exit A · College Road" → "A"; "Gate 2 · Paud Road" → "2". */
export function shortExit(exitLabel: string): string {
  return exitLabel.split(' · ')[0].replace(/^(Exit|Gate)\s+/i, '');
}
