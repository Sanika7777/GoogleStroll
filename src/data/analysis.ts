export const MAX_VIDEO_DURATION_SECONDS = 30;
export const MAX_VIDEO_SIZE_BYTES = 100 * 1024 * 1024;

export const ALLOWED_VIDEO_TYPES = [
  'video/mp4',
  'video/quicktime',
  'video/webm',
] as const;

export const AFFECTED_GROUPS = [
  'wheelchair',
  'elderly',
  'pram',
  'visually_impaired',
] as const;

export type AffectedGroup = (typeof AFFECTED_GROUPS)[number];

export const AFFECTED_GROUP_LABELS: Record<AffectedGroup, string> = {
  wheelchair: 'Wheelchair users',
  elderly: 'Elderly people',
  pram: 'Parents with prams',
  visually_impaired: 'Visually impaired pedestrians',
};

export function formatAffectedGroups(groups: AffectedGroup[]): string {
  return groups.length
    ? groups.map((group) => AFFECTED_GROUP_LABELS[group]).join(', ')
    : 'Not specified';
}

export interface HazardFinding {
  type: string;
  severity: number;
  timestamp_sec: number;
  description: string;
  affects: AffectedGroup[];
  confirmations?: number;
}

export interface AnalysisResult {
  is_footpath_video: true;
  walkability_score: number;
  summary: string;
  hazards: HazardFinding[];
}

export function validateAnalysisResult(
  value: unknown,
  durationSeconds: number,
): AnalysisResult {
  if (!value || typeof value !== 'object') {
    throw new Error('Gemini returned an invalid analysis response.');
  }

  const result = value as Record<string, unknown>;
  if (result.is_footpath_video !== true) {
    throw new Error('This video was not recognized as a footpath video.');
  }
  if (
    !Number.isInteger(result.walkability_score) ||
    (result.walkability_score as number) < 0 ||
    (result.walkability_score as number) > 100
  ) {
    throw new Error('Gemini returned an invalid walkability score.');
  }
  if (
    typeof result.summary !== 'string' ||
    result.summary.trim().length === 0 ||
    result.summary.length > 2000
  ) {
    throw new Error('Gemini returned an invalid analysis summary.');
  }
  if (!Array.isArray(result.hazards) || result.hazards.length > 100) {
    throw new Error('Gemini returned an invalid hazards list.');
  }

  const hazards = result.hazards.map((item): HazardFinding => {
    if (!item || typeof item !== 'object') {
      throw new Error('Gemini returned an invalid hazard.');
    }

    const hazard = item as Record<string, unknown>;
    if (
      typeof hazard.type !== 'string' ||
      hazard.type.trim().length === 0 ||
      hazard.type.length > 100 ||
      !Number.isInteger(hazard.severity) ||
      (hazard.severity as number) < 1 ||
      (hazard.severity as number) > 5 ||
      typeof hazard.timestamp_sec !== 'number' ||
      !Number.isFinite(hazard.timestamp_sec) ||
      hazard.timestamp_sec < 0 ||
      hazard.timestamp_sec > durationSeconds ||
      typeof hazard.description !== 'string' ||
      hazard.description.trim().length === 0 ||
      hazard.description.length > 1000 ||
      !Array.isArray(hazard.affects) ||
      !hazard.affects.every((group) =>
        AFFECTED_GROUPS.includes(group as AffectedGroup),
      )
    ) {
      throw new Error('Gemini returned an invalid hazard.');
    }

    return {
      type: hazard.type.trim(),
      severity: hazard.severity as number,
      timestamp_sec: hazard.timestamp_sec,
      description: hazard.description.trim(),
      affects: hazard.affects as AffectedGroup[],
    };
  });

  return {
    is_footpath_video: true,
    walkability_score: result.walkability_score as number,
    summary: result.summary.trim(),
    hazards,
  };
}
