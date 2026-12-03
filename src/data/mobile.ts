import type { MetroStationExit } from './stations';

export interface ExitSnapshot extends MetroStationExit {
  walkabilityScore: number;
  openHazards: number;
  wheelchairScore: number;
  elderlyScore: number;
  pramScore: number;
  lowVisionScore: number;
  distanceMeters: number;
}

export const EXIT_SNAPSHOTS: ExitSnapshot[] = [
  {
    id: 'civil-court-exit-a',
    stationName: 'Civil Court',
    exitLabel: 'Exit A',
    line: 'Purple Line',
    neighborhood: 'Shivaji Road',
    walkabilityScore: 66,
    openHazards: 1,
    wheelchairScore: 62,
    elderlyScore: 65,
    pramScore: 64,
    lowVisionScore: 70,
    distanceMeters: 80,
    corridorX: 52,
    corridorY: 43,
  },
  {
    id: 'civil-court-exit-b',
    stationName: 'Civil Court',
    exitLabel: 'Exit B',
    line: 'Purple Line',
    neighborhood: 'Shivaji Road',
    walkabilityScore: 54,
    openHazards: 3,
    wheelchairScore: 42,
    elderlyScore: 51,
    pramScore: 49,
    lowVisionScore: 67,
    distanceMeters: 80,
    corridorX: 54,
    corridorY: 45,
  },
  {
    id: 'civil-court-exit-c',
    stationName: 'Civil Court',
    exitLabel: 'Exit C',
    line: 'Aqua Line',
    neighborhood: 'Shivaji Road',
    walkabilityScore: 61,
    openHazards: 2,
    wheelchairScore: 56,
    elderlyScore: 60,
    pramScore: 59,
    lowVisionScore: 64,
    distanceMeters: 100,
    corridorX: 56,
    corridorY: 43,
  },
  {
    id: 'civil-court-exit-d',
    stationName: 'Civil Court',
    exitLabel: 'Exit D',
    line: 'Aqua Line',
    neighborhood: 'Shivaji Road',
    walkabilityScore: 73,
    openHazards: 1,
    wheelchairScore: 70,
    elderlyScore: 72,
    pramScore: 73,
    lowVisionScore: 76,
    distanceMeters: 130,
    corridorX: 56,
    corridorY: 47,
  },
  {
    id: 'shivajinagar-exit-a',
    stationName: 'Shivajinagar',
    exitLabel: 'Exit A · College Road',
    line: 'Purple Line',
    neighborhood: 'Shivajinagar',
    walkabilityScore: 78,
    openHazards: 1,
    wheelchairScore: 76,
    elderlyScore: 79,
    pramScore: 78,
    lowVisionScore: 80,
    distanceMeters: 350,
    corridorX: 28,
    corridorY: 36,
  },
  {
    id: 'budhwar-peth-exit-2',
    stationName: 'Budhwar Peth',
    exitLabel: 'Exit 2',
    line: 'Purple Line',
    neighborhood: 'Budhwar Peth',
    walkabilityScore: 31,
    openHazards: 2,
    wheelchairScore: 22,
    elderlyScore: 34,
    pramScore: 27,
    lowVisionScore: 42,
    distanceMeters: 1100,
    corridorX: 70,
    corridorY: 60,
  },
  {
    id: 'mandai-exit-1',
    stationName: 'Mandai',
    exitLabel: 'Exit 1',
    line: 'Purple Line',
    neighborhood: 'Mandai',
    walkabilityScore: 72,
    openHazards: 0,
    wheelchairScore: 69,
    elderlyScore: 74,
    pramScore: 70,
    lowVisionScore: 76,
    distanceMeters: 1400,
    corridorX: 40,
    corridorY: 78,
  },
];

export const ACCESSIBILITY_PREFERENCES = [
  { id: 'wheelchair', label: 'Wheelchair', icon: '♿' },
  { id: 'elderly', label: 'Elderly', icon: '♡' },
  { id: 'pram', label: 'Pram', icon: '♧' },
  { id: 'visually_impaired', label: 'Low vision', icon: '◉' },
] as const;

export function scoreTone(score: number): {
  label: 'Good' | 'Fair' | 'Poor';
  color: string;
  surface: string;
} {
  if (score >= 70) return { label: 'Good', color: '#34a853', surface: '#e8f5e9' };
  if (score >= 40) return { label: 'Fair', color: '#b77900', surface: '#fff8e1' };
  return { label: 'Poor', color: '#ea4335', surface: '#fce8e6' };
}

export function formatDistance(meters: number): string {
  return meters < 1000 ? `${meters}m` : `${(meters / 1000).toFixed(1)}km`;
}
