import { scoreTone } from '../data/mobile';

interface ScoreRingProps {
  score: number;
  size?: number;
  label?: string;
  valueLabel?: string;
}

export function ScoreRing({ score, size = 84, label = 'Walkability score', valueLabel = '/ 100' }: ScoreRingProps) {
  const tone = scoreTone(score);
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const clampedScore = Math.min(100, Math.max(0, score));

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label} ${clampedScore} ${valueLabel === '/ 100' ? 'out of 100' : valueLabel}, ${tone.label}`}
    >
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
        <circle cx="40" cy="40" r={radius} fill="none" stroke="#e4e9f0" strokeWidth="7" />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke={tone.color}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clampedScore / 100)}
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        <strong className="font-code text-[21px] leading-none text-[#1f1f1f]">{clampedScore}</strong>
        <span className="mt-1 text-[9px] font-medium text-[#5f6368]">{valueLabel}</span>
      </span>
    </div>
  );
}
