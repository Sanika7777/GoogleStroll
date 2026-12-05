import { useEffect, useRef, useState } from 'react';
import { analyseWithGemini, useConfig, type Recheck } from '../data/api';
import {
  ALLOWED_VIDEO_TYPES,
  MAX_VIDEO_DURATION_SECONDS,
  MAX_VIDEO_SIZE_BYTES,
  type AnalysisResult,
  validateAnalysisResult,
} from '../data/analysis';
import { createMockAnalysis } from '../data/demo';
import type { AuditReportItem, MetroStationExit } from '../data/stations';
import { ANALYSIS_STAGES, AnalysingScreen, ResultScreen, grabHazardPhotos } from './AuditScreens';
import { CheckIcon, CloseIcon, FlashIcon, FlipIcon, GeminiSpark, UploadIcon } from './icons';

interface RecordTabProps {
  stations: MetroStationExit[];
  selectedStationId: string;
  preferences: string[];
  onSelectStation: (stationId: string) => void;
  onSaveReport: (report: AuditReportItem) => Promise<AuditReportItem>;
  onPostToMap: () => void;
  onGenerateComplaint: (report: AuditReportItem) => void;
  onClose: () => void;
}

interface SelectedVideo {
  file: File;
  mimeType: string;
  durationSeconds: number;
}

type Screen = 'camera' | 'analysis' | 'result';

const MIME_BY_EXTENSION: Record<string, string> = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm' };
// 2.5 Mbps keeps a 30 s clip near 9 MB: quick to upload on mobile data.
const RECORDING_BITRATE = 2_500_000;
const MAX_MB = Math.round(MAX_VIDEO_SIZE_BYTES / 1048576);

function getMimeType(file: File): string | undefined {
  const base = file.type.split(';')[0];
  if (ALLOWED_VIDEO_TYPES.includes(base as (typeof ALLOWED_VIDEO_TYPES)[number])) return base;
  const extension = file.name.split('.').pop()?.toLowerCase();
  return extension ? MIME_BY_EXTENSION[extension] : undefined;
}

function getVideoDuration(file: File): Promise<number> {
  const url = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      URL.revokeObjectURL(url);
      resolve(video.duration);
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('This file could not be opened as a video.'));
    };
    video.src = url;
  });
}

const mmss = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s) % 60).padStart(2, '0')}`;

export function RecordTab({ stations, selectedStationId, preferences, onSelectStation, onSaveReport, onPostToMap, onGenerateComplaint, onClose }: RecordTabProps) {
  const config = useConfig();
  const [screen, setScreen] = useState<Screen>('camera');
  const [video, setVideo] = useState<SelectedVideo | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [recheck, setRecheck] = useState<Recheck | null>(null);
  const [stage, setStage] = useState(0);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [flashOn, setFlashOn] = useState(false);
  const [showExitPicker, setShowExitPicker] = useState(false);
  const [location, setLocation] = useState<{ lat: number; lng: number; accuracy: number } | null>(null);
  const [voiceState, setVoiceState] = useState<'idle' | 'recording' | 'saved'>('idle');
  const [voiceUrl, setVoiceUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [runId, setRunId] = useState(0);
  const recordedAt = useRef(new Date());
  const savedRef = useRef<AuditReportItem | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const viewfinderRef = useRef<HTMLVideoElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const station = stations.find((s) => s.id === selectedStationId) ?? stations[0];
  const title = `${station.stationName} · ${station.exitLabel.split(' · ')[0]}`;
  const demo = config !== null && !config.ai;

  /* camera lifecycle */
  async function startCamera(mode = facingMode) {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera is unavailable in this browser. Upload a clip instead.');
      return;
    }
    try {
      const next = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = next;
      setStream(next);
      setFlashOn(false);
    } catch (cameraError) {
      const denied = cameraError instanceof DOMException && cameraError.name === 'NotAllowedError';
      setError(denied ? 'Camera permission is off. Allow it in browser settings, or upload a clip.' : 'Could not start the camera. Upload a clip instead.');
    }
  }

  function releaseCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setStream(null);
  }

  useEffect(() => {
    void startCamera();
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (p) => {
          const here = { lat: p.coords.latitude, lng: p.coords.longitude };
          setLocation({ ...here, accuracy: p.coords.accuracy });
          // Snap to the nearest station exit if you're within ~400 m of one.
          const dist = (s: MetroStationExit) => Math.hypot(s.lat - here.lat, (s.lng - here.lng) * Math.cos((here.lat * Math.PI) / 180)) * 111_320;
          const nearest = [...stations].sort((a, b) => dist(a) - dist(b))[0];
          if (nearest && dist(nearest) < 400 && nearest.id !== selectedStationId) onSelectStation(nearest.id);
        },
        () => undefined,
        { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
      );
    }
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      recorderRef.current?.state === 'recording' && recorderRef.current.stop();
      voiceRecorderRef.current?.state === 'recording' && voiceRecorderRef.current.stop();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    if (viewfinderRef.current && stream) {
      viewfinderRef.current.srcObject = stream;
      void viewfinderRef.current.play().catch(() => undefined);
    }
  }, [stream, video, screen]);

  useEffect(() => {
    if (!video) return setPreviewUrl(null);
    const url = URL.createObjectURL(video.file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [video]);

  useEffect(() => () => {
    if (voiceUrl) URL.revokeObjectURL(voiceUrl);
  }, [voiceUrl]);

  useEffect(() => {
    if (!error) return;
    const id = window.setTimeout(() => setError(null), 4500);
    return () => window.clearTimeout(id);
  }, [error]);

  /* analysis: real Gemini when the server is configured, sample findings otherwise */
  useEffect(() => {
    if (screen !== 'analysis' || !video || !config) return;
    const controller = new AbortController();
    setStage(0);
    setAnalysisError(null);
    let current = 0;
    let result: AnalysisResult | null = null;
    // Stages advance on a timer for feedback; the last one waits for Gemini.
    const ticker = window.setInterval(() => {
      if (current < ANALYSIS_STAGES.length - 1 || result) {
        current += 1;
        setStage(current);
      }
      if (current >= ANALYSIS_STAGES.length) window.clearInterval(ticker);
    }, config.ai ? 1600 : 900);

    const run = config.ai
      ? analyseWithGemini(video.file, video.mimeType, video.durationSeconds, station.id, controller.signal)
      : new Promise<{ analysis: AnalysisResult; recheck: null }>((resolve) => window.setTimeout(() => resolve({ analysis: createMockAnalysis(video.durationSeconds), recheck: null }), 2700));

    run
      .then((value) => {
        result = value.analysis;
        setAnalysis(value.analysis);
        setRecheck(value.recheck);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        window.clearInterval(ticker);
        setAnalysisError(reason instanceof Error ? reason.message : 'Analysis failed. Please try again.');
      });
    return () => {
      controller.abort();
      window.clearInterval(ticker);
    };
  }, [screen, video, config, runId]);

  /* input */
  async function selectVideo(file: File | undefined, knownDuration?: number) {
    if (!file) return;
    setError(null);
    const mimeType = getMimeType(file);
    if (!mimeType) return setError('Choose an MP4, MOV or WebM video.');
    if (file.size === 0 || file.size > MAX_VIDEO_SIZE_BYTES) return setError(`Clips must be under ${MAX_MB} MB.`);
    try {
      // Chrome's MediaRecorder WebM has no duration header (reports Infinity): trust our own timer.
      let duration = knownDuration ?? (await getVideoDuration(file));
      if (!Number.isFinite(duration) && knownDuration === undefined) duration = MAX_VIDEO_DURATION_SECONDS;
      if (duration <= 0 || duration > MAX_VIDEO_DURATION_SECONDS + 0.5) return setError('Clips must be 30 seconds or shorter. Trim it and try again.');
      recordedAt.current = knownDuration ? new Date() : new Date(file.lastModified || Date.now());
      setVideo({ file, mimeType, durationSeconds: Math.min(duration, MAX_VIDEO_DURATION_SECONDS) });
      releaseCamera();
    } catch (selectionError) {
      setError(selectionError instanceof Error ? selectionError.message : 'This file could not be opened as a video.');
    }
  }

  function startRecording() {
    const cameraStream = streamRef.current;
    if (!cameraStream || typeof MediaRecorder === 'undefined') {
      setError('Camera recording is unavailable here. Upload a clip instead.');
      return;
    }
    const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((type) => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(cameraStream, { ...(mimeType ? { mimeType } : {}), videoBitsPerSecond: RECORDING_BITRATE });
    recorderRef.current = recorder;
    chunksRef.current = [];
    startedAtRef.current = Date.now();
    recorder.ondataavailable = (event) => event.data.size && chunksRef.current.push(event.data);
    recorder.onstop = () => {
      const type = (recorder.mimeType || mimeType || 'video/webm').split(';')[0];
      const seconds = Math.min((Date.now() - startedAtRef.current) / 1000, MAX_VIDEO_DURATION_SECONDS);
      const file = new File(chunksRef.current, `stroll-${Date.now()}.${type === 'video/mp4' ? 'mp4' : 'webm'}`, { type });
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      timerRef.current = null;
      setIsRecording(false);
      if (seconds < 2) {
        setError('Hold for at least 2 seconds to capture the footpath.');
        return;
      }
      void selectVideo(file, seconds);
    };
    recorder.start(500);
    setIsRecording(true);
    setElapsed(0);
    timerRef.current = window.setInterval(() => {
      const s = (Date.now() - startedAtRef.current) / 1000;
      setElapsed(Math.min(s, MAX_VIDEO_DURATION_SECONDS));
      if (s >= MAX_VIDEO_DURATION_SECONDS && recorder.state === 'recording') recorder.stop();
    }, 100);
  }

  function onShutter() {
    if (recorderRef.current?.state === 'recording') return recorderRef.current.stop();
    if (video) return;
    if (!streamRef.current) return void startCamera();
    startRecording();
  }

  async function flipCamera() {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    await startCamera(next);
  }

  async function toggleFlash() {
    const track = streamRef.current?.getVideoTracks()[0];
    const caps = track?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined;
    if (!track || !caps?.torch) return setError('Flash isn’t available on this camera.');
    try {
      await track.applyConstraints({ advanced: [{ torch: !flashOn } as MediaTrackConstraintSet] });
      setFlashOn(!flashOn);
    } catch {
      setError('Could not change the flash.');
    }
  }

  async function toggleVoiceNote() {
    if (voiceState === 'recording') return voiceRecorderRef.current?.stop();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return setError('Voice notes are unavailable in this browser.');
    try {
      const audio = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(audio);
      const chunks: Blob[] = [];
      voiceRecorderRef.current = recorder;
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.onstop = () => {
        audio.getTracks().forEach((t) => t.stop());
        setVoiceUrl(URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' })));
        setVoiceState('saved');
      };
      recorder.start();
      setVoiceState('recording');
      window.setTimeout(() => recorder.state === 'recording' && recorder.stop(), 15_000);
    } catch {
      setError('Microphone permission is off.');
    }
  }

  function retake() {
    savedRef.current = null;
    setVideo(null);
    setAnalysis(null);
    setScreen('camera');
    void startCamera();
  }

  /* output */
  function createReport(): AuditReportItem | null {
    if (!analysis || !video) return null;
    const reviewed = validateAnalysisResult(analysis, Math.ceil(video.durationSeconds));
    const at = recordedAt.current;
    return {
      id: `audit-${Date.now()}`,
      stationId: station.id,
      stationName: station.stationName,
      exitLabel: station.exitLabel,
      line: station.line,
      focusAreas: preferences,
      notes: voiceState === 'saved' ? 'Voice note recorded on device.' : '',
      createdAt: at.toISOString(),
      recordedAt: at.toISOString(),
      clipDurationSeconds: video.durationSeconds,
      status: 'Submitted',
      recipient: 'PMC',
      walkabilityScore: reviewed.walkability_score,
      summary: reviewed.summary,
      hazards: reviewed.hazards,
      videoFileName: video.file.name,
      lat: location?.lat ?? station.lat,
      lng: location?.lng ?? station.lng,
    };
  }

  // Save once, whether the user posts to the map or drafts the complaint first.
  async function ensureSaved(): Promise<AuditReportItem | null> {
    if (savedRef.current) return savedRef.current;
    const report = createReport();
    if (!report) return null;
    const photos = previewUrl ? await grabHazardPhotos(previewUrl, report.hazards ?? []) : [];
    savedRef.current = await onSaveReport({ ...report, photos });
    return savedRef.current;
  }

  async function saveThen(next: (report: AuditReportItem) => void) {
    try {
      setIsSaving(true);
      const saved = await ensureSaved();
      if (saved) next(saved);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Check the findings and try again.');
    } finally {
      setIsSaving(false);
    }
  }

  const postToMap = () => saveThen(() => onPostToMap());
  const generateComplaint = () => saveThen(onGenerateComplaint);

  if (screen === 'analysis' && video) {
    return (
      <AnalysingScreen
        title={title}
        previewUrl={previewUrl}
        durationSeconds={video.durationSeconds}
        stage={stage}
        hazardTimes={stage >= 2 && analysis ? analysis.hazards.map((h) => h.timestamp_sec) : []}
        demo={demo}
        error={analysisError}
        onBack={retake}
        onRetry={() => setRunId((n) => n + 1)}
        onSeeResults={() => setScreen('result')}
      />
    );
  }

  if (screen === 'result' && analysis && video) {
    return (
      <ResultScreen
        analysis={analysis}
        recheck={recheck}
        title={title}
        previewUrl={previewUrl}
        durationSeconds={video.durationSeconds}
        recordedAt={recordedAt.current}
        demo={demo}
        saving={isSaving}
        error={error}
        onChange={setAnalysis}
        onBack={retake}
        onPostToMap={() => void postToMap()}
        onGenerateComplaint={() => void generateComplaint()}
      />
    );
  }

  /* camera */
  const progress = video ? 100 : (elapsed / MAX_VIDEO_DURATION_SECONDS) * 100;
  const q = (n: number) => Math.min(progress, n);
  const phase = video ? 'done' : isRecording ? 'rec' : 'idle';
  const hint = phase === 'idle' ? 'Point at the footpath, then tap to record' : phase === 'rec' ? 'Walk slowly. Keep the footpath in frame' : `Nice clip. ${Math.round(video!.durationSeconds)} s captured`;

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-[#0E1013] text-white">
      {video && previewUrl ? (
        <video src={previewUrl} muted autoPlay loop playsInline className="absolute inset-0 h-full w-full object-cover" />
      ) : stream ? (
        <video ref={viewfinderRef} muted playsInline autoPlay className={`absolute inset-0 h-full w-full object-cover ${facingMode === 'user' ? '-scale-x-100' : ''}`} />
      ) : (
        <svg aria-hidden="true" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
          <defs>
            <linearGradient id="cam-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1E2024" /><stop offset="1" stopColor="#2A2C30" /></linearGradient>
          </defs>
          <rect width="390" height="844" fill="url(#cam-bg)" />
          <path d="M0 844 L150 330 L240 330 L390 844Z" fill="#3B3E42" />
          <path d="M175 510 L245 505 L262 568 L190 580Z" fill="#26282B" />
        </svg>
      )}

      <div className="absolute inset-x-4 top-[calc(var(--sat)+0px)] flex items-center justify-between gap-2">
        <button type="button" onClick={onClose} aria-label="Close camera" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-black/45"><CloseIcon /></button>
        <button type="button" onClick={() => setShowExitPicker(true)} disabled={isRecording} className="flex h-9 min-w-0 items-center gap-2 rounded-full bg-black/50 px-3.5 text-[13px] font-medium">
          <span className={`h-2 w-2 shrink-0 rounded-full ${location ? 'bg-[#34A853]' : 'bg-[#FBBC04]'}`} />
          <span className="truncate">{title} · {location ? `GPS ±${Math.max(1, Math.round(location.accuracy))} m` : 'GPS…'}</span>
        </button>
        <button type="button" onClick={() => void toggleFlash()} aria-label={flashOn ? 'Flash off' : 'Flash on'} aria-pressed={flashOn} className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${flashOn ? 'bg-[#FBBC04] text-ink' : 'bg-black/45'}`}><FlashIcon /></button>
      </div>

      <div className="absolute inset-x-6 top-[calc(var(--sat)+58px)] flex flex-col items-center gap-2">
        <span className="flex items-center gap-2 rounded-[20px] bg-white/95 px-4 py-2.5 text-[13px] font-medium text-ink shadow-[0_0_0_2px_#969DFF]">
          <GeminiSpark size={16} /> {hint}
        </span>
        {error && <span role="alert" className="animate-sheet rounded-2xl bg-[#FCE8E6] px-4 py-2.5 text-center text-[13px] text-[#B3261E]">{error}</span>}
      </div>

      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-[18px] px-6 pb-[max(var(--sab),20px)]">
        <span className={`rounded-[14px] px-3.5 py-1.5 font-code text-[15px] ${isRecording ? 'bg-[#B3261E]' : 'bg-black/50'}`}>
          {isRecording && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-current align-middle" />}{mmss(video ? video.durationSeconds : elapsed)} / 00:30
        </span>

        <div className="flex w-full items-center justify-between">
          <button type="button" onClick={() => fileInputRef.current?.click()} disabled={isRecording} aria-label="Upload a video from gallery" className="flex h-[52px] w-[52px] items-center justify-center rounded-[14px] border-2 border-white/80 bg-[#5E6064] disabled:opacity-40"><UploadIcon /></button>
          <button
            type="button"
            onClick={onShutter}
            aria-label={isRecording ? 'Stop recording' : 'Start recording'}
            className="flex h-[92px] w-[92px] items-center justify-center rounded-full"
            style={{ background: `conic-gradient(#4285F4 0 ${q(25)}%, #EA4335 0 ${q(50)}%, #FBBC04 0 ${q(75)}%, #34A853 0 ${q(100)}%, rgba(255,255,255,.35) 0)` }}
          >
            <span className="flex h-[78px] w-[78px] items-center justify-center rounded-full bg-[#0E1013]">
              <span className={`transition-all duration-200 ${phase === 'rec' ? 'h-[30px] w-[30px] rounded-lg bg-[#EA4335]' : `h-[66px] w-[66px] rounded-full ${phase === 'done' ? 'bg-[#34A853]' : 'bg-white'}`}`} />
            </span>
          </button>
          <button type="button" onClick={() => void flipCamera()} disabled={isRecording || Boolean(video)} aria-label="Flip camera" className="flex h-[52px] w-[52px] items-center justify-center rounded-full bg-white/[.18] disabled:opacity-40"><FlipIcon /></button>
        </div>

        {video ? (
          <div className="flex w-full gap-2.5">
            <button type="button" onClick={retake} className="h-[52px] rounded-full border border-white/50 px-5 text-[15px] font-semibold">Retake</button>
            <button type="button" onClick={() => { setAnalysis(null); setScreen('analysis'); }} disabled={!config} className="gemini-action flex h-[52px] flex-1 items-center justify-center gap-2 rounded-full text-[15px] font-semibold disabled:opacity-60">
              <GeminiSpark size={16} white /> Analyse with Gemini
            </button>
          </div>
        ) : (
          <div className="flex gap-1 rounded-[22px] bg-black/50 p-1">
            <span className="flex h-9 items-center rounded-full bg-white px-[18px] text-[14px] font-semibold text-ink">Record</span>
            <button type="button" onClick={() => fileInputRef.current?.click()} disabled={isRecording} className="h-9 rounded-full px-[18px] text-[14px] font-medium">Upload</button>
            <button type="button" onClick={() => void toggleVoiceNote()} aria-pressed={voiceState === 'recording'} className={`h-9 rounded-full px-[18px] text-[14px] font-medium ${voiceState === 'recording' ? 'text-[#F28B82]' : ''}`}>
              {voiceState === 'recording' ? <><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-current align-middle" />Stop note</> : voiceState === 'saved' ? <span className="flex items-center gap-1"><CheckIcon size={14} />Voice note</span> : '+ Voice note'}
            </button>
          </div>
        )}
        {voiceUrl && !video && <audio controls src={voiceUrl} aria-label="Voice note" className="h-8 w-full max-w-[280px]" />}
      </div>

      <input ref={fileInputRef} type="file" accept="video/mp4,video/quicktime,video/webm,video/*" className="sr-only" onChange={(e) => { void selectVideo(e.target.files?.[0]); e.target.value = ''; }} />

      {showExitPicker && (
        <div role="dialog" aria-modal="true" aria-label="Choose metro exit" className="fixed inset-0 z-[60] flex items-end bg-black/50" onClick={() => setShowExitPicker(false)}>
          <div className="animate-sheet w-full rounded-t-[28px] bg-white px-5 pb-[max(var(--sab),16px)] pt-2.5 text-ink" onClick={(e) => e.stopPropagation()}>
            <span className="mx-auto mb-3 block h-1 w-9 rounded-full bg-outline" />
            <h2 className="mb-2 text-[19px] font-semibold">Which exit are you at?</h2>
            <div className="max-h-[55dvh] overflow-y-auto">
              {stations.map((s) => (
                <button key={s.id} type="button" onClick={() => { onSelectStation(s.id); setShowExitPicker(false); }} className={`flex min-h-[52px] w-full flex-col justify-center rounded-2xl px-3 text-left ${s.id === station.id ? 'bg-tonal' : 'active:bg-surface'}`}>
                  <span className="text-[15px] font-semibold">{s.stationName} · {s.exitLabel}</span>
                  <span className="text-[12px] text-muted">{s.line} · {s.neighborhood}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
