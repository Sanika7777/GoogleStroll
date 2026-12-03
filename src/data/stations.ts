import type { AnalysisResult, AffectedGroup } from './analysis';

export type MetroLine = 'Purple Line' | 'Aqua Line';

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

// Station positions from OpenStreetMap (pune_metro_stations.csv); individual exit offsets are approximate.
// OSM names: Civil Court = "District Court", Budhwar Peth = "Kasba Peth".
export const PUNE_METRO_EXITS: MetroStationExit[] = [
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

export const METRO_LINES: Array<{ name: MetroLine; color: string; path: Array<[number, number]> }> = [
  {
    name: 'Purple Line',
    color: '#9334E6',
    path: [[18.62932, 73.80329], [18.61452, 73.81575], [18.60930, 73.82010], [18.59962, 73.82726], [18.59111, 73.83115], [18.56966, 73.83810], [18.56226, 73.84208], [18.55029, 73.84581], [18.53217, 73.84966], [18.52679, 73.85690], [18.52137, 73.85962], [18.51290, 73.85701], [18.49975, 73.85746]],
  },
  {
    name: 'Aqua Line',
    color: '#12B5CB',
    path: [[18.50719, 73.80519], [18.50957, 73.81407], [18.50888, 73.82214], [18.50736, 73.82878], [18.51199, 73.83805], [18.51645, 73.84445], [18.52008, 73.84738], [18.52274, 73.85335], [18.52672, 73.85775], [18.53007, 73.86510], [18.52976, 73.87241], [18.53272, 73.87775], [18.54059, 73.88344], [18.54530, 73.88662], [18.54448, 73.90570], [18.55703, 73.90856]],
  },
];

/** "Exit A · College Road" → "A"; "Gate 2 · Paud Road" → "2". */
export function shortExit(exitLabel: string): string {
  return exitLabel.split(' · ')[0].replace(/^(Exit|Gate)\s+/i, '');
}
