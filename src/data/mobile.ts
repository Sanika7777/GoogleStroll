/** Sample exit scorecards (demo data, not verified measurements). */
export interface ExitSnapshot {
  id: string;
  walkabilityScore: number;
  /** Weekly walkability, oldest → newest (8 weeks). */
  trend: number[];
  /** Wheelchair, Elderly, Pram, Low vision. */
  groupScores: [number, number, number, number];
  audits: number;
  openHazards: number;
  fixed: number;
  distanceMeters: number;
  summary: string;
}

export const EXIT_SNAPSHOTS: ExitSnapshot[] = [
  { id: 'civil-court-exit-a', walkabilityScore: 71, trend: [40, 44, 52, 55, 60, 63, 68, 71], groupScores: [64, 72, 70, 78], audits: 18, openHazards: 2, fixed: 5, distanceMeters: 60, summary: 'Wide paved footpath with a working ramp. Parking near the gate narrows it in the evening.' },
  { id: 'civil-court-exit-b', walkabilityScore: 54, trend: [62, 60, 58, 57, 55, 52, 55, 54], groupScores: [31, 52, 40, 66], audits: 24, openHazards: 3, fixed: 1, distanceMeters: 80, summary: 'Broken slab near the stairs and no kerb ramp at the crossing. Worse for wheelchairs and prams.' },
  { id: 'civil-court-exit-c', walkabilityScore: 38, trend: [50, 47, 45, 41, 40, 39, 37, 38], groupScores: [18, 30, 22, 40], audits: 9, openHazards: 6, fixed: 0, distanceMeters: 110, summary: 'No continuous footpath for 60 m. People walk on the road beside traffic.' },
  { id: 'civil-court-exit-d', walkabilityScore: 82, trend: [70, 72, 75, 76, 79, 80, 81, 82], groupScores: [85, 82, 84, 77], audits: 12, openHazards: 1, fixed: 4, distanceMeters: 130, summary: 'Recently resurfaced with tactile paving and ramps. Best exit for accessible trips.' },
  { id: 'shivajinagar-exit-a', walkabilityScore: 78, trend: [66, 68, 70, 71, 73, 75, 77, 78], groupScores: [74, 79, 77, 82], audits: 15, openHazards: 0, fixed: 2, distanceMeters: 1000, summary: 'Level, wide footpath along College Road. The faded zebra crossing was repainted.' },
  { id: 'budhwar-peth-exit-2', walkabilityScore: 31, trend: [38, 36, 35, 33, 34, 32, 31, 31], groupScores: [22, 34, 27, 42], audits: 11, openHazards: 2, fixed: 0, distanceMeters: 630, summary: 'Ramp blocked by parked two-wheelers and an open drain cover next to the exit.' },
  { id: 'mandai-exit-1', walkabilityScore: 72, trend: [58, 60, 61, 64, 66, 69, 70, 72], groupScores: [69, 74, 70, 76], audits: 8, openHazards: 1, fixed: 1, distanceMeters: 1500, summary: 'Generally usable route. A steep kerb transition at the market crossing is being repaired.' },
];

export function snapshotFor(id: string): ExitSnapshot {
  return EXIT_SNAPSHOTS.find((item) => item.id === id) ?? {
    id,
    walkabilityScore: 58,
    trend: [58, 58, 58, 58, 58, 58, 58, 58],
    groupScores: [55, 58, 56, 61],
    audits: 0,
    openHazards: 0,
    fixed: 0,
    distanceMeters: 0,
    summary: 'No community audits yet. Record a 30-second walk to score this exit.',
  };
}

export const ACCESSIBILITY_PREFERENCES = [
  { id: 'wheelchair', label: 'Wheelchair' },
  { id: 'elderly', label: 'Elderly' },
  { id: 'pram', label: 'Pram' },
  { id: 'visually_impaired', label: 'Low vision' },
] as const;

export function formatDistance(meters: number): string {
  return meters < 1000 ? `${meters} m` : `${(meters / 1000).toFixed(1)} km`;
}

/** "today", "yesterday", "6 days ago". */
export function relativeDay(iso: string | undefined, now = new Date()): string {
  if (!iso) return '';
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((day(now) - day(new Date(iso))) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 30) return `${days} days ago`;
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
