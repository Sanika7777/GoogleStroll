import type { AffectedGroup, AnalysisResult } from './analysis';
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

type Peril = [type: string, severity: number, clipSecond: number, confirmations: number, description: string, affects: AffectedGroup[]];

/** Builds a sample community report pinned to a station exit (map-only; not shown in "My reports"). */
function community(stationId: string, days: number, score: number, status: AuditReportItem['status'], summary: string, perils: Peril[]): AuditReportItem {
  const exit = PUNE_METRO_EXITS.find((item) => item.id === stationId)!;
  return {
    id: `community-${stationId}`,
    stationId,
    stationName: exit.stationName,
    exitLabel: exit.exitLabel,
    line: exit.line,
    focusAreas: [],
    notes: '',
    createdAt: daysAgo(days, 10, 15),
    recordedAt: daysAgo(days, 10, 15),
    clipDurationSeconds: 30,
    status,
    walkabilityScore: score,
    summary,
    isDemo: true,
    hazards: perils.map(([type, severity, timestamp_sec, confirmations, description, affects]) => ({ type, severity, timestamp_sec, confirmations, description, affects })),
    fixedHazardIds: status === 'Fixed' ? perils.map((_, i) => `community-${stationId}-hazard-${i}`) : undefined,
  };
}

const ALL: AffectedGroup[] = ['wheelchair', 'elderly', 'pram', 'visually_impaired'];

// Sample incident reports from other commuters around stations on all three lines.
export const COMMUNITY_REPORTS: AuditReportItem[] = [
  community('swargate-gate-b', 1, 36, 'Sent', 'Hawkers and an open drain crowd the exit towards Jedhe Chowk.', [
    ['Open drain', 5, 8, 14, 'Uncovered storm drain about 40 cm wide along the footpath edge.', ALL],
    ['Vendors blocking footpath', 3, 19, 9, 'Stalls leave less than 60 cm of walking width.', ['wheelchair', 'pram']],
  ]),
  community('deccan-gate-1', 3, 62, 'Seen', 'Mostly clear, but the JM Road crossing has no kerb ramp.', [
    ['No kerb ramp', 4, 12, 6, 'A 15 cm kerb at the JM Road crossing with no ramp.', ['wheelchair', 'pram', 'elderly']],
  ]),
  community('pune-railway-station-main', 0, 29, 'Sent', 'Auto-rickshaw queue and broken paving make the station link hard to walk.', [
    ['Autos parked on footpath', 4, 6, 21, 'Rickshaws park across the footpath at the exit.', ['wheelchair', 'pram', 'visually_impaired']],
    ['Broken paving slab', 4, 15, 12, 'Several cracked slabs with 5 cm drops.', ['wheelchair', 'elderly', 'pram']],
    ['No tactile paving', 2, 24, 3, 'Tactile guide strip ends at the exit stairs.', ['visually_impaired']],
  ]),
  community('pmc-main', 2, 58, 'In progress', 'Footpath under repair beside the river bridge approach.', [
    ['Construction debris', 3, 10, 5, 'Sand and rubble from repair work spill onto the path.', ['wheelchair', 'pram', 'elderly']],
  ]),
  community('ruby-hall-gate-2', 4, 70, 'Seen', 'Good width; one missing drain cover near the hospital gate.', [
    ['Missing drain cover', 4, 9, 8, 'An open manhole near the hospital entrance gate.', ALL],
  ]),
  community('kalyani-nagar-main', 5, 47, 'Sent', 'Footpath disappears for a stretch near the exit.', [
    ['Footpath missing', 5, 14, 10, 'No footpath for about 50 m; people walk in the traffic lane.', ALL],
  ]),
  community('vanaz-gate-2', 7, 66, 'Fixed', 'Paud Road side is now level after resurfacing.', [
    ['Uneven paving', 2, 11, 2, 'Raised tiles near the gate, since relaid.', ['elderly', 'visually_impaired']],
  ]),
  community('hinjawadi-phase-1-main', 1, 41, 'Sent', 'Office-hour crowding and a steep ramp at the IT park side.', [
    ['Steep ramp', 3, 7, 6, 'Ramp gradient looks steeper than 1:8 with no handrail.', ['wheelchair', 'elderly']],
    ['Two-wheelers on footpath', 4, 18, 11, 'Bikes ride on the footpath to skip the signal.', ALL],
  ]),
  community('pcmc-main', 6, 55, 'Seen', 'Wide but poorly lit footpath towards the bus stand.', [
    ['Broken streetlight', 3, 20, 4, 'Two streetlights out along the bus stand path.', ['elderly', 'visually_impaired']],
  ]),
  community('yerawada-main', 2, 44, 'Sent', 'Exit opens onto a busy road with a faded crossing.', [
    ['Faded zebra crossing', 3, 13, 7, 'Crossing markings barely visible; no pedestrian signal.', ['elderly', 'visually_impaired', 'pram']],
  ]),
  community('balewadi-high-street-main', 3, 74, 'Seen', 'Generally good; a waterlogged dip after rain.', [
    ['Waterlogging', 2, 16, 3, 'A low section holds water after rain.', ['wheelchair', 'pram']],
  ]),
  community('range-hills-main', 8, 52, 'In progress', 'Narrow approach past the military area wall.', [
    ['Narrow footpath', 3, 10, 5, 'Clear width under 1 m for about 30 m.', ['wheelchair', 'pram']],
  ]),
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
