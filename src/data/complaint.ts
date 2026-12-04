import type { AuditReportItem } from './stations';

export type Authority = 'PMC' | 'Maha Metro';
export type ComplaintLanguage = 'en' | 'mr' | 'hi';

export interface ComplaintDraft {
  subject: string;
  impact: string;
  action: string;
}

/** Who a complaint goes to. Maha Metro's details are from punemetrorail.org; PMC's are the
 *  publicly listed PMC CARE contacts: the user always sees and confirms the address before sending. */
export const AUTHORITIES: Record<Authority, { full: string; email: string; phone: string; web: string }> = {
  PMC: {
    full: 'The Commissioner, Pune Municipal Corporation',
    email: 'feedback@punecorporation.org',
    phone: '1800 1030 222',
    web: 'https://complaint.punecorporation.org',
  },
  'Maha Metro': {
    full: 'The Managing Director, Maha Metro (Pune)',
    email: 'customercare.pmrp@mahametro.org',
    phone: '1800 270 5501',
    web: 'https://punemetrorail.org/customer-care',
  },
};

const clip = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;

/** The plain-text body used for copy, mailto, Gmail and the agent. */
export function complaintBody(report: AuditReportItem, draft: ComplaintDraft, authority: Authority, recordedText: string): string {
  const rows = (report.hazards ?? []).map((h, i) => `${i + 1}. ${h.type}: severity ${h.severity}/5, clip ${clip(h.timestamp_sec)}\n   ${h.description}`);
  return [
    `To: ${AUTHORITIES[authority].full}`,
    '',
    `Location: ${report.stationName}, ${report.exitLabel}${report.lat && report.lng ? ` (${report.lat.toFixed(4)}, ${report.lng.toFixed(4)})` : ''}`,
    `Recorded: ${recordedText}`,
    '',
    'Hazards:',
    ...(rows.length ? rows : ['None recorded.']),
    '',
    `Impact: ${draft.impact}`,
    '',
    `Requested action: ${draft.action}`,
    '',
    'Submitted via Stroll (community walkability audit).',
  ].join('\n');
}
