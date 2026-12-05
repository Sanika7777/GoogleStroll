import { GeminiSpark, tone } from './icons';

interface ScoreRingProps {
  /** Undefined = not audited yet: a dashed ring waiting for Gemini. */
  score?: number;
  size?: number;
  caption?: string;
}

export function ScoreRing({ score, size = 84, caption = '/100' }: ScoreRingProps) {
  if (score === undefined) {
    return (
      <div className="flex shrink-0 flex-col items-center justify-center gap-1 rounded-full border-2 border-dashed border-outline" style={{ width: size, height: size }} role="img" aria-label="Not scored yet">
        <GeminiSpark size={Math.round(size / 3.6)} />
        <span className="text-[11px] font-medium leading-none text-muted">not scored</span>
      </div>
    );
  }
  const value = Math.min(100, Math.max(0, Math.round(score)));
  const t = tone(value);
  const stroke = size >= 96 ? 10 : 9;
  const r = size / 2 - stroke / 2 - 1;
  const c = 2 * Math.PI * r;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Walkability ${value} out of 100, ${t.word}`}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={t.track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={t.ring}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(c * value) / 100} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dasharray .6s cubic-bezier(.2,0,0,1)' }}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-bold leading-none" style={{ fontSize: size >= 96 ? 30 : 26 }}>{value}</span>
        <span className="text-[11px] text-muted">{caption}</span>
      </span>
    </div>
  );
}
