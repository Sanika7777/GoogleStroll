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

/** A frame from the clip at a hazard's timestamp: base64 JPEG, no data: prefix. */
export interface ReportPhoto {
  timestamp_sec: number;
  type: string;
  data: string;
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
  /** Set by the server: whether the signed-in user wrote it, and their first name. */
  mine?: boolean;
  authorName?: string;
  walkabilityScore?: number;
  summary?: string;
  hazards?: AnalysisResult['hazards'];
  videoFileName?: string;
  recordedAt?: string;
  clipDurationSeconds?: number;
  fixedHazardIds?: string[];
  /** Hazards a later audit video showed repaired (judged by Gemini). */
  geminiFixedIds?: string[];
  hazardConfirmations?: Record<string, number>;
  lat?: number;
  lng?: number;
  recipient?: 'PMC' | 'Maha Metro';
  sentAt?: string;
  sentTo?: 'PMC' | 'Maha Metro';
  /** When the authority's reply turned up in the reporter's Gmail thread. */
  repliedAt?: string;
  /** Gmail thread of the complaint; only returned to its reporter. */
  threadId?: string;
  /** Only sent when saving; read back with fetchReportPhotos. */
  photos?: ReportPhoto[];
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
  reportedBy: string;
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

/** Every Pune Metro station, from pune_metro_stations.csv. District Court's three per-line rows and
 *  Shivajinagar / Shivaji Nagar are folded into single interchange stations; the CSV's District Court
 *  (Purple Line) latitude is a copy of its longitude, so the other two rows' positions are used. */
export const METRO_STATIONS: MetroStation[] = [
  { name: 'Agriculture College', lines: ['Pink Line'], lat: 18.53257, lng: 73.84226 },
  { name: 'Anandnagar', lines: ['Aqua Line'], lat: 18.50955, lng: 73.81402 },
  { name: 'Aundh', lines: ['Pink Line'], lat: 18.55030, lng: 73.80817 },
  { name: 'Balewadi High Street', lines: ['Pink Line'], lat: 18.56991, lng: 73.77488 },
  { name: 'Balewadi Phata', lines: ['Pink Line'], lat: 18.56418, lng: 73.77942 },
  { name: 'Baner Gaon', lines: ['Pink Line'], lat: 18.55874, lng: 73.79123 },
  { name: 'Bhosalenagar RBI', lines: ['Pink Line'], lat: 18.53661, lng: 73.83649 },
  { name: 'Bopodi', lines: ['Purple Line'], lat: 18.56972, lng: 73.83813 },
  { name: 'Bund Garden', lines: ['Aqua Line'], lat: 18.54078, lng: 73.88359 },
  { name: 'Chhatrapati Sambhaji Udyan', lines: ['Aqua Line'], lat: 18.52012, lng: 73.84761 },
  { name: 'Dapodi', lines: ['Purple Line'], lat: 18.58375, lng: 73.83384 },
  { name: 'Deccan Gymkhana', lines: ['Aqua Line'], lat: 18.51628, lng: 73.84445 },
  { name: 'District Court', lines: ['Purple Line', 'Aqua Line', 'Pink Line'], lat: 18.52759, lng: 73.85693 },
  { name: 'Garware College', lines: ['Aqua Line'], lat: 18.51202, lng: 73.83803 },
  { name: 'Hinjawadi Phase 1', lines: ['Pink Line'], lat: 18.59095, lng: 73.74632 },
  { name: 'Hinjawadi Phase 2 Circle 1', lines: ['Pink Line'], lat: 18.59658, lng: 73.71720 },
  { name: 'Hinjawadi Phase 2 Circle 2', lines: ['Pink Line'], lat: 18.59445, lng: 73.70970 },
  { name: 'Kalyani Nagar', lines: ['Aqua Line'], lat: 18.54477, lng: 73.90589 },
  { name: 'Kasarwadi', lines: ['Purple Line'], lat: 18.59966, lng: 73.82722 },
  { name: 'Kasba Peth', lines: ['Purple Line'], lat: 18.52154, lng: 73.85966 },
  { name: 'Khadki', lines: ['Purple Line'], lat: 18.56237, lng: 73.84201 },
  { name: 'Maan Bus Depot', lines: ['Pink Line'], lat: 18.58788, lng: 73.70230 },
  { name: 'Maan MIDC Circle - Phase 2', lines: ['Pink Line'], lat: 18.58403, lng: 73.69489 },
  { name: 'Mahatma Phule Mandai', lines: ['Purple Line'], lat: 18.51269, lng: 73.85741 },
  { name: 'Mangalwar Peth', lines: ['Aqua Line'], lat: 18.53006, lng: 73.86543 },
  { name: 'Mitcon Balewadi', lines: ['Pink Line'], lat: 18.57982, lng: 73.76161 },
  { name: 'Nashik Phata', lines: ['Purple Line'], lat: 18.60778, lng: 73.82122 },
  { name: 'PMC', lines: ['Aqua Line'], lat: 18.52279, lng: 73.85349 },
  { name: 'Padmabhushan Chowk', lines: ['Pink Line'], lat: 18.59456, lng: 73.72748 },
  { name: 'Paud Phata', lines: ['Aqua Line'], lat: 18.50913, lng: 73.82186 },
  { name: 'PCMC', lines: ['Purple Line'], lat: 18.62952, lng: 73.80295 },
  { name: 'Phugewadi', lines: ['Purple Line'], lat: 18.59106, lng: 73.83116 },
  { name: 'Pune Railway Station', lines: ['Aqua Line'], lat: 18.52972, lng: 73.87257 },
  { name: 'R K Laxman Museum Balewadi', lines: ['Pink Line'], lat: 18.57444, lng: 73.77154 },
  { name: 'Ramwadi', lines: ['Aqua Line'], lat: 18.55713, lng: 73.90870 },
  { name: 'Range Hills', lines: ['Purple Line'], lat: 18.54997, lng: 73.84593 },
  { name: 'Ruby Hall Clinic', lines: ['Aqua Line'], lat: 18.53275, lng: 73.87779 },
  { name: 'Sakal Nagar', lines: ['Pink Line'], lat: 18.54621, lng: 73.82006 },
  { name: 'Sant Tukaram Nagar', lines: ['Purple Line'], lat: 18.61462, lng: 73.81575 },
  { name: 'Shivaji Nagar', lines: ['Purple Line', 'Pink Line'], lat: 18.53248, lng: 73.84915 },
  { name: 'Shree Shiv Chhatrapati Shivaji Maharaj Chowk Hinjawadi', lines: ['Pink Line'], lat: 18.59256, lng: 73.73714 },
  { name: 'Shree Shiv Chhatrapati Sports Complex Mahalunge', lines: ['Pink Line'], lat: 18.57940, lng: 73.76177 },
  { name: 'SNDT College', lines: ['Aqua Line'], lat: 18.50734, lng: 73.82875 },
  { name: 'Swargate', lines: ['Purple Line'], lat: 18.49966, lng: 73.85755 },
  { name: 'Vanaz', lines: ['Aqua Line'], lat: 18.50718, lng: 73.80512 },
  { name: 'Wakad Chowk', lines: ['Pink Line'], lat: 18.59068, lng: 73.75747 },
  { name: 'Yerwada', lines: ['Aqua Line'], lat: 18.54537, lng: 73.88665 },
];

// Hand-placed exits for stations with sample audits; exit offsets are approximate.
const CURATED_EXITS: MetroStationExit[] = [
  { id: 'civil-court-exit-a', stationName: 'District Court', exitLabel: 'Exit A', line: 'Purple Line', neighborhood: 'Shivaji Road', lat: 18.52714, lng: 73.85660 },
  { id: 'civil-court-exit-b', stationName: 'District Court', exitLabel: 'Exit B', line: 'Purple Line', neighborhood: 'Shivaji Road', lat: 18.52649, lng: 73.85700 },
  { id: 'civil-court-exit-c', stationName: 'District Court', exitLabel: 'Exit C', line: 'Aqua Line', neighborhood: 'Shivaji Road', lat: 18.52702, lng: 73.85800 },
  { id: 'civil-court-exit-d', stationName: 'District Court', exitLabel: 'Exit D', line: 'Aqua Line', neighborhood: 'Shivaji Road', lat: 18.52637, lng: 73.85765 },
  { id: 'shivajinagar-exit-a', stationName: 'Shivaji Nagar', exitLabel: 'Exit A · College Road', line: 'Purple Line', neighborhood: 'Shivajinagar', lat: 18.53217, lng: 73.84966 },
  { id: 'budhwar-peth-exit-2', stationName: 'Kasba Peth', exitLabel: 'Exit 2', line: 'Purple Line', neighborhood: 'Budhwar Peth', lat: 18.52137, lng: 73.85962 },
  { id: 'mandai-exit-1', stationName: 'Mahatma Phule Mandai', exitLabel: 'Exit 1', line: 'Purple Line', neighborhood: 'Mandai', lat: 18.51290, lng: 73.85701 },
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
  { name: 'Purple Line', color: '#9334E6', path: [[18.62952, 73.80295], [18.61462, 73.81575], [18.60778, 73.82122], [18.59966, 73.82722], [18.59106, 73.83116], [18.58375, 73.83384], [18.56972, 73.83813], [18.56237, 73.84201], [18.54997, 73.84593], [18.53248, 73.84915], [18.52759, 73.85693], [18.52154, 73.85966], [18.51269, 73.85741], [18.49966, 73.85755]] },
  { name: 'Aqua Line', color: '#12B5CB', path: [[18.50718, 73.80512], [18.50955, 73.81402], [18.50913, 73.82186], [18.50734, 73.82875], [18.51202, 73.83803], [18.51628, 73.84445], [18.52012, 73.84761], [18.52279, 73.85349], [18.52759, 73.85693], [18.53006, 73.86543], [18.52972, 73.87257], [18.53275, 73.87779], [18.54078, 73.88359], [18.54537, 73.88665], [18.54477, 73.90589], [18.55713, 73.90870]] },
  { name: 'Pink Line', color: '#E52592', path: [[18.58403, 73.69489], [18.58788, 73.70230], [18.59445, 73.70970], [18.59658, 73.71720], [18.59456, 73.72748], [18.59256, 73.73714], [18.59095, 73.74632], [18.59068, 73.75747], [18.57940, 73.76177], [18.57982, 73.76161], [18.57444, 73.77154], [18.56991, 73.77488], [18.56418, 73.77942], [18.55874, 73.79123], [18.55030, 73.80817], [18.54621, 73.82006], [18.53661, 73.83649], [18.53257, 73.84226], [18.53248, 73.84915], [18.52759, 73.85693]] },
];

/** "Exit A · College Road" → "A"; "Gate 2 · Paud Road" → "2". */
export function shortExit(exitLabel: string): string {
  return exitLabel.split(' · ')[0].replace(/^(Exit|Gate)\s+/i, '');
}
