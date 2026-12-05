import type { MetroStationExit } from './stations';

/** Short-lived access problems at an exit, posted by commuters (not Gemini). */
export type AlertKind = 'lift' | 'escalator' | 'gate' | 'other';

export const ALERT_KINDS: Record<AlertKind, string> = {
  lift: 'Lift not working',
  escalator: 'Escalator not working',
  gate: 'Exit closed',
  other: 'Other fault',
};

/** An alert fades after a day unless someone taps "Still out", which restarts the clock. */
export const ALERT_HOURS = 24;
/** Cleared when its reporter says it works again, or this many other people do. */
export const WORKING_VOTES_NEEDED = 2;

export interface StationAlert {
  id: string;
  exitId: string;
  stationName: string;
  exitLabel: string;
  kind: AlertKind;
  note: string;
  createdAt: string;
  expiresAt: string;
  authorName: string;
  mine: boolean;
  stillOut: number;
}

/** Which exit to use instead: a sibling exit of the same station with no active alert.
 *  Lift/escalator/closed problems block step-free use, so any alert at the sibling disqualifies it. */
export function alternativeExit(exitId: string, alerts: StationAlert[], exits: MetroStationExit[]): MetroStationExit | undefined {
  const exit = exits.find((e) => e.id === exitId);
  if (!exit || !alerts.some((a) => a.exitId === exitId)) return undefined;
  return exits.find((e) => e.stationName === exit.stationName && e.id !== exitId && !alerts.some((a) => a.exitId === e.id));
}
