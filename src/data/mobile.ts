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
