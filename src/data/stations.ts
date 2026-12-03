export type MetroLine = 'Purple Line' | 'Aqua Line';

export type TabId = 'record' | 'map' | 'reports';

export interface MetroStationExit {
  id: string;
  stationName: string;
  exitLabel: string;
  line: MetroLine;
  neighborhood: string;
  corridorX: number;
  corridorY: number;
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
  line: MetroLine;
  focusAreas: string[];
  notes: string;
  createdAt: string;
  status: 'Draft' | 'Queued';
}

export const PUNE_METRO_EXITS: MetroStationExit[] = [
  {
    id: 'shivajinagar-gate-a',
    stationName: 'Shivajinagar',
    exitLabel: 'Gate A · College Road',
    line: 'Purple Line',
    neighborhood: 'Shivajinagar',
    corridorX: 48,
    corridorY: 38,
  },
  {
    id: 'civil-court-gate-1',
    stationName: 'District Court',
    exitLabel: 'Gate 1 · Interchange Plaza',
    line: 'Purple Line',
    neighborhood: 'Kasba Peth',
    corridorX: 54,
    corridorY: 50,
  },
  {
    id: 'swargate-gate-b',
    stationName: 'Swargate',
    exitLabel: 'Gate B · Jedhe Chowk',
    line: 'Purple Line',
    neighborhood: 'Swargate',
    corridorX: 52,
    corridorY: 76,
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
