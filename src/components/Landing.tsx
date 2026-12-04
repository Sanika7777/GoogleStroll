import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { signInWithGoogle } from '../data/api';
import { METRO_STATIONS } from '../data/stations';
import { GeminiSpark, GoogleSpark, formatClip, severity } from './icons';
import { ScoreRing } from './ScoreRing';

/* ───────────── dotted pixel illustrations ───────────── */

// '#' = filled cell. Each cell renders as a 2×2 cluster of tiny squares with a few
// deterministic gaps, which gives the dithered "printed" look.
const ART = {
  camera: [
    ' ###########    ##',
    ' #         #   ###',
    ' #   ###   #  ####',
    ' #  #   #  # #####',
    ' #  #   #  # #####',
    ' #   ###   #  ####',
    ' #         #   ###',
    ' ###########    ##',
  ],
  sparkle: [
    '       #       ',
    '       #       ',
    '      ###      ',
    '      ###      ',
    '     #####     ',
    '    #######    ',
    '  ###########  ',
    '###############',
    '  ###########  ',
    '    #######    ',
    '     #####     ',
    '      ###      ',
    '      ###      ',
    '       #       ',
    '       #       ',
  ],
  envelope: [
    '##################',
    '##              ##',
    '# #            # #',
    '#  #          #  #',
    '#   #        #   #',
    '#    #      #    #',
    '#     ##  ##     #',
    '#       ##       #',
    '#                #',
    '##################',
  ],
  pin: [
    '    #####    ',
    '  ##     ##  ',
    ' #         # ',
    '#           #',
    '#    ###    #',
    '#   #####   #',
    '#    ###    #',
    '#           #',
    ' #         # ',
    '  #       #  ',
    '   #     #   ',
    '    #   #    ',
    '     # #     ',
    '      #      ',
  ],
};

function DotArt({ art, color, height = 120 }: { art: string[]; color: string; height?: number }) {
  const width = Math.max(...art.map((row) => row.length));
  const dots: Array<[number, number]> = [];
  art.forEach((row, y) =>
    [...row].forEach((cell, x) => {
      if (cell !== '#') return;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        if ((x * 7 + y * 13 + dx * 5 + dy * 11) % 9 !== 0) dots.push([x * 2 + dx, y * 2 + dy]);
      }
    }),
  );
  return (
    <svg viewBox={`0 0 ${width * 2 * 3} ${art.length * 2 * 3}`} style={{ height }} className="w-auto" aria-hidden="true">
      {dots.map(([x, y]) => <rect key={`${x}-${y}`} x={x * 3} y={y * 3} width="2.1" height="2.1" fill={color} />)}
    </svg>
  );
}

/* ───────────── draggable emoji stickers ───────────── */

function Sticker({ emoji, left, top, delay, tilt, label }: { emoji: string; left: string; top: string; delay: number; tilt: number; label: string }) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const start = useRef({ px: 0, py: 0, x: 0, y: 0 });

  function down(event: ReactPointerEvent<HTMLSpanElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    start.current = { px: event.clientX, py: event.clientY, x: offset.x, y: offset.y };
    setDragging(true);
  }
  function move(event: ReactPointerEvent<HTMLSpanElement>) {
    if (!dragging) return;
    setOffset({ x: start.current.x + event.clientX - start.current.px, y: start.current.y + event.clientY - start.current.py });
  }

  return (
    <span
      role="img"
      aria-label={label}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
      className="absolute cursor-grab touch-none select-none active:cursor-grabbing"
      style={{ left, top, transform: `translate(${offset.x}px, ${offset.y}px) scale(${dragging ? 1.25 : 1})`, transition: dragging ? 'none' : 'transform .25s cubic-bezier(.2,0,0,1)', zIndex: dragging ? 10 : 1 }}
    >
      <span className={`sticker-bob flex h-[60px] w-[60px] items-center justify-center rounded-[20px] bg-white text-[32px] shadow-[0_6px_16px_rgba(31,31,31,.14)] ${dragging ? '[animation-play-state:paused]' : ''}`} style={{ animationDelay: `${delay}s`, ['--r' as string]: `${tilt}deg` }}>
        {emoji}
      </span>
    </span>
  );
}

const STICKERS = [
  { emoji: '🦽', label: 'Wheelchair', left: '7%', top: '12%', tilt: -8 },
  { emoji: '🧓', label: 'Elderly person', left: '40%', top: '7%', tilt: 6 },
  { emoji: '👶', label: 'Baby in a pram', left: '73%', top: '14%', tilt: -4 },
  { emoji: '🦯', label: 'White cane', left: '22%', top: '36%', tilt: 9 },
  { emoji: '🚇', label: 'Metro', left: '57%', top: '33%', tilt: 5 },
  { emoji: '🕳️', label: 'Pothole', left: '5%', top: '58%', tilt: -7 },
  { emoji: '🛺', label: 'Auto-rickshaw', left: '40%', top: '57%', tilt: 4 },
  { emoji: '🚧', label: 'Roadworks', left: '75%', top: '55%', tilt: -5 },
];

/* ───────────── numbers ───────────── */

function useStats() {
  const [stats, setStats] = useState<{ audits: number; hazards: number; guardians: number } | null>(null);
  useEffect(() => {
    fetch('/api/stats').then((r) => (r.ok ? r.json() : null)).then(setStats).catch(() => undefined);
  }, []);
  return stats;
}

function CountUp({ value }: { value: number | null }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (value === null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setShown(value);
    const begin = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - begin) / 1100));
      setShown(Math.round(value * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{value === null ? '–' : shown.toLocaleString('en-IN')}</>;
}

/* ───────────── content ───────────── */

const STEPS = [
  { bg: '#C3ECF6', dot: '#4285F4', art: ART.camera, title: 'Walk 30 seconds', body: 'Stand at any Pune Metro exit and film the footpath ahead. GPS picks the exit for you.' },
  { bg: '#F8D8D8', dot: '#EA4335', art: ART.sparkle, title: 'Gemini watches', body: 'Gemini on Google Cloud spots broken slabs, missing ramps, open drains and blocked kerbs, second by second.' },
  { bg: '#FFE7A5', dot: '#E37400', art: ART.envelope, title: 'Send the complaint', body: 'Review what Gemini found, then send a ready complaint to PMC or Maha Metro in English, मराठी or हिंदी.' },
  { bg: '#CCF6C5', dot: '#34A853', art: ART.pin, title: 'Track the fix', body: 'Your report lands on a shared map. Neighbours confirm it, and mark it fixed when it is.' },
];

const EXAMPLE_HAZARDS = [
  { type: 'Broken paving slab', level: 4, at: 11, note: '6 cm drop, 20 m from the stairs' },
  { type: 'No ramp at crossing', level: 5, at: 17, note: '20 cm kerb at Shivaji Road' },
  { type: 'Footpath blocked', level: 3, at: 25, note: 'Parked two-wheelers' },
];

const WORDS = ['Wheelchairs', 'Elderly', 'Prams', 'Low vision', 'Ramps', 'Kerbs', 'Drains', 'Footpaths'];

function GoogleG() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.8c4.3-4 6.9-9.9 6.9-17.2z" />
      <path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.8-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.8-5.8l-7.4-5.8c-2.1 1.4-4.8 2.3-8.4 2.3-6.2 0-11.5-4.2-13.4-9.9l-7.9 6.1C6.6 42.6 14.6 48 24 48z" />
    </svg>
  );
}

function SignInButton({ available, compact }: { available: boolean; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function go() {
    setBusy(true);
    setError('');
    try {
      await signInWithGoogle();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Sign-in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  if (compact) {
    return (
      <button type="button" onClick={() => void go()} disabled={!available || busy} className="h-10 rounded-full bg-ink px-4 text-[14px] font-semibold text-white disabled:opacity-50">
        Sign in
      </button>
    );
  }
  return (
    <div className="flex w-full flex-col gap-2">
      <button type="button" onClick={() => void go()} disabled={!available || busy} className="flex h-14 w-full items-center justify-center gap-3 rounded-full bg-ink text-[16px] font-semibold text-white active:bg-black disabled:opacity-60">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white"><GoogleG /></span>
        {busy ? 'Signing in…' : 'Continue with Google'}
      </button>
      {!available && <p className="text-center text-[12px] text-muted">Sign-in is being set up. Please check back shortly.</p>}
      {error && <p role="alert" className="text-center text-[13px] text-[#B3261E]">{error}</p>}
    </div>
  );
}

export function Landing({ available }: { available: boolean }) {
  const stats = useStats();
  const numbers = [
    { value: METRO_STATIONS.length, label: 'Metro stations', color: '#4285F4' },
    { value: stats?.audits ?? null, label: 'Walks audited', color: '#EA4335' },
    { value: stats?.hazards ?? null, label: 'Hazards flagged', color: '#E37400' },
    { value: stats?.guardians ?? null, label: 'Footpath Guardians', color: '#34A853' },
  ];

  return (
    <div className="min-h-dvh overflow-x-hidden bg-white text-ink">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[520px] bg-[linear-gradient(160deg,#E8F0FE_0%,#FFFFFF_55%,#FEF7E0_100%)]" />

      <div className="relative flex flex-col gap-14 px-5 pb-[calc(var(--sab)+28px)] pt-[calc(var(--sat)+12px)]">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <GoogleSpark size={28} />
            <span className="text-[20px] font-bold tracking-[-0.3px]">Stroll</span>
          </div>
          <SignInButton available={available} compact />
        </header>

        {/* hero */}
        <section className="-mt-6 flex flex-col gap-5">
          <span className="font-code text-[13px] text-muted">// Gemini Hackathon · Pune</span>
          <h1 className="text-[64px] font-black leading-[.92] tracking-[-3px]">
            <span className="font-code font-medium tracking-[-4px] text-[#4285F4]">{'{'}</span>Stroll
            <br />
            Pune<span className="font-code font-medium tracking-[-4px] text-[#34A853]">{'}'}</span>
          </h1>
          <p className="flex gap-2 text-[30px] font-extrabold leading-none tracking-[-1px]">
            <span className="text-[#4285F4]">Walk</span><span className="text-[#EA4335]">Spot</span><span className="text-[#34A853]">Fix</span>
          </p>
          <p className="text-[17px] leading-[1.5] text-muted">
            Film 30 seconds outside any metro exit. <span className="font-semibold text-ink">Gemini</span> finds every broken slab, missing ramp and blocked kerb, scores the walk, and drafts the complaint.
          </p>
          <SignInButton available={available} />
          <p className="-mt-2 text-center text-[12px] text-muted">Free · No app to install · Clips auto-delete in 30 days</p>
        </section>

        {/* sticker playground */}
        <section className="flex flex-col gap-3">
          <div className="relative h-[340px] overflow-hidden rounded-[32px] bg-[#C3ECF6] [background-image:radial-gradient(rgba(66,133,244,.35)_1.2px,transparent_1.2px)] [background-size:14px_14px]">
            <span className="absolute left-5 top-4 font-code text-[13px] text-[#0B57D0]">00</span>
            {STICKERS.map((s, i) => <Sticker key={s.emoji} {...s} delay={i * 0.35} />)}
            <span className="pointer-events-none absolute bottom-4 left-5 right-5 z-20 text-[22px] font-extrabold leading-tight tracking-[-0.5px]">Everyone deserves the footpath.</span>
          </div>
          <p className="font-code text-[12px] text-muted">↑ drag the stickers around</p>
        </section>

        {/* numbers */}
        <section className="flex flex-col gap-6">
          <h2 className="text-[40px] font-black leading-[1] tracking-[-1.5px]">Stroll in numbers</h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-7">
            {numbers.map((n) => (
              <div key={n.label} className="flex flex-col gap-1 border-t-2 pt-3" style={{ borderColor: n.color }}>
                <span className="text-[52px] font-black leading-none tracking-[-2px]" style={{ color: n.color }}><CountUp value={n.value} /></span>
                <span className="text-[15px] font-medium text-muted">{n.label}</span>
              </div>
            ))}
          </div>
        </section>

        {/* steps */}
        <section className="flex flex-col gap-4">
          <h2 className="text-[40px] font-black leading-[1] tracking-[-1.5px]">What a walk looks like</h2>
          {STEPS.map((step, i) => (
            <article key={step.title} className="flex flex-col gap-4 rounded-[32px] p-6" style={{ background: step.bg }}>
              <span className="font-code text-[15px] text-[#444746]">{String(i + 1).padStart(2, '0')}</span>
              <div className="flex h-[150px] items-center justify-center"><DotArt art={step.art} color={step.dot} height={i === 1 ? 140 : 110} /></div>
              <h3 className="text-[32px] font-extrabold leading-[1.05] tracking-[-1px]">{step.title}</h3>
              <p className="text-[16px] leading-[1.5]">{step.body}</p>
            </article>
          ))}
        </section>

        {/* marquee */}
        <section aria-label="Who Stroll is for" className="-mx-5 flex flex-col gap-2 overflow-hidden py-2">
          {[false, true].map((reverse) => (
            <div key={String(reverse)} className={`marquee flex w-max gap-6 ${reverse ? 'marquee-rev' : ''}`} aria-hidden={reverse}>
              {[...WORDS, ...WORDS].map((word, i) => (
                <span key={i} className={`whitespace-nowrap text-[34px] font-black tracking-[-1px] ${i % 2 ? 'text-transparent [-webkit-text-stroke:1.5px_#1f1f1f]' : ''}`}>{word} ✦</span>
              ))}
            </div>
          ))}
        </section>

        {/* example */}
        <section className="flex flex-col gap-4">
          <h2 className="text-[40px] font-black leading-[1] tracking-[-1.5px]">What Gemini sends back</h2>
          <figure className="flex flex-col gap-3.5 rounded-[32px] bg-white p-5 shadow-[0_0_0_1px_#E9EEF6,0_18px_40px_-18px_rgba(31,31,31,.25)]">
            <figcaption className="flex items-center justify-between font-code text-[12px] text-muted">
              <span>example.audit</span><span>District Court · Exit B</span>
            </figcaption>
            <div className="flex items-center gap-4">
              <ScoreRing score={54} />
              <p className="text-[14px] leading-[1.45]">Narrow footpath, a broken slab and no ramp at the crossing. Wheelchair users have to step onto the road.</p>
            </div>
            <div className="flex items-center gap-2 text-[13px] font-medium"><GeminiSpark size={14} /> 3 hazards in a 30 s clip</div>
            <ul className="flex flex-col gap-2">
              {EXAMPLE_HAZARDS.map((h) => (
                <li key={h.type} className="flex items-center gap-3 rounded-2xl bg-surface px-3 py-2.5">
                  <span className="font-code text-[12px] text-muted">{formatClip(h.at)}</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-[14px] font-semibold">{h.type}</span>
                    <span className="truncate text-[12px] text-muted">{h.note}</span>
                  </span>
                  <span className="rounded-xl px-2 py-0.5 text-[11px] font-semibold" style={{ background: severity(h.level).bg, color: severity(h.level).text }}>{severity(h.level).word}</span>
                </li>
              ))}
            </ul>
          </figure>
        </section>

        {/* closing CTA */}
        <section className="flex flex-col gap-5 rounded-[32px] bg-ink p-7 text-white">
          <span className="font-code text-[13px] text-white/60">// your next metro ride</span>
          <h2 className="text-[40px] font-black leading-[1] tracking-[-1.5px]">See you at the next exit.</h2>
          <p className="text-[15px] leading-[1.5] text-white/75">Sign in once. Your reports are saved to your Google account on every device.</p>
          <div className="[&_button]:bg-white [&_button]:text-ink"><SignInButton available={available} /></div>
        </section>

        <footer className="flex flex-col gap-1.5 text-[12px] leading-[1.5] text-muted">
          <span className="flex items-center gap-1.5 font-medium text-ink"><GeminiSpark size={12} /> Built with Gemini on Google Cloud · Pune</span>
          <span>We store your name, email and the reports you post. Clips are private and deleted after 30 days. Delete your account any time from your profile.</span>
        </footer>
      </div>
    </div>
  );
}
