import { useEffect, useId, useRef, type ReactNode } from 'react';

const SPARK = 'M16 2 C17 11 21 15 30 16 C21 17 17 21 16 30 C15 21 11 17 2 16 C11 15 15 11 16 2Z';

/** Brand mark: four-colour Google sparkle. */
export function GoogleSpark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d={SPARK} fill="#4285F4" />
      <path d="M16 2 C17 11 21 15 30 16 L16 16Z" fill="#EA4335" />
      <path d="M30 16 C21 17 17 21 16 30 L16 16Z" fill="#FBBC04" />
      <path d="M16 30 C15 21 11 17 2 16 L16 16Z" fill="#34A853" />
    </svg>
  );
}

/** Gemini sparkle: used only where AI did the work. */
export function GeminiSpark({ size = 18, white = false, className }: { size?: number; white?: boolean; className?: string }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className={className} style={{ flexShrink: 0 }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3186FF" />
          <stop offset="0.6" stopColor="#969DFF" />
          <stop offset="1" stopColor="#FC413D" />
        </linearGradient>
      </defs>
      <path d={SPARK} fill={white ? '#fff' : `url(#${id})`} />
    </svg>
  );
}

function Stroke({ size = 22, width = 2, children }: { size?: number; width?: number; children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

export const HomeIcon = () => <Stroke><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" /></Stroke>;
export const MapIcon = () => <Stroke><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z" /><path d="M9 4v14M15 6v14" /></Stroke>;
export const ReportsIcon = () => <Stroke><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5M10 13h6M10 17h6" /></Stroke>;
export const ExitsIcon = () => <Stroke><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></Stroke>;
export const VideoIcon = ({ size = 20 }: { size?: number }) => <Stroke size={size} width={2.2}><rect x="3" y="6" width="13" height="12" rx="2" /><path d="M16 10l5-3v10l-5-3z" /></Stroke>;
export const BackIcon = () => <Stroke><path d="M15 5l-7 7 7 7" /></Stroke>;
export const CloseIcon = () => <Stroke><path d="M6 6l12 12M18 6L6 18" /></Stroke>;
export const FlashIcon = () => <Stroke><path d="M13 2L4 14h7l-1 8 9-12h-7z" /></Stroke>;
export const UploadIcon = () => <Stroke><path d="M12 16V4M7 9l5-5 5 5M4 20h16" /></Stroke>;
export const FlipIcon = () => <Stroke><path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5" /></Stroke>;
export const SearchIcon = () => <Stroke size={20}><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></Stroke>;
export const LocateIcon = () => <Stroke><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></Stroke>;
export const ShareIcon = () => <Stroke><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" /></Stroke>;
export const CheckIcon = ({ size = 16 }: { size?: number }) => <Stroke size={size} width={2.6}><path d="M5 12.5l4.5 4.5L19 7.5" /></Stroke>;
export const PinIcon = ({ size = 14 }: { size?: number }) => <Stroke size={size} width={2.4}><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></Stroke>;
export const SpeakerIcon = ({ on }: { on: boolean }) => <Stroke size={18}><path d="M4 9v6h4l5 4V5L8 9z" />{on ? <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" /> : <path d="M17 9l5 6M22 9l-5 6" />}</Stroke>;
export const ArrowIcon = ({ size = 16 }: { size?: number }) => <Stroke size={size} width={2.4}><path d="M5 12h14M13 6l6 6-6 6" /></Stroke>;

/** Google brand colours: blue, red, yellow, green. All coloured text uses these; Gemini gradients stay on surfaces, borders and AI buttons. */
export const GOOGLE_COLORS = ['#4285F4', '#EA4335', '#FBBC04', '#34A853'] as const;
/** For small text: yellow fails contrast on white below display sizes, so labels cycle blue, red, green. */
export const googleLabel = (i: number) => (['#4285F4', '#EA4335', '#34A853'] as const)[i % 3];

/** Display text coloured word by word like the Google wordmark: blue, red, green, yellow. */
export function GoogleWords({ text, start = 0 }: { text: string; start?: number }) {
  const order = ['#4285F4', '#EA4335', '#34A853', '#FBBC04'];
  return <>{text.split(' ').map((word, i) => <span key={i} style={{ color: order[(start + i) % 4] }}>{i ? ' ' : ''}{word}</span>)}</>;
}

export const CopyIcon = () => <Stroke size={20}><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></Stroke>;

/** Design-system score tones: Good 70–100, Fair 40–69, Poor 0–39. */
export function tone(score: number) {
  if (score >= 70) return { word: 'Good', ring: '#34A853', track: '#E6F4EA', text: '#146C2E', bg: '#E6F4EA' } as const;
  if (score >= 40) return { word: 'Fair', ring: '#FBBC04', track: '#FEF7E0', text: '#7A5900', bg: '#FEF7E0' } as const;
  return { word: 'Poor', ring: '#EA4335', track: '#FCE8E6', text: '#B3261E', bg: '#FCE8E6' } as const;
}

/** Severity chips: Low 1–2, Medium 3, High 4, Severe 5. */
export function severity(level: number) {
  if (level >= 5) return { word: 'Severe', short: 'Severe', pin: '#EA4335', bg: '#FCE8E6', text: '#B3261E' } as const;
  if (level === 4) return { word: 'High', short: 'High', pin: '#EA4335', bg: '#FCE8E6', text: '#B3261E' } as const;
  if (level === 3) return { word: 'Medium', short: 'Med', pin: '#FBBC04', bg: '#FEF7E0', text: '#7A5900' } as const;
  return { word: 'Low', short: 'Low', pin: '#34A853', bg: '#E6F4EA', text: '#146C2E' } as const;
}

export function Chip({ bg, color, children }: { bg: string; color: string; children: ReactNode }) {
  return <span className="shrink-0 rounded-xl px-2.5 py-1 text-[12px] font-semibold leading-4" style={{ background: bg, color }}>{children}</span>;
}

export function GeminiNote({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <div className="flex items-start gap-2.5 rounded-2xl bg-ai-tint p-3">
      <GeminiSpark className="mt-px" />
      <div className="min-w-0 text-[13px] leading-[1.45]">
        {label && <p className="mb-0.5 text-[11px] font-semibold tracking-[0.4px] text-primary">{label}</p>}
        {children}
      </div>
    </div>
  );
}

export function formatClip(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function AutoText({ value, onChange, label, className }: { value: string; onChange: (v: string) => void; label: string; className: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);
  return <textarea ref={ref} aria-label={label} rows={1} maxLength={2000} value={value} onChange={(e) => onChange(e.target.value)} className={`w-full resize-none overflow-hidden bg-transparent outline-none ${className}`} />;
}

/** "3 Dec 2026, 2:41 PM" (full) or "Today, 2:41 PM". */
export function formatWhen(date: Date, full = false) {
  const time = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const today = date.toDateString() === new Date().toDateString();
  const day = full || !today ? date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(full ? { year: 'numeric' } : {}) }) : 'Today';
  return `${day}, ${time}`;
}
