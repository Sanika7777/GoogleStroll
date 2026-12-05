import { useEffect, useRef, useState } from 'react';
import { fetchReportPhotos, findPrivateRegions, visualiseFix, type Recheck } from '../data/api';
import { AFFECTED_GROUPS, type AffectedGroup, type AnalysisResult, type HazardFinding } from '../data/analysis';
import { AutoText, BackIcon, CheckIcon, GeminiSpark, ShareIcon, formatClip, formatWhen, severity, tone } from './icons';
import { ScoreRing } from './ScoreRing';
import type { ReportPhoto } from '../data/stations';

export const ANALYSIS_STAGES = [
  'Checking this is a footpath video',
  'Spotting hazards frame by frame',
  'Rating severity and who is affected',
  'Scoring walkability out of 100',
];

const GROUP_SHORT: Record<AffectedGroup, string> = {
  wheelchair: 'Wheelchair',
  elderly: 'Elderly',
  pram: 'Pram',
  visually_impaired: 'Low vision',
};

function affectsText(groups: AffectedGroup[]) {
  if (groups.length === AFFECTED_GROUPS.length) return 'Everyone';
  return groups.length ? groups.map((g) => GROUP_SHORT[g]).join(' · ') : 'Not specified';
}

/* Analysing */

interface AnalysingProps {
  title: string;
  previewUrl: string | null;
  durationSeconds: number;
  stage: number;
  hazardTimes: number[];
  demo: boolean;
  error: string | null;
  onBack: () => void;
  onRetry: () => void;
  onSeeResults: () => void;
}

export function AnalysingScreen({ title, previewUrl, durationSeconds, stage, hazardTimes, demo, error, onBack, onRetry, onSeeResults }: AnalysingProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [time, setTime] = useState(0);
  const ready = stage >= ANALYSIS_STAGES.length;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-white">
      <div aria-hidden="true" className="gemini-glow pointer-events-none absolute -left-20 -right-20 -top-[120px] h-[420px]" />
      <div className="relative flex min-h-full flex-col gap-5 px-5 pb-[calc(max(var(--sab),14px)+20px)] pt-[calc(var(--sat)+2px)]">
        <header className="flex items-center gap-3 pt-2">
          <button type="button" onClick={onBack} aria-label="Back" className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full"><BackIcon /></button>
          <span className="text-[16px] font-semibold">{title}</span>
          {demo && <span className="ml-auto rounded-xl bg-[#FEF7E0] px-2.5 py-1 text-[11px] font-semibold text-[#7A5900]">Demo mode</span>}
        </header>

        <div className="flex flex-col items-center gap-3 pt-1">
          <div className="relative flex h-24 w-24 items-center justify-center">
            <div aria-hidden="true" className={`gemini-ring absolute inset-0 rounded-full ${ready || error ? '' : 'animate-spin-slow'}`} />
            <div aria-hidden="true" className="absolute inset-[5px] rounded-full bg-white" />
            <GeminiSpark size={44} className="relative" />
          </div>
          <h1 className="text-[24px] font-semibold tracking-[-0.3px]" aria-live="polite">{error ? 'Analysis stopped' : ready ? 'Analysis ready' : 'Analysing walk…'}</h1>
          <p className="text-center text-[14px] text-muted">Gemini is watching your {Math.round(durationSeconds)}-second walk</p>
        </div>

        <div className="relative h-[150px] overflow-hidden rounded-[20px] bg-[#3B3E42]">
          {previewUrl && (
            <video
              ref={videoRef}
              src={previewUrl}
              muted
              playsInline
              autoPlay
              loop
              onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
          <span className="absolute left-3 top-3 rounded-lg bg-black/60 px-2 py-0.5 font-code text-[12px] text-white">{formatClip(time).padStart(5, '0')}</span>
          <div className="absolute inset-x-3 bottom-3 h-1.5 rounded-full bg-white/30">
            <div className="h-1.5 rounded-full bg-white transition-[width] duration-500" style={{ width: `${Math.min(100, stage * 26)}%` }} />
            {hazardTimes.map((t, i) => (
              <span key={i} className="absolute -top-1 h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-white" style={{ left: `${(t / Math.max(1, durationSeconds)) * 100}%`, background: i % 2 ? '#FBBC04' : '#EA4335' }} />
            ))}
          </div>
        </div>

        <ol className="flex flex-col gap-1">
          {ANALYSIS_STAGES.map((label, i) => {
            const done = i < stage;
            const now = i === stage && !error;
            return (
              <li key={label} className="flex h-11 items-center gap-3">
                <span
                  aria-hidden="true"
                  className={`flex h-6 w-6 items-center justify-center rounded-full text-[13px] font-bold text-white ${done ? 'bg-[#34A853]' : now ? 'animate-spin-fast border-[3px] border-[#969DFF] border-t-[#3186FF]' : 'border-2 border-outline'}`}
                >
                  {done && <CheckIcon size={14} />}
                </span>
                <span className={`text-[15px] ${done ? 'text-ink' : now ? 'font-semibold text-primary' : 'text-[#757775]'}`}>{label}</span>
              </li>
            );
          })}
        </ol>

        {error && (
          <div role="alert" className="flex flex-col gap-3 rounded-[20px] bg-[#FCE8E6] p-4 text-[14px] text-[#B3261E]">
            {error}
            <div className="flex gap-2">
              <button type="button" onClick={onRetry} className="h-10 rounded-full bg-[#B3261E] px-4 text-[13px] font-semibold text-white">Try again</button>
              <button type="button" onClick={onBack} className="h-10 rounded-full border border-[#B3261E]/40 px-4 text-[13px] font-semibold">Record another</button>
            </div>
          </div>
        )}

        <div className="mt-auto flex flex-col gap-2.5 pt-4">
          {ready && !error && (
            <button type="button" onClick={onSeeResults} className="animate-sheet h-[52px] rounded-full bg-primary text-[15px] font-semibold text-white">See results</button>
          )}
          <p className="text-center text-[12px] text-muted">
            {demo ? 'Sample findings · connect Gemini on Cloud Run for real analysis' : 'Keep faces and number plates out of frame · clips are stored privately'}
          </p>
        </div>
      </div>
    </div>
  );
}

/* Results */

function useThumbnails(url: string | null, times: number[]) {
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  const key = times.join(',');
  useEffect(() => {
    if (!url || !times.length) return;
    let cancelled = false;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = url;
    const canvas = document.createElement('canvas');
    canvas.width = 112;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    const grab = (t: number) =>
      new Promise<void>((resolve) => {
        const done = () => {
          video.removeEventListener('seeked', done);
          if (ctx && video.videoWidth) {
            const scale = Math.max(canvas.width / video.videoWidth, canvas.height / video.videoHeight);
            const w = video.videoWidth * scale;
            const h = video.videoHeight * scale;
            ctx.drawImage(video, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
            const data = canvas.toDataURL('image/jpeg', 0.7);
            if (!cancelled) setThumbs((prev) => ({ ...prev, [t]: data }));
          }
          resolve();
        };
        video.addEventListener('seeked', done);
        video.currentTime = Math.max(0.05, t);
        window.setTimeout(done, 1500); // best-effort: some browsers never fire seeked
      });
    video.addEventListener(
      'loadeddata',
      async () => {
        for (const t of [...new Set(times)]) {
          if (cancelled) return;
          await grab(t);
        }
      },
      { once: true },
    );
    return () => {
      cancelled = true;
      video.removeAttribute('src');
      video.load();
    };
  }, [url, key]);
  return thumbs;
}

/** One frame of the clip as base64 JPEG (no data: prefix). */
function grabFrame(url: string, t: number, maxSide = 768, quality = 0.85): Promise<string> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    const fail = () => reject(new Error('Could not read that moment of the clip.'));
    video.onerror = fail;
    video.onloadeddata = () => { video.currentTime = Math.max(0.05, t); };
    video.onseeked = () => {
      const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx || !canvas.width) return fail();
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', quality).split(',')[1]);
      video.removeAttribute('src');
      video.load();
    };
    video.src = url;
  });
}

/** Pixelates boxes ([ymin, xmin, ymax, xmax] on 0-1000) in a base64 JPEG. Pixelation, not
 *  ctx.filter blur, because iOS Safari ignores canvas filters. Boxes grow 15% to cover hairlines. */
export function pixelate(data: string, boxes: number[][]): Promise<string> {
  if (!boxes.length) return Promise.resolve(data);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('Could not read the photo.'));
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const tiny = document.createElement('canvas');
      const tctx = tiny.getContext('2d')!;
      for (const [y0, x0, y1, x1] of boxes) {
        const padX = ((x1 - x0) * 0.15) / 1000;
        const padY = ((y1 - y0) * 0.15) / 1000;
        const x = Math.max(0, (x0 / 1000 - padX) * canvas.width);
        const y = Math.max(0, (y0 / 1000 - padY) * canvas.height);
        const w = Math.min(canvas.width - x, ((x1 - x0) / 1000 + 2 * padX) * canvas.width);
        const h = Math.min(canvas.height - y, ((y1 - y0) / 1000 + 2 * padY) * canvas.height);
        if (w < 1 || h < 1) continue;
        tiny.width = Math.max(1, Math.round(w / 14));
        tiny.height = Math.max(1, Math.round(h / 14));
        tctx.drawImage(canvas, x, y, w, h, 0, 0, tiny.width, tiny.height);
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tiny, 0, 0, tiny.width, tiny.height, x, y, w, h);
        ctx.imageSmoothingEnabled = true;
      }
      resolve(canvas.toDataURL('image/jpeg', 0.7).split(',')[1]);
    };
    img.src = `data:image/jpeg;base64,${data}`;
  });
}

/** The clip's main images for the complaint email: one frame per most severe hazard (max 4),
 *  with faces and number plates pixelated. Frames that fail are skipped so saving never blocks;
 *  if redaction itself fails, no photos are kept (privacy fails closed). */
export async function grabHazardPhotos(url: string, hazards: HazardFinding[]): Promise<ReportPhoto[]> {
  const picked = [...hazards]
    .sort((a, b) => b.severity - a.severity || a.timestamp_sec - b.timestamp_sec)
    .filter((h, i, all) => all.findIndex((o) => Math.round(o.timestamp_sec) === Math.round(h.timestamp_sec)) === i)
    .slice(0, 4);
  const photos: ReportPhoto[] = [];
  for (const h of picked) {
    const timeout = new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error('timeout')), 4000));
    try {
      photos.push({ timestamp_sec: h.timestamp_sec, type: h.type, data: await Promise.race([grabFrame(url, h.timestamp_sec, 900, 0.7), timeout]) });
    } catch {
      /* skip this frame */
    }
  }
  if (!photos.length) return photos;
  try {
    const boxes = await findPrivateRegions(photos.map((p) => p.data));
    return await Promise.all(photos.map(async (p, i) => ({ ...p, data: await pixelate(p.data, boxes[i] ?? []) })));
  } catch {
    return [];
  }
}

/* Re-check of an earlier audit at this exit */

const VERDICT = {
  fixed: { word: 'Fixed', bg: '#E6F4EA', text: '#146C2E' },
  still_there: { word: 'Still there', bg: '#FCE8E6', text: '#B3261E' },
  not_visible: { word: 'Not in this clip', bg: '#F0F4F9', text: '#444746' },
} as const;

function RecheckCard({ recheck, previewUrl }: { recheck: Recheck; previewUrl: string | null }) {
  const [pairs, setPairs] = useState<Record<number, { before?: string; after?: string }>>({});
  useEffect(() => {
    let cancelled = false;
    const fixed = recheck.items.filter((i) => i.status === 'fixed');
    if (!fixed.length) return;
    void fetchReportPhotos(recheck.reportId).catch(() => []).then(async (photos) => {
      for (const item of fixed) {
        const before = photos.find((p) => p.type === item.type && Math.abs(p.timestamp_sec - item.earlier_timestamp_sec) < 1)?.data;
        const after = previewUrl ? await grabFrame(previewUrl, item.timestamp_sec, 480, 0.75).catch(() => undefined) : undefined;
        if (!cancelled) setPairs((p) => ({ ...p, [item.index]: { before, after } }));
      }
    });
    return () => { cancelled = true; };
  }, [recheck, previewUrl]);

  return (
    <section className="gemini-border flex flex-col gap-3 rounded-[28px] bg-white p-[18px]">
      <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.4px] text-primary"><GeminiSpark size={12} /> GEMINI RE-CHECKED THE LAST AUDIT HERE</span>
      <p className="text-[13px] text-muted">From {formatWhen(new Date(recheck.recordedAt), true)}. Fixes Gemini can see in your clip are marked fixed for everyone.</p>
      {recheck.items.map((item) => (
        <div key={item.index} className="flex flex-col gap-2 border-t border-hairline pt-2.5 first-of-type:border-0 first-of-type:pt-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[14px] font-semibold">{item.type}</span>
            <span className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold" style={{ background: VERDICT[item.status].bg, color: VERDICT[item.status].text }}>{VERDICT[item.status].word}</span>
          </div>
          <p className="text-[12px] leading-4 text-muted">{item.reason}</p>
          {pairs[item.index]?.after && (
            <div className="grid grid-cols-2 gap-1.5">
              {([['Before', pairs[item.index].before], ['Now', pairs[item.index].after]] as const).map(([label, data]) => (
                <div key={label} className="relative overflow-hidden rounded-2xl bg-[#3B3E42]">
                  {data ? <img src={`data:image/jpeg;base64,${data}`} alt={`${item.type}, ${label.toLowerCase()}`} className="aspect-square w-full object-cover" /> : <div className="flex aspect-square items-center justify-center text-[12px] text-white/70">No earlier photo</div>}
                  <span className="absolute left-1.5 top-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">{label}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}

type Fix = { state: 'loading' } | { state: 'done'; before: string; after: string } | { state: 'error'; message: string };

function SeeItFixed({ fix, onStart }: { fix?: Fix; onStart: () => void }) {
  if (!fix || fix.state === 'error') {
    return (
      <div className="flex flex-col gap-1.5">
        <button type="button" onClick={onStart} className="gemini-action flex h-10 items-center justify-center gap-2 rounded-full px-4 text-[13px] font-semibold">
          <GeminiSpark size={14} white /> See it fixed
        </button>
        {fix?.state === 'error' && <p role="alert" className="text-[12px] text-[#B3261E]">{fix.message}</p>}
      </div>
    );
  }
  if (fix.state === 'loading') {
    return (
      <div className="flex flex-col gap-2">
        <div className="shimmer aspect-[4/3] w-full rounded-2xl" />
        <p className="flex items-center gap-1.5 text-[12px] text-muted"><GeminiSpark size={13} className="animate-pulse" /> Gemini is drawing the repaired footpath. About 20 seconds.</p>
      </div>
    );
  }
  return (
    <figure className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-1.5">
        {([['Now', `data:image/jpeg;base64,${fix.before}`], ['Fixed', fix.after]] as const).map(([label, src]) => (
          <div key={label} className="relative overflow-hidden rounded-2xl bg-[#3B3E42]">
            <img src={src} alt={label === 'Now' ? 'The hazard in your clip' : 'Gemini illustration of the repaired footpath'} className="aspect-square w-full object-cover" />
            <span className={`absolute left-1.5 top-1.5 flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${label === 'Now' ? 'bg-black/60 text-white' : 'gemini-action'}`}>
              {label === 'Fixed' && <GeminiSpark size={10} white />}{label}
            </span>
          </div>
        ))}
      </div>
      <figcaption className="text-[11px] leading-4 text-muted">AI illustration of a possible repair, drawn by Gemini from your clip. Not a real photo.</figcaption>
    </figure>
  );
}

interface ResultProps {
  analysis: AnalysisResult;
  recheck?: Recheck | null;
  title: string;
  previewUrl: string | null;
  durationSeconds: number;
  recordedAt: Date;
  demo: boolean;
  saving: boolean;
  error: string | null;
  onChange: (next: AnalysisResult) => void;
  onBack: () => void;
  onPostToMap: () => void;
  onGenerateComplaint: () => void;
}

export function ResultScreen({ analysis, recheck, title, previewUrl, durationSeconds, recordedAt, demo, saving, error, onChange, onBack, onPostToMap, onGenerateComplaint }: ResultProps) {
  const [open, setOpen] = useState(0);
  const [editing, setEditing] = useState<number | null>(null);
  const [fixes, setFixes] = useState<Record<string, Fix>>({});
  const thumbs = useThumbnails(previewUrl, analysis.hazards.map((h) => h.timestamp_sec));
  const t = tone(analysis.walkability_score);
  const when = formatWhen(recordedAt);

  const patch = (index: number, value: Partial<HazardFinding>) =>
    onChange({ ...analysis, hazards: analysis.hazards.map((h, i) => (i === index ? { ...h, ...value } : h)) });
  const remove = (index: number) => {
    onChange({ ...analysis, hazards: analysis.hazards.filter((_, i) => i !== index) });
    setOpen(-1);
    setEditing(null);
  };

  // Keyed by hazard type + time so edits or deletions never show another hazard's picture.
  const fixKey = (h: HazardFinding) => `${h.type}@${h.timestamp_sec}`;
  async function seeItFixed(h: HazardFinding) {
    const key = fixKey(h);
    setFixes((f) => ({ ...f, [key]: { state: 'loading' } }));
    try {
      const before = await grabFrame(previewUrl!, h.timestamp_sec);
      const { image } = await visualiseFix(before, { type: h.type, description: h.description });
      setFixes((f) => ({ ...f, [key]: { state: 'done', before, after: image } }));
    } catch (e) {
      setFixes((f) => ({ ...f, [key]: { state: 'error', message: e instanceof Error ? e.message : 'Gemini could not draw this one.' } }));
    }
  }

  async function share() {
    const text = `${title}: walkability ${analysis.walkability_score}/100 (${t.word}). ${analysis.summary}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Stroll audit', text, url: window.location.origin });
      else await navigator.clipboard.writeText(text);
    } catch {
      /* user cancelled share sheet */
    }
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-surface">
      <div className="flex flex-col gap-3.5 px-5 pb-[calc(max(var(--sab),14px)+100px)] pt-[calc(var(--sat)+2px)]">
        <header className="flex items-center justify-between pt-2">
          <button type="button" onClick={onBack} aria-label="Back" className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full active:bg-white"><BackIcon /></button>
          <h1 className="text-[16px] font-semibold">Audit result</h1>
          <button type="button" onClick={() => void share()} aria-label="Share" className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full active:bg-white"><ShareIcon /></button>
        </header>

        <section className="flex flex-col gap-3 rounded-[28px] bg-white p-[18px]">
          <div className="flex items-center gap-4">
            <ScoreRing score={analysis.walkability_score} size={96} caption="walkability" />
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-[20px] font-semibold">{t.word} walk</span>
              <span className="truncate text-[13px] text-muted">{title}</span>
              <span className="text-[13px] text-muted">{when} · {Math.round(durationSeconds)} s clip</span>
            </div>
          </div>
          <div className="flex items-start gap-2.5 rounded-2xl bg-ai-tint p-3">
            <GeminiSpark className="mt-px" />
            <AutoText label="Summary" value={analysis.summary} onChange={(summary) => onChange({ ...analysis, summary })} className="min-w-0 flex-1 text-[13px] leading-[1.45]" />
          </div>
          {demo && <p className="text-[11px] leading-4 text-[#7A5900]">Demo mode: these are sample findings, not an analysis of your clip.</p>}
        </section>

        {recheck && recheck.items.length > 0 && <RecheckCard recheck={recheck} previewUrl={previewUrl} />}

        <div className="flex items-baseline justify-between">
          <h2 className="text-[16px] font-semibold">{analysis.hazards.length} hazard{analysis.hazards.length === 1 ? '' : 's'} found</h2>
          <span className="text-[13px] text-muted">Tap to review</span>
        </div>

        <div className="flex flex-col gap-2">
          {analysis.hazards.map((h, i) => {
            const sev = severity(h.severity);
            const isOpen = open === i;
            return (
              <article key={i} className="flex flex-col gap-2 rounded-[20px] bg-white p-2.5">
                <button type="button" onClick={() => { setOpen(isOpen ? -1 : i); setEditing(null); }} aria-expanded={isOpen} className="flex items-center gap-3 text-left">
                  <span className="relative flex h-12 w-14 shrink-0 items-end overflow-hidden rounded-xl bg-[#3B3E42]">
                    {thumbs[h.timestamp_sec] && <img src={thumbs[h.timestamp_sec]} alt="" className="absolute inset-0 h-full w-full object-cover" />}
                    <span className="relative m-[3px] rounded bg-black/60 px-1 font-code text-[10px] text-white">{formatClip(h.timestamp_sec)}</span>
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="truncate text-[15px] font-semibold">{h.type}</span>
                    <span className="text-[12px] text-muted">{affectsText(h.affects)}</span>
                  </span>
                  <span className="shrink-0 rounded-xl px-2.5 py-1 text-[12px] font-semibold" style={{ background: sev.bg, color: sev.text }}>{sev.short} {h.severity}</span>
                </button>

                {isOpen && editing !== i && (
                  <div className="animate-sheet flex flex-col gap-2">
                    <p className="px-1 text-[13px] leading-[1.45] text-muted">{h.description}</p>
                    {!demo && previewUrl && <SeeItFixed fix={fixes[fixKey(h)]} onStart={() => void seeItFixed(h)} />}
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setEditing(i)} className="h-9 rounded-full border border-outline px-3.5 text-[13px] font-semibold text-primary">Edit</button>
                      <button type="button" onClick={() => remove(i)} className="h-9 rounded-full border border-outline px-3.5 text-[13px] font-semibold text-[#B3261E]">Not a hazard</button>
                    </div>
                  </div>
                )}

                {editing === i && (
                  <div className="animate-sheet flex flex-col gap-3 px-1 pb-1">
                    <input aria-label="Hazard name" value={h.type} maxLength={100} onChange={(e) => patch(i, { type: e.target.value })} className="h-11 rounded-xl border border-outline px-3 text-[15px] font-semibold outline-none focus:border-primary" />
                    <textarea aria-label="Description" value={h.description} maxLength={1000} rows={2} onChange={(e) => patch(i, { description: e.target.value })} className="resize-none rounded-xl border border-outline p-3 text-[13px] leading-[1.45] outline-none focus:border-primary" />
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold text-muted">Severity</span>
                      <div className="flex gap-1 rounded-full bg-hairline p-1">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <button key={n} type="button" aria-pressed={h.severity === n} onClick={() => patch(i, { severity: n })} className={`h-8 w-9 rounded-full text-[13px] font-semibold ${h.severity === n ? 'bg-white text-primary shadow-[0_1px_3px_rgba(31,31,31,.15)]' : 'text-muted'}`}>{n}</button>
                        ))}
                      </div>
                    </div>
                    <label className="flex items-center justify-between gap-2 text-[12px] font-semibold text-muted">
                      Clip time <span className="font-code text-ink">{formatClip(h.timestamp_sec)}</span>
                      <input type="range" min={0} max={Math.floor(durationSeconds)} value={h.timestamp_sec} onChange={(e) => patch(i, { timestamp_sec: Number(e.target.value) })} className="flex-1 accent-primary" />
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {AFFECTED_GROUPS.map((g) => {
                        const on = h.affects.includes(g);
                        return (
                          <button key={g} type="button" aria-pressed={on} onClick={() => patch(i, { affects: on ? h.affects.filter((x) => x !== g) : [...h.affects, g] })} className={`flex h-9 items-center gap-1 rounded-full border px-3 text-[13px] font-medium ${on ? 'border-selected bg-selected text-[#001D35]' : 'border-outline text-muted'}`}>
                            {on && <CheckIcon size={14} />}{GROUP_SHORT[g]}
                          </button>
                        );
                      })}
                    </div>
                    <button type="button" onClick={() => setEditing(null)} className="h-9 self-start rounded-full bg-primary px-4 text-[13px] font-semibold text-white">Done</button>
                  </div>
                )}
              </article>
            );
          })}
          {analysis.hazards.length === 0 && <p className="rounded-[20px] bg-white p-4 text-[14px] text-muted">No hazards found on this walk. You can still post the score to the map.</p>}
        </div>
        {error && <p role="alert" className="rounded-2xl bg-[#FCE8E6] p-3 text-[13px] text-[#B3261E]">{error}</p>}
      </div>

      <div className="fixed inset-x-0 bottom-0 flex gap-2.5 border-t border-hairline bg-white px-5 pt-3.5 bottom-bar">
        <button type="button" onClick={onPostToMap} disabled={saving} className="h-[52px] rounded-full border border-outline px-5 text-[15px] font-semibold text-primary disabled:opacity-60">{saving ? 'Posting…' : 'Post to map'}</button>
        <button type="button" onClick={onGenerateComplaint} className="gemini-action flex h-[52px] flex-1 items-center justify-center gap-2 rounded-full text-[15px] font-semibold">
          <GeminiSpark size={16} white /> Generate complaint
        </button>
      </div>
    </div>
  );
}
