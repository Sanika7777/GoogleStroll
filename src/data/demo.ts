import type { AffectedGroup, AnalysisResult } from './analysis';
import { PUNE_METRO_EXITS, type AuditReportItem, type MappedHazard } from './stations';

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
      reportedBy: report.mine ? 'Your report' : `Reported by ${report.authorName ?? 'a commuter'}`,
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
