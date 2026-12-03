import type { AnalysisResult } from './analysis';
import { PUNE_METRO_EXITS, type AuditReportItem, type MappedHazard } from './stations';

// Sample reports for the interface preview — illustrative, not verified findings.
// Dates are relative to "now" so the demo never looks stale.
const daysAgo = (days: number, hour: number, minute: number) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

export const DEMO_REPORTS: AuditReportItem[] = [
  {
    id: 'demo-civil-court',
    stationId: 'civil-court-exit-b',
    stationName: 'Civil Court',
    exitLabel: 'Exit B',
    line: 'Purple Line',
    focusAreas: ['wheelchair'],
    notes: '',
    createdAt: daysAgo(0, 14, 41),
    recordedAt: daysAgo(0, 14, 41),
    clipDurationSeconds: 30,
    status: 'Sent',
    recipient: 'PMC',
    walkabilityScore: 54,
    summary: 'Narrow footpath, a broken slab and no ramp at the crossing. Wheelchair users would need to step onto the road.',
    isDemo: true,
    lat: 18.52649,
    lng: 73.85700,
    hazards: [
      { type: 'Broken paving slab', severity: 4, timestamp_sec: 11, confirmations: 11, description: 'Cracked slab about 1 m wide with a 6 cm drop, 20 m from the exit stairs.', affects: ['wheelchair', 'elderly', 'pram'] },
      { type: 'No ramp at crossing', severity: 5, timestamp_sec: 17, confirmations: 7, description: 'Kerb height around 20 cm at the Shivaji Road crossing with no ramp or cut.', affects: ['wheelchair', 'pram'] },
      { type: 'Footpath blocked', severity: 3, timestamp_sec: 25, confirmations: 4, description: 'Parked two-wheelers take up most of the footpath width.', affects: ['wheelchair', 'elderly', 'pram', 'visually_impaired'] },
    ],
  },
  {
    id: 'demo-budhwar-peth',
    stationId: 'budhwar-peth-exit-2',
    stationName: 'Budhwar Peth',
    exitLabel: 'Exit 2',
    line: 'Purple Line',
    focusAreas: ['wheelchair'],
    notes: '',
    createdAt: daysAgo(6, 18, 2),
    recordedAt: daysAgo(6, 18, 2),
    clipDurationSeconds: 24,
    status: 'Seen',
    recipient: 'PMC',
    walkabilityScore: 31,
    summary: 'Several barriers make this route difficult. The ramp is blocked and a drain cover is open.',
    isDemo: true,
    hazards: [
      { type: 'Blocked kerb ramp', severity: 5, timestamp_sec: 6, confirmations: 18, description: 'A parked two-wheeler blocks the ramp and forces a detour into the road.', affects: ['wheelchair', 'elderly', 'pram', 'visually_impaired'] },
      { type: 'Open drain cover', severity: 4, timestamp_sec: 16, confirmations: 9, description: 'A damaged cover leaves an exposed gap in the footpath.', affects: ['elderly', 'visually_impaired'] },
    ],
  },
  {
    id: 'demo-mandai',
    stationId: 'mandai-exit-1',
    stationName: 'Mandai',
    exitLabel: 'Exit 1',
    line: 'Purple Line',
    focusAreas: ['pram'],
    notes: '',
    createdAt: daysAgo(12, 11, 24),
    recordedAt: daysAgo(12, 11, 24),
    clipDurationSeconds: 26,
    status: 'In progress',
    recipient: 'Maha Metro',
    walkabilityScore: 72,
    summary: 'A generally usable route; the steep kerb transition at the market crossing is being repaired.',
    isDemo: true,
    hazards: [
      { type: 'Steep kerb transition', severity: 3, timestamp_sec: 9, confirmations: 7, description: 'A steep kerb transition makes the crossing difficult for wheels.', affects: ['wheelchair', 'elderly', 'pram'] },
    ],
  },
  {
    id: 'demo-shivajinagar',
    stationId: 'shivajinagar-exit-a',
    stationName: 'Shivajinagar',
    exitLabel: 'Exit A · College Road',
    line: 'Purple Line',
    focusAreas: ['visually_impaired'],
    notes: '',
    createdAt: daysAgo(30, 9, 18),
    recordedAt: daysAgo(30, 9, 18),
    clipDurationSeconds: 28,
    status: 'Fixed',
    recipient: 'PMC',
    walkabilityScore: 78,
    summary: 'Mostly clear walking space. The faded zebra crossing has since been repainted.',
    isDemo: true,
    hazards: [
      { type: 'Faded zebra crossing', severity: 2, timestamp_sec: 11, confirmations: 2, description: 'Crossing markings are barely visible at the College Road junction.', affects: ['elderly', 'visually_impaired'] },
      { type: 'Raised tile', severity: 2, timestamp_sec: 19, confirmations: 1, description: 'A raised tile creates a small trip edge in the walking route.', affects: ['elderly', 'visually_impaired'] },
    ],
    fixedHazardIds: ['demo-shivajinagar-hazard-0', 'demo-shivajinagar-hazard-1'],
  },
];

export function mapReportsToHazards(
  reports: AuditReportItem[],
): MappedHazard[] {
  return reports.flatMap((report) =>
    (report.hazards ?? []).map((hazard, index) => {
      const id = `${report.id}-hazard-${index}`;
      const station = PUNE_METRO_EXITS.find((item) => item.id === report.stationId);
      const origin = { lat: report.lat ?? station?.lat ?? 18.5265, lng: report.lng ?? station?.lng ?? 73.857 };
      // Spread a report's hazards along the walk (~30–70 m) so pins don't stack.
      const angle = index * 2.4 + report.id.length;
      const radius = 0.00028 + index * 0.00016;
      return {
      id,
      auditId: report.id,
      stationId: report.stationId,
      type: hazard.type,
      severity: hazard.severity,
      timestampSeconds: hazard.timestamp_sec,
      description: hazard.description,
      affects: hazard.affects,
      stationName: report.stationName,
      exitLabel: report.exitLabel,
      line: report.line,
      createdAt: report.createdAt,
      status: report.status,
      confirmations: report.hazardConfirmations?.[id] ?? hazard.confirmations ?? 0,
      isFixed: report.fixedHazardIds?.includes(id) ?? false,
      lat: origin.lat + Math.sin(angle) * radius,
      lng: origin.lng + Math.cos(angle) * radius,
      recordedAt: report.recordedAt,
    };
    }),
  );
}

export function createMockAnalysis(durationSeconds: number): AnalysisResult {
  const at = (seconds: number) => Math.min(seconds, Math.max(0, Math.floor(durationSeconds) - 1));
  return {
    is_footpath_video: true,
    walkability_score: 68,
    summary: 'Sample findings — uneven paving and a narrowed section near the exit. Wheelchair and pram users may need to step off the footpath.',
    hazards: [
      { type: 'Uneven paving', severity: 3, timestamp_sec: at(6), description: 'A change in paving level interrupts a smooth, step-free route.', affects: ['wheelchair', 'elderly', 'pram', 'visually_impaired'] },
      { type: 'Narrow clear width', severity: 2, timestamp_sec: at(14), description: 'Street furniture reduces the usable width of the footpath.', affects: ['wheelchair', 'pram'] },
    ],
  };
}
