import { useEffect, useRef, useState } from 'react';
import { askAgent, fetchReportPhotos, sendWithGmail, type AgentAction } from '../data/api';
import { speak, stopSpeaking, unlockAudio } from '../data/voice';
import { ArrowIcon, CheckIcon, CloseIcon, GeminiSpark, SpeakerIcon } from './icons';

interface Message {
  role: 'user' | 'model';
  text: string;
  actions?: AgentAction[];
  steps?: string[];
}

interface AgentSheetProps {
  onClose: () => void;
  onOpen: (action: Extract<AgentAction, { type: 'open' }>) => void;
  onEmailSent: (reportId: string, threadId: string | undefined, authority: 'PMC' | 'Maha Metro') => void;
}

const SUGGESTIONS = [
  'Which exit near me is best for a wheelchair?',
  'What’s wrong at Swargate right now?',
  'Email PMC about my latest report',
  'PMC चा हेल्पलाइन नंबर काय आहे?',
];

const STEP_LABELS: Record<string, string> = {
  find_nearest_exits: 'Found exits near you',
  get_station_status: 'Checked live station data',
  list_my_reports: 'Read your reports',
  search_web: 'Searched Google',
  open_in_app: 'Prepared a shortcut',
  email_complaint: 'Drafted an email',
};

const MAX_VOICE_MS = 15_000;

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error('Could not read the recording.'));
    reader.readAsDataURL(blob);
  });
}

function EmailCard({ action, onSent }: { action: Extract<AgentAction, { type: 'email' }>; onSent: (threadId: string | undefined) => void }) {
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [open, setOpen] = useState(false);
  async function send() {
    setState('sending');
    try {
      const photos = await fetchReportPhotos(action.reportId).catch(() => []);
      const threadId = await sendWithGmail(action.to, action.subject, action.body, photos);
      setState('sent');
      onSent(threadId);
    } catch {
      setState('error');
    }
  }
  return (
    <div className="flex flex-col gap-2 rounded-[20px] bg-white p-3.5 shadow-[0_0_0_1px_#E9EEF6]">
      <span className="font-code text-[11px] text-muted">// email ready · {action.authority}</span>
      <span className="text-[12px] text-muted">To <span className="font-code text-ink">{action.to}</span></span>
      <span lang={action.language} className="text-[14px] font-semibold leading-[1.35]">{action.subject}</span>
      <button type="button" onClick={() => setOpen(!open)} className="self-start text-[13px] font-semibold text-primary">{open ? 'Hide email' : 'Read the full email'}</button>
      {open && <pre lang={action.language} className="max-h-[220px] overflow-y-auto whitespace-pre-wrap rounded-xl bg-surface p-3 font-sans text-[12px] leading-[1.45]">{action.body}</pre>}
      {state === 'sent' ? (
        <span className="flex items-center justify-center gap-1.5 rounded-full bg-[#E6F4EA] px-3 py-2 text-[13px] font-semibold text-[#146C2E]"><CheckIcon size={15} /> Sent from your Gmail</span>
      ) : (
        <button type="button" onClick={() => void send()} disabled={state === 'sending'} className="gemini-action flex h-11 items-center justify-center gap-2 rounded-full text-[14px] font-semibold disabled:opacity-60">
          <GeminiSpark size={14} white /> {state === 'sending' ? 'Sending…' : 'Send from my Gmail'}
        </button>
      )}
      {state === 'error' && <span className="text-[12px] text-[#B3261E]">Couldn’t send. Allow the Gmail pop-up, or use the complaint screen’s “Mail app”.</span>}
    </div>
  );
}

export function AgentSheet({ onClose, onOpen, onEmailSent }: AgentSheetProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState('');
  const [voiceReplies, setVoiceReplies] = useState(true);
  const [speaking, setSpeaking] = useState<number | null>(null);
  const location = useRef<{ lat: number; lng: number } | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    navigator.geolocation?.getCurrentPosition((p) => { location.current = { lat: p.coords.latitude, lng: p.coords.longitude }; }, () => undefined, { maximumAge: 300_000, timeout: 10_000 });
    return () => {
      stopSpeaking();
      if (recorder.current?.state === 'recording') recorder.current.stop();
    };
  }, []);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [messages, busy]);

  function say(text: string, index: number) {
    setSpeaking(index);
    void speak(text, () => setSpeaking((current) => (current === index ? null : current)));
  }

  async function send(input: { text?: string; audio?: { data: string; mimeType: string } }) {
    unlockAudio(); // inside the tap, so iPhone allows the reply to play later
    setError('');
    setBusy(true);
    if (input.text) setMessages((m) => [...m, { role: 'user', text: input.text! }]);
    try {
      const turn = await askAgent({ ...input, history: messages.map(({ role, text }) => ({ role, text })), location: location.current });
      const next = [...messages, ...(input.text ? [{ role: 'user' as const, text: input.text }] : [{ role: 'user' as const, text: turn.heard }]), { role: 'model' as const, text: turn.reply, actions: turn.actions, steps: turn.steps }];
      setMessages(next);
      if (input.audio && voiceReplies) say(turn.reply, next.length - 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleVoice() {
    if (recording) return recorder.current?.stop();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return setError('Voice isn’t available in this browser. Type instead.');
    try {
      unlockAudio();
      stopSpeaking();
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 32_000 } : undefined);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunks, { type: (rec.mimeType || type || 'audio/webm').split(';')[0] });
        if (blob.size < 2000) return setError('That was too short. Hold on a moment longer.');
        void send({ audio: { data: await blobToBase64(blob), mimeType: blob.type } });
      };
      recorder.current = rec;
      rec.start();
      setRecording(true);
      window.setTimeout(() => rec.state === 'recording' && rec.stop(), MAX_VOICE_MS);
    } catch {
      setError('Microphone permission is off. Allow it in browser settings, or type instead.');
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Ask Stroll" className="fixed inset-0 z-[65] flex flex-col bg-surface">
      <div aria-hidden="true" className="gemini-glow pointer-events-none absolute -left-20 -right-20 -top-[140px] h-[380px] opacity-70" />
      <header className="relative flex items-center justify-between px-5 pb-2 pt-[calc(var(--sat)+10px)]">
        <div className="flex items-center gap-2">
          <GeminiSpark size={22} />
          <span className="text-[20px] font-black tracking-[-0.5px]">Ask Stroll</span>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => { setVoiceReplies(!voiceReplies); stopSpeaking(); }} aria-pressed={voiceReplies} className="flex h-9 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-muted">
            <SpeakerIcon on={voiceReplies} /> {voiceReplies ? 'Voice on' : 'Voice off'}
          </button>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-full active:bg-white"><CloseIcon /></button>
        </div>
      </header>

      <div className="relative flex flex-1 flex-col gap-3 overflow-y-auto px-5 pb-4">
        {messages.length === 0 && (
          <div className="flex flex-col gap-4 pt-6">
            <span className="font-code text-[13px] text-muted">// a Gemini agent for Pune’s footpaths</span>
            <h2 className="text-[34px] font-black leading-[1.02] tracking-[-1.2px]">Ask in English, मराठी or हिंदी.</h2>
            <p className="text-[15px] leading-[1.5] text-muted">It checks live audits for any station, finds the best exit for who you walk with, looks up helplines on Google, opens the camera at the right exit, and emails your complaint from your Gmail once you tap Send.</p>
            <div className="flex flex-col gap-2">
              {SUGGESTIONS.map((s) => (
                <button key={s} type="button" onClick={() => void send({ text: s })} disabled={busy} className="rounded-2xl bg-white px-4 py-3 text-left text-[14px] font-medium shadow-[0_0_0_1px_#E9EEF6] active:bg-[#f8fafd]">{s}</button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m, i) =>
          m.role === 'user' ? (
            <p key={i} className="max-w-[85%] self-end rounded-[20px] rounded-br-md bg-primary px-4 py-2.5 text-[15px] leading-[1.4] text-white">{m.text}</p>
          ) : (
            <div key={i} className="flex max-w-[92%] flex-col gap-2 self-start">
              {(m.steps?.length ?? 0) > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {[...new Set(m.steps)].map((step) => (
                    <span key={step} className="flex items-center gap-1 rounded-full bg-ai-tint px-2.5 py-1 font-code text-[11px] text-primary"><CheckIcon size={12} /> {STEP_LABELS[step] ?? step}</span>
                  ))}
                </div>
              )}
              <div className="flex gap-2.5 rounded-[20px] rounded-tl-md bg-white px-4 py-3 shadow-[0_0_0_1px_#E9EEF6]">
                <GeminiSpark size={16} className="mt-0.5 shrink-0" />
                <p className="text-[15px] leading-[1.45]">{m.text}</p>
              </div>
              <button
                type="button"
                onClick={() => (speaking === i ? stopSpeaking() : say(m.text, i))}
                aria-label={speaking === i ? 'Stop reading aloud' : 'Read aloud'}
                className="-mt-1 flex h-8 items-center gap-1.5 self-start rounded-full px-2.5 text-[12px] font-semibold text-primary active:bg-ai-tint"
              >
                <SpeakerIcon on={speaking === i} /> {speaking === i ? 'Stop' : 'Listen'}
              </button>
              {m.actions?.map((action, j) =>
                action.type === 'open' ? (
                  <button key={j} type="button" onClick={() => onOpen(action)} className="flex h-11 items-center gap-1.5 self-start rounded-full bg-primary px-5 text-[14px] font-semibold text-white">{action.label} <ArrowIcon size={15} /></button>
                ) : (
                  <EmailCard key={j} action={action} onSent={(threadId) => onEmailSent(action.reportId, threadId, action.authority)} />
                ),
              )}
            </div>
          ),
        )}
        {busy && (
          <div className="flex items-center gap-2 self-start rounded-full bg-white px-4 py-2.5 shadow-[0_0_0_1px_#E9EEF6]">
            <GeminiSpark size={14} className="animate-pulse" /><span className="text-[13px] text-muted">Gemini is working…</span>
          </div>
        )}
        {error && <p role="alert" className="self-center rounded-2xl bg-[#FCE8E6] px-4 py-2.5 text-[13px] text-[#B3261E]">{error}</p>}
        <div ref={endRef} />
      </div>

      <form
        onSubmit={(e) => { e.preventDefault(); const text = draft.trim(); if (text && !busy) { setDraft(''); void send({ text }); } }}
        className="relative flex items-center gap-2 border-t border-hairline bg-white px-4 pt-3 pb-[max(var(--sab),12px)]"
      >
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={recording ? 'Listening… tap stop when done' : 'Ask about any station or exit'} aria-label="Message" disabled={recording} className="h-12 min-w-0 flex-1 rounded-full bg-surface px-4 text-[15px] outline-none" />
        {draft.trim() ? (
          <button type="submit" disabled={busy} className="h-12 rounded-full bg-primary px-5 text-[15px] font-semibold text-white disabled:opacity-60">Ask</button>
        ) : (
          <button type="button" onClick={() => void toggleVoice()} disabled={busy} aria-label={recording ? 'Stop recording' : 'Speak'} className={`flex h-12 w-12 items-center justify-center rounded-full text-white disabled:opacity-60 ${recording ? 'bg-[#EA4335]' : 'gemini-action'}`}>
            {recording ? <span className="h-4 w-4 rounded-sm bg-white" /> : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
            )}
          </button>
        )}
      </form>
    </div>
  );
}
