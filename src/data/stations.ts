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
  corridorX?: number;
  corridorY?: number;
  lat?: number | null;
  lng?: number | null;
}

export interface AuditFocusOption {
  id: string;
  label: string;
  description: string;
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
}

export const PUNE_METRO_EXITS: MetroStationExit[] = [
  {
    id: 'civil-court-exit-b',
    stationName: 'Civil Court',
    exitLabel: 'Exit B',
    line: 'Purple Line',
    neighborhood: 'Shivaji Road',
    corridorX: 54,
    corridorY: 45,
  },
  {
    id: 'shivajinagar-exit-a',
    stationName: 'Shivajinagar',
    exitLabel: 'Exit A · College Road',
    line: 'Purple Line',
    neighborhood: 'Shivajinagar',
    corridorX: 28,
    corridorY: 36,
  },
  {
    id: 'budhwar-peth-exit-2',
    stationName: 'Budhwar Peth',
    exitLabel: 'Exit 2',
    line: 'Purple Line',
    neighborhood: 'Budhwar Peth',
    corridorX: 70,
    corridorY: 60,
  },
  {
    id: 'mandai-exit-1',
    stationName: 'Mandai',
    exitLabel: 'Exit 1',
    line: 'Purple Line',
    neighborhood: 'Mandai',
    corridorX: 40,
    corridorY: 78,
  },
  {
    id: 'civil-court-exit-a',
    stationName: 'Civil Court',
    exitLabel: 'Exit A',
    line: 'Purple Line',
    neighborhood: 'Shivaji Road',
    corridorX: 52,
    corridorY: 43,
  },
  {
    id: 'civil-court-exit-c',
    stationName: 'Civil Court',
    exitLabel: 'Exit C',
    line: 'Aqua Line',
    neighborhood: 'Shivaji Road',
    corridorX: 56,
    corridorY: 43,
  },
  {
    id: 'civil-court-exit-d',
    stationName: 'Civil Court',
    exitLabel: 'Exit D',
    line: 'Aqua Line',
    neighborhood: 'Shivaji Road',
    corridorX: 56,
    corridorY: 47,
  },
  {
    id: 'swargate-gate-b',
    stationName: 'Swargate',
    exitLabel: 'Gate B · Jedhe Chowk',
    line: 'Purple Line',
    neighborhood: 'Swargate',
    corridorX: 26,
    corridorY: 68,
  },
  {
    id: 'vanaz-gate-2',
    stationName: 'Vanaz',
    exitLabel: 'Gate 2 · Paud Road',
    line: 'Aqua Line',
    neighborhood: 'Kothrud',
    corridorX: 16,
    corridorY: 62,
  },
  {
    id: 'deccan-gate-1',
    stationName: 'Deccan Gymkhana',
    exitLabel: 'Gate 1 · JM Road Side',
    line: 'Aqua Line',
    neighborhood: 'Deccan',
    corridorX: 34,
    corridorY: 56,
  },
  {
    id: 'ruby-hall-gate-2',
    stationName: 'Ruby Hall Clinic',
    exitLabel: 'Gate 2 · Sassoon Road',
    line: 'Aqua Line',
    neighborhood: 'Sangamwadi',
    corridorX: 78,
    corridorY: 42,
  },
];

export const AUDIT_FOCUS_OPTIONS: AuditFocusOption[] = [
  {
    id: 'footpath-width',
    label: 'Footpath Continuity',
    description: 'Clear walking width and obstruction checks',
  },
  {
    id: 'crossing-safety',
    label: 'Pedestrian Crossing',
    description: 'Zebra markings, curb ramps, and signal wait time',
  },
  {
    id: 'tactile-paving',
    label: 'Accessible Surface',
    description: 'Tactile tiles, level transitions, and drainage grates',
  },
  {
    id: 'evening-lighting',
    label: 'Street Lighting',
    description: 'Exit illumination and shaded canopy coverage',
  },
];
