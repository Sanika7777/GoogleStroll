import type { AnalysisResult } from './analysis';
import type { AuditReportItem, MappedHazard } from './stations';

export const DEMO_REPORTS: AuditReportItem[] = [
  {
    id: 'demo-civil-court',
    stationId: 'civil-court-exit-b',
    stationName: 'Civil Court',
    exitLabel: 'Exit B',
    line: 'Purple Line',
    focusAreas: ['Footpath continuity', 'Step-free access'],
    notes: 'Sample community audit for the interface preview.',
    createdAt: '3 Dec 2026',
    recordedAt: '2026-12-03T14:41:00',
    clipDurationSeconds: 30,
    status: 'Sent',
    walkabilityScore: 54,
    summary: 'The route is passable in places, but broken paving and a narrow section need attention.',
    isDemo: true,
    hazards: [
      {
        type: 'Broken paving',
        severity: 4,
        timestamp_sec: 8,
        confirmations: 11,
        description: 'Uneven paving breaks the continuous step-free route near the exit.',
        affects: ['wheelchair', 'elderly', 'pram', 'visually_impaired'],
      },
      {
        type: 'Narrow footpath',
        severity: 3,
        timestamp_sec: 17,
        confirmations: 5,
        description: 'The clear walking width narrows where street furniture meets the curb.',
        affects: ['wheelchair', 'elderly', 'pram'],
      },
      {
        type: 'Missing tactile paving',
        severity: 2,
        timestamp_sec: 24,
        confirmations: 3,
        description: 'Tactile guidance is interrupted at the crossing approach.',
        affects: ['visually_impaired'],
      },
    ],
  },
  {
    id: 'demo-shivajinagar',
    stationId: 'shivajinagar-exit-a',
    stationName: 'Shivajinagar',
    exitLabel: 'Exit A · College Road',
    line: 'Purple Line',
    focusAreas: ['Footpath continuity', 'Pedestrian crossing'],
    notes: 'Sample community audit for the interface preview.',
    createdAt: '2 Dec 2026',
    recordedAt: '2026-12-02T09:18:00',
    clipDurationSeconds: 28,
    status: 'Seen',
    walkabilityScore: 78,
    summary: 'Mostly clear walking space with one surface issue to monitor.',
    isDemo: true,
    hazards: [
      {
        type: 'Uneven paving',
        severity: 2,
        timestamp_sec: 11,
        confirmations: 2,
        description: 'A raised tile creates a small bump in the walking route.',
        affects: ['wheelchair', 'elderly', 'pram'],
      },
    ],
  },
  {
    id: 'demo-budhwar-peth',
    stationId: 'budhwar-peth-exit-2',
    stationName: 'Budhwar Peth',
    exitLabel: 'Exit 2',
    line: 'Purple Line',
    focusAreas: ['Step-free access', 'Footpath continuity'],
    notes: 'Sample community audit for the interface preview.',
    createdAt: '1 Dec 2026',
    recordedAt: '2026-12-01T18:02:00',
    clipDurationSeconds: 24,
    status: 'In progress',
    walkabilityScore: 31,
    summary: 'Several accessibility barriers make this route difficult to navigate.',
    isDemo: true,
    hazards: [
      {
        type: 'Blocked curb ramp',
        severity: 5,
        timestamp_sec: 6,
        confirmations: 18,
        description: 'A parked two-wheeler blocks the ramp and forces a detour into the road.',
        affects: ['wheelchair', 'elderly', 'pram', 'visually_impaired'],
      },
      {
        type: 'Open drain cover',
        severity: 4,
        timestamp_sec: 16,
        confirmations: 8,
        description: 'A damaged cover leaves an exposed gap in the footpath.',
        affects: ['wheelchair', 'elderly', 'pram', 'visually_impaired'],
      },
    ],
  },
  {
    id: 'demo-mandai',
    stationId: 'mandai-exit-1',
    stationName: 'Mandai',
    exitLabel: 'Exit 1',
    line: 'Purple Line',
    focusAreas: ['Accessible surface', 'Pedestrian crossing'],
    notes: 'Sample community audit for the interface preview.',
    createdAt: '29 Nov 2026',
    recordedAt: '2026-11-29T11:24:00',
    clipDurationSeconds: 26,
    status: 'Fixed',
    walkabilityScore: 72,
    summary: 'A generally usable route; the reported curb transition has been marked fixed.',
    isDemo: true,
    hazards: [
      {
        type: 'Curb transition',
        severity: 3,
        timestamp_sec: 9,
        confirmations: 7,
        description: 'A steep curb transition makes the crossing difficult for wheels.',
        affects: ['wheelchair', 'elderly', 'pram'],
      },
    ],
    fixedHazardIds: ['demo-mandai-hazard-0'],
  },
];

export function mapReportsToHazards(
  reports: AuditReportItem[],
): MappedHazard[] {
  return reports.flatMap((report) =>
    (report.hazards ?? []).map((hazard, index) => {
      const id = `${report.id}-hazard-${index}`;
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
    };
    }),
  );
}

export function createMockAnalysis(durationSeconds: number): AnalysisResult {
  const timestamp = (seconds: number) =>
    Math.min(seconds, Math.max(0, Math.floor(durationSeconds) - 1));
  return {
    is_footpath_video: true,
    walkability_score: 68,
    summary:
      'Demo analysis only: an example obstruction and uneven surface are shown so you can review the reporting workflow. Verify all findings against your video.',
    hazards: [
      {
        type: 'Uneven paving',
        severity: 3,
        timestamp_sec: timestamp(6),
        description:
          'Demo finding: a change in paving level may interrupt a smooth walking route.',
        affects: ['wheelchair', 'elderly', 'pram', 'visually_impaired'],
      },
      {
        type: 'Narrow clear width',
        severity: 2,
        timestamp_sec: timestamp(14),
        description:
          'Demo finding: an obstruction may reduce the usable width of the footpath.',
        affects: ['wheelchair', 'pram'],
      },
    ],
  };
}
