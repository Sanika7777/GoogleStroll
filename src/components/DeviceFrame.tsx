import { useEffect, useState } from 'react';
import { GoogleSpark } from './icons';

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
    <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#f0f4f9]">
      <div aria-hidden="true" className="pointer-events-none absolute -left-40 top-[-20%] h-[70vh] w-[70vh] rounded-full bg-[radial-gradient(closest-side,rgba(49,134,255,.18),transparent)]" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-40 bottom-[-20%] h-[70vh] w-[70vh] rounded-full bg-[radial-gradient(closest-side,rgba(181,103,217,.16),transparent)]" />

      <div className="absolute left-8 top-7 flex items-center gap-2.5">
        <GoogleSpark size={26} />
        <div>
          <p className="text-[17px] font-bold leading-5 tracking-[-0.3px]">Paulwaat</p>
          <p className="text-[12px] text-muted">Built with Gemini on Google Cloud</p>
        </div>
      </div>
      <p className="absolute bottom-6 left-8 max-w-[260px] text-[12px] leading-[1.45] text-muted">
        Open this link on your phone to record with the camera and add it to your home screen.
      </p>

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
              title="Paulwaat app"
              src={`${window.location.pathname}?device`}
              allow="camera; microphone; geolocation; clipboard-write; web-share; fullscreen"
              className="h-full w-full border-0"
            />
            {/* status bar — difference blend keeps it legible on light and dark screens */}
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
  );
}
