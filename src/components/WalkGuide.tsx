import { useEffect, useRef, useState } from 'react';
import { idToken } from '../data/api';
import { pcmToFloat } from '../data/voice';
import { CloseIcon, GeminiSpark } from './icons';

type Lang = 'en' | 'mr' | 'hi';
type State = 'idle' | 'connecting' | 'live' | 'ended';

const LANGS: Array<[Lang, string]> = [['en', 'English'], ['mr', 'मराठी'], ['hi', 'हिंदी']];
const FRAME_MS = 1000;

const toBase64 = (bytes: Uint8Array) => {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
};

/** Mic float samples at the device rate -> 16 kHz 16-bit PCM (simple averaging decimation). */
function to16kPcm(input: Float32Array, rate: number): Uint8Array {
  const ratio = rate / 16_000;
  const out = new Int16Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j += 1) sum += input[j];
    const v = Math.max(-1, Math.min(1, sum / Math.max(1, end - start)));
    out[i] = v < 0 ? v * 0x8000 : v * 0x7fff;
  }
  return new Uint8Array(out.buffer);
}

/**
 * Walk guide: Gemini Live watches the rear camera (1 frame a second) and speaks short warnings,
 * like "Broken slab two steps ahead, keep right". The mic is off until the user taps Ask.
 */
export function WalkGuide({ exitId, onClose }: { exitId?: string; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const cleanup = useRef<() => void>(() => {});
  const micOn = useRef(false);
  const [lang, setLang] = useState<Lang>('en');
  const [state, setState] = useState<State>('idle');
  const [caption, setCaption] = useState('');
  const [heard, setHeard] = useState('');
  const [mic, setMic] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => () => cleanup.current(), []);

  async function start() {
    setState('connecting');
    setMessage('');
    setCaption('');
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 640 } }, audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      setState('ended');
      setMessage('Stroll needs the camera and microphone for the walk guide. Allow them in your browser settings.');
      return;
    }
    const video = videoRef.current!;
    video.srcObject = stream;
    void video.play().catch(() => undefined);

    const audio = new AudioContext();
    void audio.resume();
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/live`);
    let playAt = 0;
    let carry = new Uint8Array(0);
    const playing: AudioBufferSourceNode[] = [];
    const canvas = document.createElement('canvas');
    let frameTimer = 0;
    let wakeLock: { release: () => Promise<void> } | null = null;
    void (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen').then((l) => { wakeLock = l; }).catch(() => undefined);

    // Mic: only streamed while the user has Ask switched on.
    const micSource = audio.createMediaStreamSource(stream);
    const processor = audio.createScriptProcessor(4096, 1, 1);
    processor.onaudioprocess = (e) => {
      if (micOn.current && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'audio', data: toBase64(to16kPcm(e.inputBuffer.getChannelData(0), audio.sampleRate)) }));
    };
    micSource.connect(processor);
    processor.connect(audio.destination);

    cleanup.current = () => {
      window.clearInterval(frameTimer);
      if (ws.readyState <= WebSocket.OPEN) ws.close();
      processor.disconnect();
      micSource.disconnect();
      playing.forEach((s) => { try { s.stop(); } catch { /* done */ } });
      stream.getTracks().forEach((t) => t.stop());
      void audio.close();
      void wakeLock?.release();
      cleanup.current = () => {};
    };

    ws.onopen = async () => {
      try {
        ws.send(JSON.stringify({ type: 'start', token: await idToken(), lang, exitId }));
      } catch (e) {
        setMessage(e instanceof Error ? e.message : 'Please sign in again.');
        cleanup.current();
        setState('ended');
      }
    };
    ws.onmessage = (event) => {
      const m = JSON.parse(String(event.data)) as { type: string; data?: string; text?: string; reason?: string };
      if (m.type === 'ready') {
        setState('live');
        frameTimer = window.setInterval(() => {
          if (!video.videoWidth || ws.readyState !== WebSocket.OPEN) return;
          const scale = Math.min(1, 640 / video.videoWidth);
          canvas.width = Math.round(video.videoWidth * scale);
          canvas.height = Math.round(video.videoHeight * scale);
          canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height);
          ws.send(JSON.stringify({ type: 'frame', data: canvas.toDataURL('image/jpeg', 0.6).split(',')[1] }));
        }, FRAME_MS);
      } else if (m.type === 'audio' && m.data) {
        const bytes = Uint8Array.from(atob(m.data), (c) => c.charCodeAt(0));
        const joined = new Uint8Array(carry.length + bytes.length);
        joined.set(carry);
        joined.set(bytes, carry.length);
        const { samples, rest } = pcmToFloat(joined);
        carry = rest;
        if (!samples.length) return;
        const buffer = audio.createBuffer(1, samples.length, 24_000);
        buffer.copyToChannel(samples, 0);
        const source = audio.createBufferSource();
        source.buffer = buffer;
        source.connect(audio.destination);
        playAt = Math.max(playAt, audio.currentTime + 0.05);
        source.start(playAt);
        playAt += buffer.duration;
        playing.push(source);
        source.onended = () => playing.splice(playing.indexOf(source), 1);
      } else if (m.type === 'text' && m.text) {
        setCaption((c) => c + m.text);
      } else if (m.type === 'turn') {
        setCaption((c) => { if (c.trim()) navigator.vibrate?.(c.trim().toLowerCase().startsWith('clear') ? 0 : 120); return c; });
        window.setTimeout(() => setCaption(''), 4000);
      } else if (m.type === 'heard' && m.text) {
        setHeard((h) => (h + m.text).slice(-120));
      } else if (m.type === 'interrupted') {
        playing.forEach((s) => { try { s.stop(); } catch { /* done */ } });
        playAt = 0;
      } else if (m.type === 'ended') {
        setMessage(m.reason && m.reason !== 'closed' ? m.reason : '');
        cleanup.current();
        setState('ended');
      }
    };
    ws.onerror = () => {
      setMessage('Could not reach the walk guide. Check your connection.');
      cleanup.current();
      setState('ended');
    };
  }

  function stop() {
    cleanup.current();
    setState('ended');
  }

  function toggleMic() {
    micOn.current = !micOn.current;
    setMic(micOn.current);
    if (micOn.current) setHeard('');
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Walk guide" className="fixed inset-0 z-[60] flex flex-col bg-black text-white">
      <video ref={videoRef} muted playsInline className="absolute inset-0 h-full w-full object-cover opacity-90" />
      <div className="relative flex items-center justify-between px-4 pt-[calc(var(--sat)+10px)]">
        <span className="flex items-center gap-2 rounded-full bg-black/55 px-3 py-1.5 text-[13px] font-semibold">
          <GeminiSpark size={14} white /> {state === 'live' ? 'Gemini Live is watching the path' : 'Walk guide'}
        </span>
        <button type="button" onClick={() => { stop(); onClose(); }} aria-label="Close walk guide" className="flex h-11 w-11 items-center justify-center rounded-full bg-black/55"><CloseIcon /></button>
      </div>

      <div className="relative mt-auto flex flex-col gap-3 px-4 pb-[calc(max(var(--sab),14px)+12px)]">
        <p aria-live="assertive" className="min-h-[64px] rounded-3xl bg-black/70 px-4 py-3 text-[24px] font-bold leading-tight">
          {caption || (state === 'live' ? 'Point the phone at the path ahead.' : state === 'connecting' ? 'Connecting to Gemini…' : '')}
        </p>
        {mic && heard && <p className="rounded-2xl bg-black/55 px-3 py-2 text-[13px] text-white/80">You: {heard}</p>}
        {message && <p role="alert" className="rounded-2xl bg-[#FCE8E6] px-3 py-2 text-[13px] text-[#B3261E]">{message}</p>}

        {state === 'idle' || state === 'ended' ? (
          <div className="flex flex-col gap-3 rounded-[28px] bg-white p-4 text-ink">
            <p className="text-[14px] leading-snug">Hold the phone at chest height, camera facing forward. Gemini looks once a second and warns you about hazards in the next 10 metres. Tap Ask to talk to it.</p>
            <div className="flex gap-1 self-start rounded-full bg-hairline p-1" role="radiogroup" aria-label="Language">
              {LANGS.map(([id, label]) => (
                <button key={id} type="button" role="radio" aria-checked={lang === id} lang={id} onClick={() => setLang(id)} className={`h-9 rounded-full px-3 text-[13px] font-semibold ${lang === id ? 'bg-white text-primary shadow-[0_1px_3px_rgba(31,31,31,.15)]' : 'text-muted'}`}>{label}</button>
              ))}
            </div>
            <button type="button" onClick={() => void start()} className="gemini-action flex h-14 items-center justify-center gap-2 rounded-full text-[17px] font-semibold"><GeminiSpark size={18} white /> Start walk guide</button>
            <p className="text-[11px] leading-4 text-muted">AI guidance can miss things. Keep using your cane, companion or usual caution. Sessions last up to 4 minutes.</p>
          </div>
        ) : (
          <div className="flex gap-2.5">
            <button type="button" onClick={toggleMic} aria-pressed={mic} disabled={state !== 'live'} className={`h-16 flex-1 rounded-full text-[17px] font-semibold disabled:opacity-60 ${mic ? 'bg-[#EA4335] text-white' : 'bg-white text-ink'}`}>{mic ? 'Listening… tap to stop' : 'Ask'}</button>
            <button type="button" onClick={stop} className="h-16 rounded-full bg-black/70 px-6 text-[17px] font-semibold">Stop</button>
          </div>
        )}
      </div>
    </div>
  );
}
