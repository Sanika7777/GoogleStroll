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

/** "just now", "25 min ago", "3 h ago", then relativeDay. */
export function timeAgo(iso: string | undefined, now = new Date()): string {
  if (!iso) return '';
  const minutes = Math.round((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 2) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  return relativeDay(iso, now);
}
