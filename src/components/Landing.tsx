import { useEffect, useState } from 'react';
import { signInWithGoogle } from '../data/api';
import { AUTHORITIES } from '../data/complaint';
import { METRO_STATIONS } from '../data/stations';
import { GOOGLE_COLORS, GeminiSpark, GoogleSpark, GoogleWords, formatClip, severity } from './icons';
import { ScoreRing } from './ScoreRing';

/* dotted pixel illustrations */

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

/* numbers */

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
  return <>{value === null ? '...' : shown.toLocaleString('en-IN')}</>;
}

/* content */

const STEPS = [
  { dot: GOOGLE_COLORS[0], art: ART.camera, title: 'Record 30 seconds', body: 'Stand at a metro exit and film the footpath you would walk. GPS picks the nearest of 47 stations; you can change the exit.' },
  { dot: GOOGLE_COLORS[1], art: ART.sparkle, title: 'Gemini lists the hazards', body: 'Each hazard comes back with a severity from 1 to 5, the second it appears in your clip, and who it blocks. The exit gets a walkability score out of 100.' },
  { dot: GOOGLE_COLORS[2], art: ART.envelope, title: 'You check it, then send', body: 'Delete anything Gemini got wrong. The complaint is written from what you kept, in English, मराठी or हिंदी, and goes to PMC or Maha Metro from your Gmail.' },
  { dot: GOOGLE_COLORS[3], art: ART.pin, title: 'The map keeps count', body: 'The report appears on a shared map. Others can confirm a hazard is still there; it is marked fixed when you, or two other people, say so.' },
];

const HAZARD_TYPES = [
  ['Broken or uneven paving', 'Cracked slabs, sudden drops, loose tiles'],
  ['No kerb ramp', 'Crossings that need a step down from a high kerb'],
  ['Open drains and manholes', 'Missing or broken covers on the walking line'],
  ['Footpath blocked', 'Parked two-wheelers, autos, vendors, debris'],
  ['No tactile paving', 'Guide strips that stop or never start'],
  ['No footpath at all', 'Stretches where people must walk on the road'],
];

const GEMINI_JOBS = [
  { tag: 'watches', title: 'Reads your video', body: 'Gemini 3.5 Flash on Google Cloud’s Vertex AI watches the whole clip, not single photos, so it sees a kerb as you approach it. Clips that are not a footpath are rejected.' },
  { tag: 'writes', title: 'Drafts the complaint', body: 'Subject, impact and the repair requested, in three languages, from the findings you approved. It is told not to invent laws, reference numbers or measurements.' },
  { tag: 'acts', title: 'Ask Stroll, the agent', body: 'Speak or type. It looks up live audits for any station, finds the best exit for a wheelchair or pram, searches Google for helplines, opens the camera at the right exit, and prepares the email. You tap Send.' },
];

const FAQ = [
  ['Is it free?', 'Yes. It runs in your phone’s browser; there is nothing to install. Add it to your home screen if you like.'],
  ['What do you store?', 'Your name, email and photo from Google, your “walking with” choices, and the reports you post. Clips are private and deleted automatically after 30 days.'],
  ['Who sees my reports?', 'Everyone signed in sees reports on the map with your first name. Your email and clips are never shown.'],
  ['Does anything get sent without me?', 'No. Complaints go only when you tap Send, from your own Gmail, to the address shown. You can also copy the text or save a PDF.'],
  ['Can I delete my account?', 'Yes, from your profile. It removes your account and every report you posted.'],
];

const EXAMPLE_HAZARDS = [
  { type: 'Broken paving slab', level: 4, at: 11, note: '6 cm drop, 20 m from the stairs' },
  { type: 'No ramp at crossing', level: 5, at: 17, note: '20 cm kerb at Shivaji Road' },
  { type: 'Footpath blocked', level: 3, at: 25, note: 'Parked two-wheelers' },
];

const WORDS = ['Broken slabs', 'Missing ramps', 'Open drains', 'Parked bikes', 'High kerbs', 'No tactile paving'];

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

const H2 = 'text-[38px] font-black leading-[1] tracking-[-1.5px]';

export function Landing({ available }: { available: boolean }) {
  const stats = useStats();
  const numbers = [
    { value: METRO_STATIONS.length, label: 'Metro stations covered', color: GOOGLE_COLORS[0] },
    { value: stats?.audits ?? null, label: 'Exits audited so far', color: GOOGLE_COLORS[1] },
    { value: stats?.hazards ?? null, label: 'Hazards flagged', color: GOOGLE_COLORS[2] },
    { value: stats?.guardians ?? null, label: 'People signed up', color: GOOGLE_COLORS[3] },
  ];

  return (
    <div className="min-h-dvh overflow-x-hidden bg-white text-ink">
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[560px] bg-[linear-gradient(170deg,#E8F0FE_0%,#F4EEFC_40%,#FCEFF1_72%,#FFFFFF_100%)]" />

      <div className="relative flex flex-col gap-16 px-5 pb-[calc(var(--sab)+28px)] pt-[calc(var(--sat)+12px)]">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <GoogleSpark size={28} />
            <span className="text-[20px] font-bold tracking-[-0.3px]">Stroll</span>
          </div>
          <SignInButton available={available} compact />
        </header>

        {/* hero */}
        <section className="-mt-8 flex flex-col gap-5">
          <span className="font-code text-[13px] text-muted">// Pune Metro · footpath audits</span>
          <h1 className="text-[64px] font-black leading-[.92] tracking-[-3px]">
            <span className="font-code font-medium tracking-[-4px] text-[#4285F4]">{'{'}</span>Stroll
            <br />
            <GoogleWords text="Pune" start={1} /><span className="font-code font-medium tracking-[-4px] text-[#34A853]">{'}'}</span>
          </h1>
          <p className="text-[19px] font-semibold leading-[1.4] tracking-[-0.2px]">
            Check the footpath outside any Pune Metro exit in 30 seconds, and send the city a complaint it can act on.
          </p>
          <p className="text-[16px] leading-[1.55] text-muted">
            Film the walk from the exit. <span className="font-semibold text-ink">Gemini</span> lists every hazard with the second it appears and who it blocks, scores the exit out of 100, and writes the complaint to PMC or Maha Metro in English, मराठी or हिंदी.
          </p>
          <SignInButton available={available} />
          <p className="-mt-2 text-center text-[12px] text-muted">Free · Works in your phone’s browser · Clips deleted after 30 days</p>
        </section>

        {/* numbers */}
        <section className="flex flex-col gap-6">
          <h2 className={H2}>Stroll in numbers</h2>
          <div className="grid grid-cols-2 gap-x-4 gap-y-7">
            {numbers.map((n) => (
              <div key={n.label} className="flex flex-col gap-1 border-t-2 pt-3" style={{ borderColor: n.color }}>
                <span className="text-[52px] font-black leading-none tracking-[-2px]" style={{ color: n.color }}><CountUp value={n.value} /></span>
                <span className="text-[14px] font-medium leading-tight text-muted">{n.label}</span>
              </div>
            ))}
          </div>
          <p className="font-code text-[12px] text-muted">// live from the database, updated every minute</p>
        </section>

        {/* why */}
        <section className="flex flex-col gap-4">
          <span className="font-code text-[13px] text-muted">// why</span>
          <h2 className={H2}>The metro is step-free. The last 200 metres often aren’t.</h2>
          <p className="text-[16px] leading-[1.6] text-muted">
            Pune Metro stations have lifts and ramps, but the walk from the exit gate is the city’s footpath. Where it is broken, blocked or ends at a high kerb, people in wheelchairs, older people, parents with prams and people with low vision end up walking on the road.
          </p>
          <p className="text-[16px] leading-[1.6] text-muted">
            A complaint that gets fixed needs the exact place, proof, and who is affected. Stroll collects all three from one short clip, and keeps the report public until the hazard is fixed.
          </p>
        </section>

        {/* steps */}
        <section className="flex flex-col gap-4">
          <span className="font-code text-[13px] text-muted">// how it works</span>
          <h2 className={H2}>From clip to complaint</h2>
          {STEPS.map((step, i) => (
            <article key={step.title} className="card-ring gemini-wash flex flex-col gap-4 rounded-[32px] p-6">
              <span className="font-code text-[15px]" style={{ color: step.dot === GOOGLE_COLORS[2] ? '#444746' : step.dot }}>// {String(i + 1).padStart(2, '0')}</span>
              <div className="flex h-[140px] items-center justify-center"><DotArt art={step.art} color={step.dot} height={i === 1 ? 130 : 104} /></div>
              <h3 className="text-[30px] font-extrabold leading-[1.05] tracking-[-1px]">{step.title}</h3>
              <p className="text-[16px] leading-[1.5]">{step.body}</p>
            </article>
          ))}
        </section>

        {/* what gemini does */}
        <section className="flex flex-col gap-4">
          <span className="flex items-center gap-1.5 font-code text-[13px] text-muted"><GeminiSpark size={13} /> // built on Gemini</span>
          <h2 className={H2}>Three jobs Gemini does</h2>
          {GEMINI_JOBS.map((job) => (
            <article key={job.tag} className="gemini-border flex flex-col gap-2 rounded-[28px] bg-white p-5">
              <span className="self-start rounded-full bg-ai-tint px-3 py-1 font-code text-[12px] text-primary">gemini.{job.tag}()</span>
              <h3 className="text-[24px] font-extrabold leading-[1.1] tracking-[-0.6px]">{job.title}</h3>
              <p className="text-[15px] leading-[1.55] text-muted">{job.body}</p>
            </article>
          ))}
        </section>

        {/* what gets flagged */}
        <section className="flex flex-col gap-4">
          <span className="font-code text-[13px] text-muted">// what it looks for</span>
          <h2 className={H2}>Hazards Gemini flags</h2>
          <ul className="grid grid-cols-2 gap-2.5">
            {HAZARD_TYPES.map(([title, note], i) => (
              <li key={title} className="card-ring flex flex-col gap-1 rounded-[22px] bg-white p-4"><span className="mb-1 h-1 w-8 rounded-full" style={{ background: GOOGLE_COLORS[i % 4] }} />
                <span className="text-[16px] font-extrabold leading-tight">{title}</span>
                <span className="text-[13px] leading-snug text-muted">{note}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* marquee */}
        <section aria-hidden="true" className="-mx-5 flex flex-col gap-2 overflow-hidden py-1">
          {[false, true].map((reverse) => (
            <div key={String(reverse)} className={`marquee flex w-max gap-6 ${reverse ? 'marquee-rev' : ''}`}>
              {[...WORDS, ...WORDS].map((word, i) => (
                <span key={i} className={`whitespace-nowrap text-[34px] font-black tracking-[-1px] ${i % 2 ? 'text-transparent [-webkit-text-stroke:1.5px_#1f1f1f]' : ''}`}>{word} <GeminiSpark size={22} className="ml-4 inline align-middle" /></span>
              ))}
            </div>
          ))}
        </section>

        {/* example */}
        <section className="flex flex-col gap-4">
          <span className="font-code text-[13px] text-muted">// sample output</span>
          <h2 className={H2}>What an audit looks like</h2>
          <figure className="flex flex-col gap-3.5 rounded-[32px] bg-white p-5 shadow-[0_0_0_1px_#E9EEF6,0_18px_40px_-18px_rgba(31,31,31,.25)]">
            <figcaption className="flex items-center justify-between font-code text-[12px] text-muted">
              <span>example.audit</span><span>District Court · Exit B</span>
            </figcaption>
            <div className="flex items-center gap-4">
              <ScoreRing score={54} />
              <p className="text-[14px] leading-[1.45]">Narrow footpath, a broken slab and no ramp at the crossing. Wheelchair users have to step onto the road.</p>
            </div>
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
            <p className="text-[12px] text-muted">An illustration of the format. Real audits appear on the map once people post them.</p>
          </figure>
        </section>

        {/* where complaints go */}
        <section className="flex flex-col gap-4">
          <span className="font-code text-[13px] text-muted">// where complaints go</span>
          <h2 className={H2}>The right desk, first time</h2>
          {([
            ['PMC', 'Footpaths, kerbs, drains, parking and vendors on city roads.', GOOGLE_COLORS[0]],
            ['Maha Metro', 'The station itself: gates, stairs, lifts and the area inside its boundary.', GOOGLE_COLORS[1]],
          ] as const).map(([key, scope, accent]) => (
            <article key={key} className="card-ring flex flex-col gap-2 rounded-[28px] border-l-4 bg-white p-5" style={{ borderLeftColor: accent }}>
              <h3 className="text-[24px] font-extrabold tracking-[-0.6px]">{key}</h3>
              <p className="text-[15px] leading-[1.5]">{scope}</p>
              <p className="font-code text-[12px] leading-[1.6] text-muted">{AUTHORITIES[key].email}<br />{AUTHORITIES[key].phone}</p>
            </article>
          ))}
        </section>

        {/* faq */}
        <section className="flex flex-col gap-4">
          <span className="font-code text-[13px] text-muted">// questions</span>
          <h2 className={H2}>Good to know</h2>
          <div className="flex flex-col divide-y divide-hairline rounded-[28px] bg-surface px-5">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[17px] font-bold">
                  {q}<span className="text-[22px] font-normal text-muted transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="pt-2 text-[15px] leading-[1.55] text-muted">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* closing CTA */}
        <section className="flex flex-col gap-5 rounded-[32px] bg-ink p-7 text-white">
          <span className="font-code text-[13px] text-white/60">// start</span>
          <h2 className={H2}>Audit the exit you use every day.</h2>
          <p className="text-[15px] leading-[1.5] text-white/75">Sign in with Google. Your reports are saved to your account and follow you to any phone.</p>
          <div className="[&_button]:bg-white [&_button]:text-ink"><SignInButton available={available} /></div>
        </section>

        <footer className="flex flex-col gap-1.5 text-[12px] leading-[1.5] text-muted">
          <span className="flex items-center gap-1.5 font-medium text-ink"><GeminiSpark size={12} /> Built with Gemini on Google Cloud · Pune</span>
          <span>Station data from OpenStreetMap. Complaint contacts from PMC CARE and punemetrorail.org.</span>
        </footer>
      </div>
    </div>
  );
}
