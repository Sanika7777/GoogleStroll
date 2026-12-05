import { useEffect, useState } from 'react';
import { AUTHORITIES } from '../data/complaint';
import { GEMINI_ACCENTS, GeminiSpark, GoogleSpark } from './icons';

// iPhone 17 Pro Max: 440 × 956 pt screen. Bezel 14 px each side.
const SCREEN_W = 440;
const SCREEN_H = 956;
const BEZEL = 14;
const FRAME_W = SCREEN_W + BEZEL * 2;
const FRAME_H = SCREEN_H + BEZEL * 2;

function useClock() {
  const read = () => new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?[ap]m$/i, '');
  const [time, setTime] = useState(read);
  useEffect(() => {
    const id = window.setInterval(() => setTime(read()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  return time;
}

/** Desktop-only showcase: the real app runs inside an iframe at true phone size, so
 *  media queries, 100dvh, fixed positioning and camera prompts behave like a phone. */
export function DeviceFrame() {
  const [scale, setScale] = useState(1);
  const time = useClock();

  useEffect(() => {
    const fit = () => setScale(Math.min(1, (window.innerHeight - 48) / FRAME_H, (window.innerWidth - 48) / FRAME_W));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  return (
    <div className="bg-[#f0f4f9] text-ink">
    <div className="relative flex h-dvh min-h-[640px] items-center justify-center overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none absolute -left-40 top-[-20%] h-[70vh] w-[70vh] rounded-full bg-[radial-gradient(closest-side,rgba(49,134,255,.18),transparent)]" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-40 bottom-[-20%] h-[70vh] w-[70vh] rounded-full bg-[radial-gradient(closest-side,rgba(181,103,217,.16),transparent)]" />

      <div className="absolute left-8 top-7 flex items-center gap-2.5">
        <GoogleSpark size={26} />
        <div>
          <p className="text-[17px] font-bold leading-5 tracking-[-0.3px]">Stroll</p>
          <p className="text-[12px] text-muted">Built with Gemini on Google Cloud</p>
        </div>
      </div>
      <p className="absolute bottom-6 left-8 max-w-[260px] text-[12px] leading-[1.45] text-muted">
        Open this link on your phone to record with the camera and add it to your home screen.
      </p>
      <a href="#about" className="absolute bottom-6 right-8 flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-[13px] font-semibold text-primary shadow-[0_0_0_1px_#e9eef6]">
        About Stroll
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg>
      </a>

      <div style={{ width: FRAME_W * scale, height: FRAME_H * scale }}>
        <div
          style={{ width: FRAME_W, height: FRAME_H, padding: BEZEL, transform: `scale(${scale})`, transformOrigin: 'top left' }}
          className="relative rounded-[78px] bg-[#1a1a1c] shadow-[0_0_0_2px_#8e8f93,0_0_0_4px_#3a3a3d,0_40px_80px_-20px_rgba(31,31,31,.45),0_12px_24px_rgba(31,31,31,.15)]"
        >
          {/* side buttons */}
          <span aria-hidden="true" className="absolute -left-[6px] top-[190px] h-[34px] w-[4px] rounded-l bg-[#5c5d61]" />
          <span aria-hidden="true" className="absolute -left-[6px] top-[250px] h-[64px] w-[4px] rounded-l bg-[#5c5d61]" />
          <span aria-hidden="true" className="absolute -left-[6px] top-[328px] h-[64px] w-[4px] rounded-l bg-[#5c5d61]" />
          <span aria-hidden="true" className="absolute -right-[6px] top-[280px] h-[104px] w-[4px] rounded-r bg-[#5c5d61]" />
          <span aria-hidden="true" className="absolute -right-[6px] top-[520px] h-[74px] w-[4px] rounded-r bg-[#5c5d61]" />

          <div className="relative h-full w-full overflow-hidden rounded-[64px] bg-[#f0f4f9]">
            <iframe
              title="Stroll app"
              src={`${window.location.pathname}?device`}
              allow="camera; microphone; geolocation; clipboard-write; web-share; fullscreen"
              className="h-full w-full border-0"
            />
            {/* status bar: difference blend keeps it legible on light and dark screens */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 flex h-[54px] items-center justify-between px-[46px] pt-[6px] text-white mix-blend-difference">
              <span className="w-[72px] text-center text-[17px] font-semibold tracking-[-0.2px]">{time}</span>
              <span className="flex items-center gap-[7px]">
                <svg width="19" height="12" viewBox="0 0 19 12" fill="currentColor"><rect x="0" y="8" width="3.2" height="4" rx="1" /><rect x="5" y="5.5" width="3.2" height="6.5" rx="1" /><rect x="10" y="3" width="3.2" height="9" rx="1" /><rect x="15" y="0" width="3.2" height="12" rx="1" /></svg>
                <svg width="17" height="12" viewBox="0 0 17 12" fill="currentColor"><path d="M8.5 2.4c2.3 0 4.4.9 6 2.4l1.2-1.2A10.2 10.2 0 0 0 8.5.7 10.2 10.2 0 0 0 1.3 3.6l1.2 1.2a8.5 8.5 0 0 1 6-2.4Zm0 3.4c1.4 0 2.6.5 3.6 1.4l1.2-1.2a6.8 6.8 0 0 0-9.6 0l1.2 1.2c1-.9 2.2-1.4 3.6-1.4Zm0 3.4c.5 0 .9.2 1.2.5L8.5 11 7.3 9.7c.3-.3.7-.5 1.2-.5Z" /></svg>
                <svg width="28" height="13" viewBox="0 0 28 13" fill="none"><rect x=".5" y=".5" width="24" height="12" rx="3.8" stroke="currentColor" strokeOpacity=".4" /><rect x="2" y="2" width="19" height="9" rx="2.5" fill="currentColor" /><path d="M26 4.5v4c.8-.3 1.4-1.1 1.4-2s-.6-1.7-1.4-2Z" fill="currentColor" fillOpacity=".5" /></svg>
              </span>
            </div>
            {/* Dynamic Island */}
            <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-[11px] h-[37px] w-[126px] -translate-x-1/2 rounded-full bg-black" />
            {/* home indicator */}
            <div aria-hidden="true" className="pointer-events-none absolute bottom-[8px] left-1/2 h-[5px] w-[150px] -translate-x-1/2 rounded-full bg-white mix-blend-difference" />
          </div>
        </div>
      </div>
    </div>
    <SiteFooter />
    </div>
  );
}

const REPO = 'https://github.com/Sanika7777/GoogleStroll';

const COLUMNS: Array<[string, Array<[string, string]>]> = [
  ['Built with', [
    ['Gemini on Vertex AI', 'https://cloud.google.com/vertex-ai/generative-ai/docs'],
    ['Gemini speech generation', 'https://cloud.google.com/vertex-ai/generative-ai/docs/speech/gemini-tts'],
    ['Cloud Run', 'https://cloud.google.com/run'],
    ['Firebase Authentication', 'https://firebase.google.com/docs/auth'],
    ['Google Maps Platform', 'https://developers.google.com/maps'],
  ]],
  ['Complaints go to', [
    ['PMC CARE', `mailto:${AUTHORITIES.PMC.email}`],
    [AUTHORITIES.PMC.phone, `tel:${AUTHORITIES.PMC.phone.replace(/\s/g, '')}`],
    ['Maha Metro Pune', `mailto:${AUTHORITIES['Maha Metro'].email}`],
    [AUTHORITIES['Maha Metro'].phone, `tel:${AUTHORITIES['Maha Metro'].phone.replace(/\s/g, '')}`],
  ]],
  ['Project', [
    ['Source code', REPO],
    ['How it uses Gemini', `${REPO}#how-stroll-uses-gemini`],
    ['Station data: OpenStreetMap', 'https://www.openstreetmap.org/copyright'],
  ]],
];

/** Desktop only: the page continues below the phone, in the style of the GDG DevFest site. */
export function SiteFooter() {
  return (
    <footer id="about" className="relative overflow-hidden border-t border-hairline bg-white">
      <div aria-hidden="true" className="gemini-wash pointer-events-none absolute inset-0 opacity-70" />
      <div className="relative mx-auto flex max-w-[1240px] flex-col gap-14 px-12 pb-12 pt-20">
        <div className="grid grid-cols-[1.3fr_1fr_1fr_1fr] gap-12">
          <div className="flex flex-col gap-6">
            <div className="flex items-center gap-1">
              <span className="font-code text-[64px] font-medium leading-none text-[#4285F4]">{'{'}</span>
              <div className="flex flex-col items-center gap-1.5">
                <span className="flex items-center gap-2 text-[44px] font-black leading-none tracking-[-1.5px]"><GoogleSpark size={34} />Stroll</span>
                <span className="flex overflow-hidden rounded-full border-2 border-ink text-[12px] font-semibold">
                  <span className="px-3 py-0.5"><span lang="mr">पुणे</span> | Pune</span>
                  <span className="gemini-action px-3 py-0.5">Gemini</span>
                </span>
              </div>
              <span className="font-code text-[64px] font-medium leading-none text-[#34A853]">{'}'}</span>
            </div>
            <p className="max-w-[420px] text-[16px] leading-[1.6] text-muted">
              Stroll checks the footpath outside Pune Metro exits. Film 30 seconds and Gemini lists every hazard with the second it appears, scores the exit out of 100, shows it repaired, and writes the complaint to PMC or Maha Metro in English, <span lang="mr">मराठी</span> or <span lang="hi">हिंदी</span>.
            </p>
            <div className="flex gap-3">
              <a href={REPO} target="_blank" rel="noreferrer" aria-label="Stroll on GitHub" className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-[0_0_0_1px_#e3e3e3]">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="#1f1f1f" aria-hidden="true"><path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.56-.29-5.25-1.28-5.25-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.84 1.19 3.1 0 4.42-2.7 5.39-5.27 5.68.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" /></svg>
              </a>
              <a href={`mailto:${AUTHORITIES.PMC.email}`} aria-label="Email PMC CARE" className="flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-[0_0_0_1px_#e3e3e3]">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="#0B57D0" aria-hidden="true"><path d="M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Zm9 7.2L4 7v1.6l8 5 8-5V7l-8 5.2Z" /></svg>
              </a>
            </div>
          </div>
          {COLUMNS.map(([title, links]) => (
            <nav key={title} aria-label={title} className="flex flex-col gap-5">
              <h2 className="font-code text-[14px] font-semibold uppercase tracking-[2px] text-muted">{title}</h2>
              {links.map(([label, href]) => (
                <a key={label} href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className="text-[17px] text-ink hover:text-primary">{label}</a>
              ))}
            </nav>
          ))}
        </div>

        <div className="grid grid-cols-4 gap-3" aria-hidden="true">
          {GEMINI_ACCENTS.map((c) => <span key={c} className="h-1 rounded-full" style={{ background: c }} />)}
        </div>

        <div className="flex items-end justify-between gap-8">
          <p className="max-w-[760px] text-[15px] leading-[1.6] text-muted">
            Reports are posted by people in Pune and checked by them before anything is sent. Gemini findings are suggestions; nothing goes to PMC or Maha Metro until the person who filmed it taps Send.
          </p>
          <span className="flex shrink-0 items-center gap-2 font-code text-[14px] text-muted"><GeminiSpark size={14} /> 2026 Stroll · made in Pune with Gemini</span>
        </div>
      </div>
    </footer>
  );
}
