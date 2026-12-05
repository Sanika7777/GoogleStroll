// Stroll launch video: every frame is a pure function of t (seconds). Rendered by render.mjs.
import { useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import '../../src/index.css';
import { HomeTab } from '../../src/components/HomeTab';
import { ResultScreen } from '../../src/components/AuditScreens';
import { BottomNav } from '../../src/components/BottomNav';
import { CheckIcon, GeminiSpark, GoogleSpark, SpeakerIcon } from '../../src/components/icons';
import { AUTHORITIES } from '../../src/data/complaint';
import type { AnalysisResult } from '../../src/data/analysis';
import envelope from './envelope.json';
import beforeImg from './before.png';
import afterImg from './after.png';

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const prog = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const out3 = (x: number) => 1 - (1 - x) ** 3;
const inOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
const ease = (t: number, a: number, b: number) => out3(prog(t, a, b));
/** Opacity for a block shown from `a` to `b`, with short fades. */
const shown = (t: number, a: number, b: number, fin = 0.3, fout = 0.28) => Math.min(ease(t, a, a + fin), 1 - prog(t, b - fout, b));

const SANS = '"Google Sans Flex", "Noto Sans Devanagari", sans-serif';
const CODE = '"Google Sans Code", monospace';
const GRADIENT_TEXT: CSSProperties = { background: 'linear-gradient(74deg, #4285f4 0%, #9b72cb 45%, #d96570 90%)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' };
const LIGHT_GRADIENT_TEXT: CSSProperties = { ...GRADIENT_TEXT, background: 'linear-gradient(74deg, #8ab4f8 0%, #c58af9 50%, #f6aea9 95%)' };

const VOICE_AT = 14.2; // the Marathi voice starts here in the soundtrack
const VOICE_LEN = 6.45;

function Rise({ t, at, children, style, dist = 36 }: { t: number; at: number; children: ReactNode; style?: CSSProperties; dist?: number }) {
  const e = ease(t, at, at + 0.5);
  return <div style={{ opacity: e, transform: `translateY(${(1 - e) * dist}px)`, ...style }}>{children}</div>;
}

function Mono({ children, color = '#444746', size = 28 }: { children: ReactNode; color?: string; size?: number }) {
  return <div style={{ fontFamily: CODE, fontSize: size, color, letterSpacing: 0.2 }}>{children}</div>;
}

/* ---------- app data used on screen (illustrative user content, real app UI) ---------- */
const user = { displayName: 'Asha Kulkarni', photoURL: null, email: 'asha@example.com' } as never;
const noop = () => {};
const HAZARDS: AnalysisResult['hazards'] = [
  { type: 'Broken paving slab', severity: 4, timestamp_sec: 11, description: 'A cracked slab with a 6 cm drop, 20 m from the exit, right on the walking line.', affects: ['wheelchair', 'elderly', 'pram'] },
  { type: 'No ramp at crossing', severity: 5, timestamp_sec: 17, description: 'A 20 cm kerb with no ramp where people cross to the bus stop.', affects: ['wheelchair', 'pram'] },
  { type: 'Footpath blocked', severity: 3, timestamp_sec: 25, description: 'Parked two-wheelers take the full width of the footpath.', affects: ['wheelchair', 'elderly', 'pram', 'visually_impaired'] },
];
const ROWS = [
  { at: '0:11', type: 'Broken paving slab', note: '6 cm drop, 20 m from the exit', sev: 'High', bg: '#FCE8E6', fg: '#B3261E' },
  { at: '0:17', type: 'No ramp at crossing', note: '20 cm kerb, no ramp', sev: 'Severe', bg: '#FCE8E6', fg: '#B3261E' },
  { at: '0:25', type: 'Footpath blocked', note: 'Parked two-wheelers', sev: 'Medium', bg: '#FEF7E0', fg: '#7A5900' },
];
const QUESTION = 'स्वारगेटला व्हीलचेअरसाठी कोणता गेट चांगला? तक्रारही तयार कर.';
const REPLY = 'स्वारगेटला व्हीलचेअरसाठी गेट ए जास्त सोयीचा आहे. आणि हो, तुमची तक्रार मी तयार केली आहे.';

/* ---------- measurements taken once before capture ---------- */
const layout = { homeScroll: 0, tapX: 200, tapY: 600 };

function Phone({ t, children }: { t: number; children: ReactNode }) {
  // in at 3.0, out for See it fixed (10.15), back at 13.75, away at 20.9
  const enter = ease(t, 3.05, 3.8);
  const leave = inOut(prog(t, 9.95, 10.3));
  const back = ease(t, 13.7, 14.3);
  const final = inOut(prog(t, 20.8, 21.15));
  const y = (1 - enter) * 900 + leave * (1 - back) * 1000 + final * 60;
  const opacity = t < 3.05 ? 0 : 1 - final;
  return (
    <div style={{ position: 'absolute', left: 1126, top: 93, width: 428, height: 894, borderRadius: 66, background: '#1F1F1F', padding: 14, boxSizing: 'border-box', transform: `translateY(${y}px)`, opacity, boxShadow: '0 40px 90px -30px rgba(31,31,31,.45), 0 0 0 2px #3c4043 inset' }}>
      <div id="screen" style={{ position: 'relative', width: 400, height: 866, borderRadius: 52, overflow: 'hidden', background: '#f0f4f9', transform: 'translateZ(0)' }}>
        {children}
        <div style={{ position: 'absolute', top: 11, left: 140, width: 120, height: 34, borderRadius: 20, background: '#000', zIndex: 200 }} />
      </div>
    </div>
  );
}

function HomeScreen({ t }: { t: number }) {
  const scroll = layout.homeScroll * inOut(prog(t, 4.6, 5.7));
  const tap = prog(t, 6.15, 6.6);
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <div id="home" style={{ transform: `translateY(${-scroll}px)` }}>
        <HomeTab user={user} reports={[]} preferences={['wheelchair']} onTogglePreference={noop} onAudit={noop} onDetails={noop} onSeeMap={noop} onOpenProfile={noop} onAsk={noop} />
      </div>
      <BottomNav activeTab="home" onSelectTab={noop} />
      {tap > 0 && tap < 1 && (
        <span style={{ position: 'absolute', left: layout.tapX - 40, top: layout.tapY - scroll - 40, width: 80, height: 80, borderRadius: 40, background: 'rgba(255,255,255,.55)', transform: `scale(${0.3 + tap * 1.4})`, opacity: 1 - tap, zIndex: 100 }} />
      )}
    </div>
  );
}

function AgentScreen({ t }: { t: number }) {
  const words = REPLY.split(' ');
  const shownWords = Math.ceil(words.length * clamp((t - VOICE_AT) / (VOICE_LEN - 0.4)));
  const speaking = t >= VOICE_AT && t < VOICE_AT + VOICE_LEN;
  const pop = (at: number): CSSProperties => {
    const e = ease(t, at, at + 0.35);
    return { opacity: e, transform: `translateY(${(1 - e) * 14}px) scale(${0.96 + 0.04 * e})` };
  };
  return (
    <div style={{ position: 'absolute', inset: 0, background: '#f0f4f9', fontFamily: SANS, display: 'flex', flexDirection: 'column' }}>
      <div style={{ position: 'absolute', left: -80, right: -80, top: -140, height: 380, background: 'radial-gradient(closest-side, rgba(150,157,255,.30), rgba(49,134,255,.10) 60%, rgba(255,255,255,0))' }} />
      <header className="relative flex items-center justify-between px-5 pb-2" style={{ paddingTop: 64 }}>
        <div className="flex items-center gap-2"><GeminiSpark size={22} /><span className="text-[20px] font-black tracking-[-0.5px]">Ask Stroll</span></div>
        <span className="flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-muted"><SpeakerIcon on /> Voice on</span>
      </header>
      <div className="relative flex flex-1 flex-col gap-3 px-5 pt-3">
        <p lang="mr" style={pop(14.0)} className="max-w-[88%] self-end rounded-[20px] rounded-br-md bg-primary px-4 py-2.5 text-[15px] leading-[1.45] text-white">{QUESTION}</p>
        <div style={pop(14.3)} className="flex flex-wrap gap-1.5">
          {['Checked live station data', 'Read your reports', 'Drafted an email'].map((s) => (
            <span key={s} className="flex items-center gap-1 rounded-full bg-ai-tint px-2.5 py-1 font-code text-[11px] text-[#4B44B8]"><CheckIcon size={12} /> {s}</span>
          ))}
        </div>
        <div style={pop(14.45)} className="flex max-w-[94%] gap-2.5 self-start rounded-[20px] rounded-tl-md bg-white px-4 py-3 shadow-[0_0_0_1px_#E9EEF6]">
          <GeminiSpark size={16} className="mt-0.5 shrink-0" />
          <p lang="mr" className="text-[15px] leading-[1.5]">
            {words.map((w, i) => <span key={i} style={{ opacity: i < shownWords ? 1 : 0 }}>{w} </span>)}
          </p>
        </div>
        <span style={pop(14.5)} className="-mt-1 flex h-8 items-center gap-1.5 self-start rounded-full px-2.5 text-[12px] font-semibold text-[#4B44B8]"><SpeakerIcon on={speaking} /> {speaking ? 'Stop' : 'Listen'}</span>
        <div style={pop(17.6)} className="flex flex-col gap-2 rounded-[20px] bg-white p-3.5 shadow-[0_0_0_1px_#E9EEF6]">
          <span className="font-code text-[11px] text-muted">// email ready · PMC</span>
          <span className="text-[12px] text-muted">To <span className="font-code text-ink">{AUTHORITIES.PMC.email}</span></span>
          <span lang="mr" className="text-[14px] font-semibold leading-[1.4]">स्वारगेट मेट्रो स्थानक, गेट बी जवळील धोकादायक पादचारी मार्ग</span>
          <span className="gemini-action flex h-11 items-center justify-center gap-2 rounded-full text-[14px] font-semibold"><GeminiSpark size={14} white /> Send from my Gmail</span>
        </div>
      </div>
      <div className="relative flex items-center gap-2 border-t border-hairline bg-white px-4 pt-3" style={{ paddingBottom: 34 }}>
        <span className="flex h-12 min-w-0 flex-1 items-center rounded-full bg-surface px-4 text-[15px] text-muted">Ask about any station or exit</span>
        <span className="gemini-action flex h-12 w-12 items-center justify-center rounded-full">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
        </span>
      </div>
    </div>
  );
}

function Video({ t }: { t: number }) {
  const score = Math.round(54 * ease(t, 6.95, 8.1));
  const analysis: AnalysisResult = { is_footpath_video: true, walkability_score: score, summary: 'Broken slab and no ramp at the crossing. Wheelchair and pram users have to step onto the road.', hazards: HAZARDS };
  const resultIn = ease(t, 6.6, 7.0);
  const wipe = inOut(prog(t, 11.25, 12.75));
  const env = (i: number) => (envelope as number[])[Math.round(i)] ?? 0;
  const vf = (t - VOICE_AT) * 30;

  return (
    <div style={{ position: 'relative', width: 1920, height: 1080, overflow: 'hidden', fontFamily: SANS, color: '#1F1F1F', background: '#fff' }}>
      {/* Gemini aurora backdrop */}
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(60% 70% at 100% 0%, rgba(155,114,203,.20), rgba(155,114,203,0) 70%), radial-gradient(55% 70% at 0% 100%, rgba(66,133,244,.18), rgba(66,133,244,0) 70%), radial-gradient(45% 55% at 80% 100%, rgba(217,101,112,.14), rgba(217,101,112,0) 70%), #fafbfe' }} />

      {/* 1. Hook */}
      {t < 3.2 && (
        <div style={{ position: 'absolute', inset: 0, opacity: 1 - prog(t, 2.7, 3.1) }}>
          <img src={beforeImg} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: '50% 55%', transform: `scale(${1.03 + 0.09 * prog(t, 0, 3.1)})` }} />
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(12,14,22,.86) 0%, rgba(12,14,22,.55) 50%, rgba(12,14,22,.12) 100%)' }} />
          <div style={{ position: 'absolute', left: 140, bottom: 170 }}>
            <Rise t={t} at={0.1}><Mono color="rgba(255,255,255,.75)" size={30}>// pune metro · the walk from the exit</Mono></Rise>
            <Rise t={t} at={0.25}><div style={{ fontSize: 118, fontWeight: 900, letterSpacing: -4.5, lineHeight: 1.02, color: '#fff', marginTop: 22 }}>Pune Metro is step-free.</div></Rise>
            <Rise t={t} at={1.1}><div style={{ fontSize: 118, fontWeight: 900, letterSpacing: -4.5, lineHeight: 1.08, ...LIGHT_GRADIENT_TEXT }}>The last 200 metres aren&rsquo;t.</div></Rise>
          </div>
        </div>
      )}

      {/* 2. Reveal */}
      <div style={{ position: 'absolute', left: 150, top: 250, width: 860, opacity: shown(t, 3.0, 6.65) }}>
        <Rise t={t} at={3.15}><div style={{ display: 'flex', alignItems: 'center', gap: 22 }}><GoogleSpark size={92} /><span style={{ fontSize: 156, fontWeight: 900, letterSpacing: -6 }}>Stroll</span></div></Rise>
        <Rise t={t} at={3.45}><div style={{ fontSize: 62, fontWeight: 800, letterSpacing: -2, lineHeight: 1.1, marginTop: 34 }}>Film 30 seconds outside any <span style={GRADIENT_TEXT}>Pune Metro</span> exit.</div></Rise>
        <Rise t={t} at={3.95}><div style={{ marginTop: 34 }}><Mono>// gemini scores it and writes the complaint</Mono></div></Rise>
      </div>

      {/* 3. Gemini watches */}
      <div style={{ position: 'absolute', left: 150, top: 170, width: 860, opacity: shown(t, 6.65, 10.05) }}>
        <Rise t={t} at={6.75}><Mono color="#9B72CB">// gemini.watches()</Mono></Rise>
        <Rise t={t} at={6.9}><div style={{ fontSize: 92, fontWeight: 900, letterSpacing: -3.5, lineHeight: 1.02, marginTop: 20 }}>Every hazard,<br /><span style={GRADIENT_TEXT}>to the second.</span></div></Rise>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, marginTop: 46 }}>
          {ROWS.map((r, i) => (
            <Rise key={r.at} t={t} at={7.55 + i * 0.42} dist={24}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 26, background: '#fff', borderRadius: 30, padding: '20px 28px', boxShadow: '0 0 0 1px #e9eef6, 0 14px 34px -22px rgba(31,31,31,.3)' }}>
                <span style={{ fontFamily: CODE, fontSize: 30, color: '#D96570', fontWeight: 600 }}>{r.at}</span>
                <span style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                  <span style={{ fontSize: 32, fontWeight: 700, letterSpacing: -0.6 }}>{r.type}</span>
                  <span style={{ fontSize: 23, color: '#444746' }}>{r.note}</span>
                </span>
                <span style={{ fontSize: 22, fontWeight: 600, background: r.bg, color: r.fg, borderRadius: 16, padding: '6px 16px' }}>{r.sev}</span>
              </div>
            </Rise>
          ))}
        </div>
      </div>

      {/* 4. See it fixed */}
      <div style={{ position: 'absolute', inset: 0, opacity: shown(t, 10.3, 13.8, 0.3, 0.3) }}>
        <div style={{ position: 'absolute', left: 150, top: 300, width: 780 }}>
          <Rise t={t} at={10.35}><Mono color="#9B72CB">// gemini.draws()</Mono></Rise>
          <Rise t={t} at={10.5}><div style={{ fontSize: 150, fontWeight: 900, letterSpacing: -6, lineHeight: 1, marginTop: 18 }}>See it <span style={GRADIENT_TEXT}>fixed.</span></div></Rise>
          <Rise t={t} at={10.95}><div style={{ fontSize: 44, fontWeight: 600, letterSpacing: -1, lineHeight: 1.2, marginTop: 30, color: '#444746' }}>Gemini redraws the hazard from your clip, repaired.</div></Rise>
        </div>
        {(() => {
          const e = ease(t, 10.38, 10.9);
          return (
            <div style={{ position: 'absolute', left: 1010, top: 150, width: 760, opacity: e, transform: `scale(${0.92 + 0.08 * e})` }}>
              <div style={{ position: 'relative', width: 760, height: 760, borderRadius: 48, overflow: 'hidden', boxShadow: '0 40px 90px -30px rgba(31,31,31,.45)' }}>
                <img src={afterImg} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
                <img src={beforeImg} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', clipPath: `inset(0 0 0 ${wipe * 100}%)` }} />
                {wipe > 0 && wipe < 1 && (
                  <div style={{ position: 'absolute', top: 0, bottom: 0, left: `${wipe * 100}%`, width: 5, marginLeft: -2.5, background: '#fff', boxShadow: '0 0 24px rgba(0,0,0,.35)' }}>
                    <div style={{ position: 'absolute', top: '50%', left: -26, width: 56, height: 56, marginTop: -28, borderRadius: 28, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><GeminiSpark size={28} /></div>
                  </div>
                )}
                <span style={{ position: 'absolute', right: 22, top: 22, fontSize: 24, fontWeight: 600, color: '#fff', background: 'rgba(0,0,0,.6)', borderRadius: 30, padding: '8px 20px', opacity: 1 - prog(wipe, 0.75, 0.95) }}>Now</span>
                <span className="gemini-action" style={{ position: 'absolute', left: 22, top: 22, fontSize: 24, fontWeight: 600, borderRadius: 30, padding: '8px 20px', display: 'flex', alignItems: 'center', gap: 8, opacity: prog(wipe, 0.25, 0.45) }}><GeminiSpark size={18} white /> Fixed</span>
              </div>
              <div style={{ marginTop: 22 }}><Mono size={22}>// AI illustration, labelled as one in the app</Mono></div>
            </div>
          );
        })()}
      </div>

      {/* 5. Ask Stroll */}
      <div style={{ position: 'absolute', left: 150, top: 250, width: 950, opacity: shown(t, 13.85, 21.0) }}>
        <Rise t={t} at={13.95}><Mono color="#9B72CB">// ask stroll · a gemini agent</Mono></Rise>
        <Rise t={t} at={14.1}><div style={{ fontSize: 96, fontWeight: 900, letterSpacing: -3.5, lineHeight: 1.15, marginTop: 18 }}>Ask in <span lang="mr" style={{ letterSpacing: 0 }}>मराठी</span>.</div></Rise>
        <Rise t={t} at={14.7}><div style={{ fontSize: 96, fontWeight: 900, letterSpacing: -3.5, lineHeight: 1.15, whiteSpace: 'nowrap', ...GRADIENT_TEXT }}>She answers in <span lang="mr" style={{ letterSpacing: 0 }}>मराठी</span>.</div></Rise>
        <Rise t={t} at={15.1}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, height: 150, marginTop: 30 }}>
            {Array.from({ length: 44 }, (_, i) => {
              const v = env(vf - (22 - i) * 0.6) * (1 - Math.abs(i - 22) / 30);
              return <span key={i} style={{ width: 10, borderRadius: 5, height: 10 + v * 130, background: `linear-gradient(180deg, #4285f4, #9b72cb 55%, #d96570)`, opacity: 0.35 + v * 0.65 }} />;
            })}
          </div>
        </Rise>
        <Rise t={t} at={15.6}><div style={{ fontSize: 34, color: '#444746', marginTop: 24, fontWeight: 500 }}>Gemini&rsquo;s own voice, from Pune. Also <span lang="hi">हिंदी</span> and English.</div></Rise>
      </div>

      {/* Phone with the real app screens */}
      <Phone t={t}>
        {t < 10.6 && <HomeScreen t={t} />}
        {t >= 6.6 && t < 10.6 && (
          <div style={{ position: 'absolute', inset: 0, transform: `translateX(${(1 - resultIn) * 100}%)`, zIndex: 60 }}>
            <ResultScreen analysis={analysis} title="SNDT College · Main entrance" previewUrl={null} durationSeconds={30} recordedAt={new Date()} demo={false} saving={false} error={null} onChange={noop} onBack={noop} onPostToMap={noop} onGenerateComplaint={noop} />
          </div>
        )}
        {t >= 13.6 && <AgentScreen t={t} />}
      </Phone>

      {/* 6. Outro */}
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', opacity: ease(t, 21.0, 21.35) }}>
        <Rise t={t} at={21.1}><div style={{ display: 'flex', alignItems: 'center', gap: 26 }}><GoogleSpark size={120} /><span style={{ fontSize: 210, fontWeight: 900, letterSpacing: -8 }}>Stroll</span></div></Rise>
        <Rise t={t} at={21.45}><div style={{ fontSize: 70, fontWeight: 800, letterSpacing: -2.5, marginTop: 12, ...GRADIENT_TEXT }}>Audit the exit you use every day.</div></Rise>
        <Rise t={t} at={21.85}><div style={{ marginTop: 44, background: '#fff', borderRadius: 40, padding: '16px 34px', boxShadow: '0 0 0 1px #e9eef6, 0 14px 34px -22px rgba(31,31,31,.3)' }}><Mono color="#0B57D0" size={34}>stroll-ywhngz2jhq-el.a.run.app</Mono></div></Rise>
        <Rise t={t} at={22.15}><div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 40, fontSize: 30, fontWeight: 500, color: '#444746' }}><GeminiSpark size={26} /> Built with Gemini on Google Cloud · Pune</div></Rise>
      </div>
    </div>
  );
}

let setTime: (t: number) => void = () => {};
function Root() {
  const [t, set] = useState(0);
  setTime = set;
  return <Video t={t} />;
}

const w = window as unknown as { seek: (t: number) => Promise<void>; prepare: () => Promise<void> };
w.seek = (t) => new Promise((resolve) => { flushSync(() => setTime(t)); requestAnimationFrame(() => requestAnimationFrame(() => resolve())); });
w.prepare = async () => {
  await document.fonts.ready;
  await Promise.all(['900 100px "Google Sans Flex"', '400 20px "Google Sans Code"', '900 100px "Noto Sans Devanagari"', '400 20px "Noto Sans Devanagari"'].map((f) => document.fonts.load(f, 'Aa मराठी')));
  await Promise.all([...document.images].map((img) => img.decode().catch(() => undefined)));
  await w.seek(5);
  // Scroll Home so the nearest-exit button sits mid-screen, and put the tap ripple on it.
  const screen = document.getElementById('screen')!.getBoundingClientRect();
  const button = [...document.querySelectorAll('#home button')].find((b) => /audit/i.test(b.textContent ?? ''));
  if (button) {
    const r = button.getBoundingClientRect();
    const top = r.top - screen.top;
    layout.homeScroll = Math.max(0, top - 600);
    layout.tapX = r.left - screen.left + r.width / 2;
    layout.tapY = top + r.height / 2;
  }
};

createRoot(document.getElementById('root')!).render(<Root />);
