import {
  AlertTriangle,
  Camera,
  Check,
  ChevronDown,
  FlipHorizontal,
  MapPin,
  Mic,
  RotateCcw,
  Sparkles,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  AFFECTED_GROUPS,
  AFFECTED_GROUP_LABELS,
  ALLOWED_VIDEO_TYPES,
  MAX_VIDEO_DURATION_SECONDS,
  MAX_VIDEO_SIZE_BYTES,
  type AffectedGroup,
  type AnalysisResult,
  type HazardFinding,
  validateAnalysisResult,
} from '../data/analysis';
import { createMockAnalysis } from '../data/demo';
import { scoreTone } from '../data/mobile';
import type { AuditReportItem, MetroStationExit } from '../data/stations';
import { ScoreRing } from './ScoreRing';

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
  durationSeconds: number;
}

interface CapturedLocation {
  lat: number;
  lng: number;
  accuracy: number;
}

type Screen = 'camera' | 'analysis' | 'result';

const MIME_BY_EXTENSION: Record<string, string> = {
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  webm: 'video/webm',
};

const ANALYSIS_STAGES = [
  'Checking this is a footpath video',
  'Spotting hazards frame by frame',
  'Rating severity and who is affected',
  'Scoring walkability 0–100',
];

function getMimeType(file: File): string | undefined {
  if (ALLOWED_VIDEO_TYPES.includes(file.type as (typeof ALLOWED_VIDEO_TYPES)[number])) return file.type;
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

function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

export function RecordTab({
  stations,
  selectedStationId,
  preferences,
  onSelectStation,
  onSaveReport,
  onPostToMap,
  onGenerateComplaint,
  onClose,
}: RecordTabProps) {
  const [screen, setScreen] = useState<Screen>('camera');
  const [video, setVideo] = useState<SelectedVideo | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [analysisStage, setAnalysisStage] = useState(0);
  const [consent, setConsent] = useState(false);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isRequestingCamera, setIsRequestingCamera] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isPreparing, setIsPreparing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [flashEnabled, setFlashEnabled] = useState(false);
  const [showExitPicker, setShowExitPicker] = useState(false);
  const [location, setLocation] = useState<CapturedLocation | null>(null);
  const [locationMessage, setLocationMessage] = useState('');
  const [voiceNoteRecorded, setVoiceNoteRecorded] = useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraRequestIdRef = useRef(0);
  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const recordingChunksRef = useRef<Blob[]>([]);
  const recordingStartedAtRef = useRef(0);
  const recordingTimerRef = useRef<number | null>(null);
  const voiceTimerRef = useRef<number | null>(null);
  const selectedStation = stations.find((station) => station.id === selectedStationId) ?? stations[0];
  const scoreToneValue = analysis ? scoreTone(analysis.walkability_score) : null;

  useEffect(() => {
    if (stream && cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = stream;
      void cameraVideoRef.current.play().catch(() => undefined);
    }
  }, [stream, screen, video]);

  useEffect(() => {
    if (!video) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(video.file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [video]);

  useEffect(() => () => {
    if (voicePreviewUrl) URL.revokeObjectURL(voicePreviewUrl);
  }, [voicePreviewUrl]);

  useEffect(() => {
    if (screen !== 'analysis') return;
    setAnalysisStage(0);
    let stage = 0;
    const timer = window.setInterval(() => {
      stage += 1;
      setAnalysisStage(stage);
      if (stage >= ANALYSIS_STAGES.length) {
        window.clearInterval(timer);
        const generated = createMockAnalysis(video?.durationSeconds ?? MAX_VIDEO_DURATION_SECONDS);
        setAnalysis(generated);
        window.setTimeout(() => setScreen('result'), 350);
      }
    }, 750);
    return () => window.clearInterval(timer);
  }, [screen, video]);

  useEffect(() => () => {
    cameraRequestIdRef.current += 1;
    if (recordingTimerRef.current !== null) window.clearInterval(recordingTimerRef.current);
    if (voiceTimerRef.current !== null) window.clearTimeout(voiceTimerRef.current);
    recorderRef.current?.stream.getTracks().forEach((track) => track.stop());
    streamRef.current?.getTracks().forEach((track) => track.stop());
    voiceStreamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  function releaseCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setStream(null);
  }

  async function selectVideo(file?: File) {
    if (!file) return;
    cameraRequestIdRef.current += 1;
    setIsRequestingCamera(false);
    setError(null);
    setIsPreparing(true);
    setVideo(null);
    const mimeType = getMimeType(file);
    if (!mimeType) {
      setError('Choose an MP4, MOV, or WebM video.');
      setIsPreparing(false);
      return;
    }
    if (file.size === 0 || file.size > MAX_VIDEO_SIZE_BYTES) {
      setError('Video must be larger than 0 bytes and no more than 50 MB.');
      setIsPreparing(false);
      return;
    }
    try {
      const durationSeconds = await getVideoDuration(file);
      if (!Number.isFinite(durationSeconds) || durationSeconds <= 0 || durationSeconds > MAX_VIDEO_DURATION_SECONDS) {
        setError('Video duration must be greater than 0 and no more than 30 seconds.');
        return;
      }
      setVideo({ file, durationSeconds });
      releaseCamera();
    } catch (selectionError) {
      setError(selectionError instanceof Error ? selectionError.message : 'This file could not be opened as a video.');
    } finally {
      setIsPreparing(false);
    }
  }

  function captureLocation() {
    if (!navigator.geolocation) {
      setLocationMessage('GPS unavailable. Choose a station exit manually.');
      return;
    }
    setLocationMessage('Getting GPS accuracy…');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });
        setLocationMessage('');
      },
      (positionError) => {
        setLocationMessage(positionError.code === positionError.PERMISSION_DENIED ? 'Location permission denied. Choose an exit manually.' : 'GPS unavailable. Choose an exit manually.');
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
    );
  }

  function beginRecording(cameraStream: MediaStream) {
    const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((type) => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(cameraStream, mimeType ? { mimeType } : undefined);
    recorderRef.current = recorder;
    recordingChunksRef.current = [];
    recordingStartedAtRef.current = Date.now();
    recorder.ondataavailable = (event) => {
      if (event.data.size) recordingChunksRef.current.push(event.data);
    };
    recorder.onstop = () => {
      const blobType = (recorder.mimeType || mimeType || 'video/webm').split(';')[0];
      const blob = new Blob(recordingChunksRef.current, { type: blobType });
      const ext = blobType === 'video/mp4' ? 'mp4' : 'webm';
      const captured = new File([blob], `paulwaat-recording-${Date.now()}.${ext}`, { type: blobType });
      setIsRecording(false);
      if (recordingTimerRef.current !== null) window.clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
      void selectVideo(captured);
    };
    recorder.start(500);
    setIsRecording(true);
    setRecordingSeconds(0);
    recordingTimerRef.current = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - recordingStartedAtRef.current) / 1000);
      setRecordingSeconds(Math.min(elapsed, MAX_VIDEO_DURATION_SECONDS));
      if (elapsed >= MAX_VIDEO_DURATION_SECONDS && recorder.state === 'recording') recorder.stop();
    }, 250);
  }

  async function toggleRecording() {
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.stop();
      return;
    }
    if (isRequestingCamera) {
      cameraRequestIdRef.current += 1;
      setIsRequestingCamera(false);
      setError('Camera request cancelled. You can upload a video instead.');
      return;
    }
    setError(null);
    if (!consent) {
      setError('Please confirm your consent before recording.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Camera recording is unavailable. Use the upload option or your device camera picker.');
      return;
    }
    const requestId = cameraRequestIdRef.current + 1;
    cameraRequestIdRef.current = requestId;
    setIsRequestingCamera(true);
    try {
      const cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facingMode } }, audio: false });
      if (cameraRequestIdRef.current !== requestId) {
        cameraStream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = cameraStream;
      setStream(cameraStream);
      beginRecording(cameraStream);
    } catch (cameraError) {
      if (cameraRequestIdRef.current !== requestId) return;
      const denied = cameraError instanceof DOMException && (cameraError.name === 'NotAllowedError' || cameraError.name === 'PermissionDeniedError');
      setError(denied ? 'Camera permission was denied. Allow camera access or choose a video file.' : 'Could not start the camera. Check that a camera is connected and available.');
    } finally {
      if (cameraRequestIdRef.current === requestId) setIsRequestingCamera(false);
    }
  }

  async function flipCamera() {
    const nextMode = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(nextMode);
    if (!streamRef.current || !navigator.mediaDevices?.getUserMedia) return;
    try {
      const nextStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: nextMode } }, audio: false });
      releaseCamera();
      streamRef.current = nextStream;
      setStream(nextStream);
    } catch {
      setError('Could not switch cameras. The current camera remains selected.');
    }
  }

  async function toggleFlash() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) {
      setError('Start the camera before changing flash settings.');
      return;
    }
    const capabilities = track.getCapabilities() as MediaTrackCapabilities & { torch?: boolean };
    if (!capabilities.torch) {
      setError('Flash is not supported by this camera.');
      return;
    }
    const next = !flashEnabled;
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      setFlashEnabled(next);
    } catch {
      setError('Could not change the camera flash setting.');
    }
  }

  async function toggleVoiceNote() {
    if (isRecordingVoice) {
      voiceRecorderRef.current?.stop();
      return;
    }
    if (!consent) {
      setError('Please confirm your consent before recording a voice note.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Voice recording is unavailable in this browser.');
      return;
    }
    try {
      const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStreamRef.current = audioStream;
      const recorder = new MediaRecorder(audioStream);
      voiceRecorderRef.current = recorder;
      voiceChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size) voiceChunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        audioStream.getTracks().forEach((track) => track.stop());
        voiceStreamRef.current = null;
        setIsRecordingVoice(false);
        const recording = new Blob(voiceChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        setVoicePreviewUrl(URL.createObjectURL(recording));
        setVoiceNoteRecorded(true);
        setNotes((current) => current || 'Voice note recorded locally for this demo session.');
        if (voiceTimerRef.current !== null) window.clearTimeout(voiceTimerRef.current);
      };
      recorder.start();
      setIsRecordingVoice(true);
      voiceTimerRef.current = window.setTimeout(() => recorder.stop(), 15000);
      setError(null);
    } catch (voiceError) {
      const denied = voiceError instanceof DOMException && (voiceError.name === 'NotAllowedError' || voiceError.name === 'PermissionDeniedError');
      setError(denied ? 'Microphone permission was denied.' : 'Could not start the microphone.');
    }
  }

  function replaceVideo() {
    setVideo(null);
    setAnalysis(null);
    setScreen('camera');
    setError(null);
    setVoiceNoteRecorded(false);
  }

  function updateHazard(index: number, patch: Partial<HazardFinding>) {
    setAnalysis((current) => current ? { ...current, hazards: current.hazards.map((hazard, i) => i === index ? { ...hazard, ...patch } : hazard) } : current);
  }

  function toggleAffectedGroup(index: number, group: AffectedGroup) {
    const hazard = analysis?.hazards[index];
    if (!hazard) return;
    const affects = hazard.affects.includes(group) ? hazard.affects.filter((item) => item !== group) : [...hazard.affects, group];
    updateHazard(index, { affects });
  }

  function createReport(): AuditReportItem | null {
    if (!analysis || !video || !selectedStation) return null;
    const reviewed = validateAnalysisResult(analysis, video.durationSeconds);
    const now = new Date();
    return {
      id: `audit-${Date.now()}`,
      stationId: selectedStation.id,
      stationName: selectedStation.stationName,
      exitLabel: selectedStation.exitLabel,
      line: selectedStation.line,
      focusAreas: preferences,
      notes: notes.trim(),
      createdAt: now.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }),
      recordedAt: now.toISOString(),
      clipDurationSeconds: video.durationSeconds,
      status: 'Sent',
      walkabilityScore: reviewed.walkability_score,
      summary: reviewed.summary,
      hazards: reviewed.hazards,
      videoFileName: video.file.name,
      lat: location?.lat,
      lng: location?.lng,
    };
  }

  async function postToMap() {
    let report: AuditReportItem | null;
    try {
      report = createReport();
    } catch (validationError) {
      setError(validationError instanceof Error ? validationError.message : 'Check the edited findings and try again.');
      return;
    }
    if (!report) return;
    setIsSaving(true);
    setError(null);
    try {
      await onSaveReport(report);
      onPostToMap();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'The reviewed report could not be saved.');
    } finally {
      setIsSaving(false);
    }
  }

  function generateComplaint() {
    try {
      const report = createReport();
      if (report) onGenerateComplaint(report);
    } catch (validationError) {
      setError(validationError instanceof Error ? validationError.message : 'Check the findings before creating a complaint.');
    }
  }

  if (screen === 'analysis') {
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-[#f0f4f9] px-5 pb-[max(env(safe-area-inset-bottom),16px)] pt-[max(env(safe-area-inset-top),18px)]">
        <div className="mx-auto flex min-h-full max-w-[500px] flex-col">
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => setScreen('camera')} className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#444746]" aria-label="Cancel analysis"><X size={20} aria-hidden="true" /></button>
            <span className="rounded-full bg-[#f3f0ff] px-3 py-1.5 text-xs font-semibold text-[#5b4b8a]">SIMULATED ANALYSIS</span>
          </div>
          <div className="flex flex-1 flex-col justify-center py-7">
            <span className="gemini-gradient flex h-14 w-14 items-center justify-center rounded-[20px] text-white shadow-sm"><Sparkles size={27} aria-hidden="true" /></span>
            <h1 className="mt-5 text-[28px] font-semibold tracking-tight text-[#1f1f1f]">Analysing walk…</h1>
            <p className="mt-1 text-sm text-[#5f6368]">{selectedStation?.stationName} · {selectedStation?.exitLabel}</p>
            {previewUrl && <video src={previewUrl} controls playsInline className="mt-5 aspect-video w-full rounded-[22px] bg-[#1f1f1f] object-cover" />}
            <div className="mt-5 rounded-[24px] border border-[#e2e7ef] bg-white p-4">
              <div className="flex items-center justify-between text-xs text-[#5f6368]"><span>Demo analysis progress</span><span className="font-code">{Math.min(analysisStage, 4)}/4</span></div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#e8eaed]"><div className="h-full rounded-full bg-[#4285f4] transition-[width] duration-300" style={{ width: `${analysisStage * 25}%` }} /></div>
              <ul className="mt-4 space-y-3">
                {ANALYSIS_STAGES.map((stage, index) => {
                  const done = index < analysisStage;
                  const active = index === analysisStage && analysisStage < ANALYSIS_STAGES.length;
                  return <li key={stage} className="flex items-center gap-3 text-sm">
                    <span className={`flex h-7 w-7 items-center justify-center rounded-full ${done ? 'bg-[#e6f4ea] text-[#137333]' : active ? 'bg-[#e8f0fe] text-[#174ea6]' : 'bg-[#f1f3f4] text-[#8a8d91]'}`}>{done ? <Check size={15} aria-hidden="true" /> : <span className="font-code text-[11px]">{index + 1}</span>}</span>
                    <span className={done ? 'text-[#444746]' : active ? 'font-medium text-[#1f1f1f]' : 'text-[#777b80]'}>{stage}</span>
                  </li>;
                })}
              </ul>
            </div>
            <p className="mt-4 rounded-2xl bg-[#fff4ce] p-3 text-xs leading-5 text-[#6b5200]">
              Demo-only: no Gemini service is connected. This app does not blur faces or number plates. Avoid identifiable footage.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (screen === 'result' && analysis && video) {
    return (
      <div className="fixed inset-0 z-50 overflow-y-auto bg-[#f0f4f9] px-4 pb-28 pt-[max(env(safe-area-inset-top),12px)]">
        <div className="mx-auto max-w-[560px]">
          <header className="flex items-center justify-between">
            <button type="button" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#444746]" aria-label="Close result"><X size={20} aria-hidden="true" /></button>
            <span className="rounded-full bg-[#f3f0ff] px-3 py-1.5 text-[10px] font-semibold text-[#5b4b8a]">SIMULATED · NOT GEMINI</span>
          </header>

          <section className="mt-3 rounded-[26px] border border-[#e2e7ef] bg-white p-4">
            <div className="flex items-center gap-4">
              <ScoreRing score={analysis.walkability_score} size={90} />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#5f6368]">Walkability score</p>
                <h1 className="mt-1 text-xl font-semibold text-[#1f1f1f]">{scoreToneValue?.label} walk</h1>
                <p className="mt-1 truncate text-xs text-[#5f6368]">{selectedStation?.stationName} · {selectedStation?.exitLabel}</p>
                <p className="mt-1 text-[10px] text-[#747775]">{new Date().toLocaleDateString()} · {Math.round(video.durationSeconds)} sec clip</p>
              </div>
            </div>
            <div className="gemini-tint mt-4 rounded-2xl p-3.5">
              <p className="flex items-center gap-2 text-xs font-semibold text-[#5b4b8a]"><Sparkles size={14} aria-hidden="true" /> Demo summary · edit before posting</p>
              <textarea aria-label="Summary" maxLength={2000} rows={3} value={analysis.summary} onChange={(event) => setAnalysis({ ...analysis, summary: event.target.value })} className="mt-2 w-full resize-y rounded-xl border border-[#ded8f5] bg-white/70 p-3 text-sm leading-5 text-[#3d3a48] outline-none focus:ring-2 focus:ring-[#b4a7e8]" />
            </div>
          </section>

          <section className="mt-4 space-y-3">
            <div className="flex items-end justify-between px-1">
              <div><h2 className="text-lg font-semibold text-[#1f1f1f]">Detected hazards</h2><p className="text-xs text-[#5f6368]">Review and edit every simulated finding.</p></div>
              <button type="button" onClick={replaceVideo} className="flex min-h-10 items-center gap-1 rounded-full px-2 text-xs font-semibold text-[#0b57d0]"><RotateCcw size={14} aria-hidden="true" /> Replace</button>
            </div>
            {analysis.hazards.length === 0 && <p className="rounded-2xl bg-white p-4 text-sm text-[#5f6368]">No hazards listed. Review the video before posting.</p>}
            {analysis.hazards.map((hazard, index) => (
              <article key={`${hazard.type}-${index}`} className="rounded-[24px] border border-[#e2e7ef] bg-white p-4">
                <div className="flex items-start gap-3">
                  <span className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${hazard.severity >= 4 ? 'bg-[#fce8e6] text-[#b3261e]' : hazard.severity === 3 ? 'bg-[#fff4ce] text-[#795900]' : 'bg-[#e8f0fe] text-[#174ea6]'}`}><AlertTriangle size={17} aria-hidden="true" /></span>
                  <div className="min-w-0 flex-1">
                    <label className="sr-only" htmlFor={`hazard-name-${index}`}>Hazard name</label>
                    <input id={`hazard-name-${index}`} value={hazard.type} onChange={(event) => updateHazard(index, { type: event.target.value })} className="min-h-10 w-full border-b border-[#e5e8ed] bg-transparent text-base font-semibold text-[#1f1f1f] outline-none focus:border-[#0b57d0]" />
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <label className="text-[10px] font-medium text-[#5f6368]">Severity
                        <select aria-label={`Severity for ${hazard.type}`} value={hazard.severity} onChange={(event) => updateHazard(index, { severity: Number(event.target.value) })} className="ml-1 min-h-9 rounded-full bg-[#f1f3f4] px-2 text-xs font-semibold text-[#444746]">
                          {[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}/5</option>)}
                        </select>
                      </label>
                      <label className="text-[10px] font-medium text-[#5f6368]">Video time
                        <input aria-label={`Timestamp for ${hazard.type}`} type="number" min={0} max={Math.floor(video.durationSeconds)} step="1" value={hazard.timestamp_sec} onChange={(event) => updateHazard(index, { timestamp_sec: Number(event.target.value) })} className="ml-1 w-[54px] rounded-full bg-[#f1f3f4] px-2 py-2 font-code text-xs text-[#1f1f1f]" />
                        <span className="ml-1 font-code text-[10px]">{formatTime(hazard.timestamp_sec)}</span>
                      </label>
                    </div>
                  </div>
                </div>
                <label className="mt-3 block text-[10px] font-semibold text-[#5f6368]">Description
                  <textarea rows={2} maxLength={1000} value={hazard.description} onChange={(event) => updateHazard(index, { description: event.target.value })} className="mt-1 w-full resize-y rounded-xl border border-[#e2e7ef] bg-[#fbfcfe] p-2.5 text-sm font-normal text-[#444746] outline-none focus:border-[#0b57d0]" />
                </label>
                <fieldset className="mt-3">
                  <legend className="mb-2 text-[10px] font-semibold text-[#5f6368]">Who may be affected?</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {AFFECTED_GROUPS.map((group) => {
                      const chosen = hazard.affects.includes(group);
                      return <button key={group} type="button" onClick={() => toggleAffectedGroup(index, group)} aria-pressed={chosen} className={`min-h-9 rounded-full border px-2.5 text-[10px] font-medium ${chosen ? 'border-[#a8c7fa] bg-[#e8f0fe] text-[#174ea6]' : 'border-[#dadce0] text-[#5f6368]'}`}>{AFFECTED_GROUP_LABELS[group].replace(' pedestrians', '').replace(' users', '')}</button>;
                    })}
                  </div>
                </fieldset>
                <button type="button" onClick={() => setAnalysis({ ...analysis, hazards: analysis.hazards.filter((_, hazardIndex) => hazardIndex !== index) })} className="mt-3 min-h-10 rounded-full px-3 text-xs font-semibold text-[#b3261e] active:bg-[#fce8e6]">Not a hazard · remove finding</button>
              </article>
            ))}
          </section>

          <section className="mt-4 rounded-[22px] bg-[#fff4ce] p-3.5 text-xs leading-5 text-[#6b5200]">
            Simulated demo results are not verified AI findings. Check the original clip before posting. No video is uploaded to an AI service.
          </section>
          {error && <p role="alert" className="mt-3 rounded-xl bg-[#fce8e6] p-3 text-sm text-[#b3261e]">{error}</p>}
        </div>
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-[#e2e7ef] bg-white/95 px-4 pb-[max(env(safe-area-inset-bottom),10px)] pt-3 backdrop-blur">
          <div className="mx-auto grid max-w-[560px] grid-cols-2 gap-2">
            <button type="button" onClick={generateComplaint} className="min-h-12 rounded-full border border-[#c4c7c5] px-2 text-xs font-semibold text-[#1f1f1f]">Generate complaint</button>
            <button type="button" onClick={() => void postToMap()} disabled={isSaving} className="min-h-12 rounded-full bg-[#0b57d0] px-2 text-xs font-semibold text-white disabled:opacity-60">{isSaving ? 'Posting…' : 'Post to map'}</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#11161d] pt-[max(env(safe-area-inset-top),0px)] text-white">
      <div className="relative min-h-[360px] flex-1 overflow-hidden">
        {video && previewUrl ? (
          <video src={previewUrl} controls playsInline className="absolute inset-0 h-full w-full object-contain" />
        ) : stream ? (
          <video ref={cameraVideoRef} muted playsInline className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_55%_45%,#34414e_0%,#1d2731_42%,#11161d_82%)]">
            <div className="absolute left-[12%] top-[35%] h-[45%] w-[76%] rotate-[-8deg] rounded-[45%] border-x-[3px] border-white/10" />
            <div className="absolute left-[23%] top-[38%] h-[40%] w-[54%] rotate-[-8deg] rounded-[45%] border-x border-dashed border-white/10" />
          </div>
        )}

        <header className="relative z-10 flex items-center justify-between p-4">
          <button type="button" onClick={onClose} className="flex h-11 w-11 items-center justify-center rounded-full bg-black/35 text-white" aria-label="Close recording"><X size={21} aria-hidden="true" /></button>
          <button type="button" onClick={() => setShowExitPicker(true)} className="flex min-h-11 max-w-[68%] items-center gap-2 rounded-full bg-black/45 px-3 text-left">
            <MapPin size={15} className="shrink-0 text-[#a8c7fa]" aria-hidden="true" />
            <span className="min-w-0 truncate text-xs font-medium">{selectedStation?.stationName} · {selectedStation?.exitLabel}</span>
            <span className="shrink-0 font-code text-[10px] text-white/70">{location ? `±${Math.round(location.accuracy)}m` : 'GPS —'}</span>
            <ChevronDown size={14} className="shrink-0" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => void toggleFlash()} className={`flex h-11 w-11 items-center justify-center rounded-full ${flashEnabled ? 'bg-[#fbbc04] text-[#1f1f1f]' : 'bg-black/35 text-white'}`} aria-label={flashEnabled ? 'Turn flash off' : 'Turn flash on'}>
            <Zap size={18} aria-hidden="true" />
          </button>
        </header>

        {locationMessage && <p role="status" className="absolute left-4 right-4 top-[76px] z-10 rounded-xl bg-black/65 px-3 py-2 text-xs text-white/90">{locationMessage}</p>}

        {!video && !stream && (
          <button type="button" onClick={() => void toggleRecording()} className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/10 px-4 py-2 text-xs font-medium text-white/90">
            Tap record to enable camera
          </button>
        )}
        {isRecording && (
          <div className="absolute left-1/2 top-20 z-10 -translate-x-1/2 rounded-full bg-black/55 px-4 py-2 font-code text-sm">
            <span className="mr-2 inline-block h-2 w-2 animate-pulse rounded-full bg-[#ea4335]" />
            REC {formatTime(recordingSeconds)} / 00:30
          </div>
        )}
        {!video && !isRecording && (
          <div className="absolute bottom-4 left-0 right-0 flex justify-center px-4">
            <p className="rounded-full bg-black/55 px-4 py-2 text-center text-xs text-white/95">Point at the footpath, then tap to record</p>
          </div>
        )}
      </div>

      <section className="shrink-0 rounded-t-[30px] bg-[#171d25] px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3">
        {video ? (
          <>
            <div className="mb-3 flex items-center justify-between gap-3 text-xs text-white/70">
              <span className="min-w-0 truncate">{video.file.name}</span>
              <span className="shrink-0 font-code">{formatTime(video.durationSeconds)} · {(video.file.size / 1048576).toFixed(1)} MB</span>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={replaceVideo} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full border border-white/20 text-sm font-semibold text-white"><RotateCcw size={16} aria-hidden="true" /> Retake</button>
              <button type="button" disabled={!consent || isPreparing} onClick={() => { setError(null); setScreen('analysis'); }} className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-[#0b57d0] text-sm font-semibold text-white disabled:opacity-50"><Sparkles size={16} aria-hidden="true" /> Analyse walk</button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-center gap-6">
              <button type="button" onClick={() => { if (!consent) { setError('Please confirm consent before choosing a video.'); return; } fileInputRef.current?.click(); }} disabled={isRecording} className="flex min-h-[58px] min-w-[72px] flex-col items-center justify-center gap-1 text-white/85 disabled:opacity-40">
                <Upload size={20} aria-hidden="true" /><span className="text-[10px]">Upload</span>
              </button>
              <button type="button" onClick={() => void toggleRecording()} aria-label={isRecording ? 'Stop recording' : isRequestingCamera ? 'Cancel camera request' : 'Start recording'} className={`flex h-[78px] w-[78px] items-center justify-center rounded-full border-[4px] border-white shadow-[0_0_0_3px_rgba(255,255,255,.18)] ${isRecording ? 'bg-[#ea4335]' : 'bg-white/15'}`}>
                <span className={`block ${isRecording ? 'h-7 w-7 rounded-md bg-white' : 'h-[58px] w-[58px] rounded-full bg-[#ea4335]'}`} />
              </button>
              <button type="button" onClick={() => void toggleVoiceNote()} className={`flex min-h-[58px] min-w-[72px] flex-col items-center justify-center gap-1 ${isRecordingVoice ? 'text-[#f28b82]' : 'text-white/85'}`}>
                <Mic size={20} aria-hidden="true" /><span className="text-[10px]">{isRecordingVoice ? 'Stop note' : 'Voice note'}</span>
              </button>
            </div>
            {isRequestingCamera && <p role="status" className="mt-2 text-center text-xs text-[#fbbc04]">Waiting for camera permission… You can cancel or upload a video.</p>}
            <div className="mt-3 flex items-center justify-center gap-3">
              <button type="button" onClick={() => void flipCamera()} disabled={isRecording} className="flex min-h-10 items-center gap-1.5 rounded-full px-3 text-xs text-white/75 disabled:opacity-40"><FlipHorizontal size={15} aria-hidden="true" /> Flip camera</button>
              <button type="button" onClick={captureLocation} className="flex min-h-10 items-center gap-1.5 rounded-full px-3 text-xs text-white/75"><MapPin size={15} aria-hidden="true" /> {location ? `GPS ±${Math.round(location.accuracy)}m` : 'Capture GPS'}</button>
            </div>
          </>
        )}

        <label className="mt-2 flex items-start gap-2.5 rounded-2xl bg-white/5 px-3 py-2.5 text-[10px] leading-4 text-white/75">
          <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[#4285f4]" />
          <span>I consent to capture this video or voice note for the local demo. Nothing is sent to AI or uploaded to a service. Avoid identifiable faces and private information.</span>
        </label>
        {isRecordingVoice && <p role="status" className="mt-2 text-center text-[10px] text-[#f28b82]">Recording voice note · maximum 15 seconds</p>}
        {voiceNoteRecorded && <div className="mt-2 space-y-1 text-center text-[10px] text-[#a8c7fa]"><p>Voice note captured for this session; no transcription is generated.</p>{voicePreviewUrl && <audio controls src={voicePreviewUrl} aria-label="Recorded voice note" className="mx-auto h-9 max-w-full" />}</div>}
        {isPreparing && <p className="mt-2 text-center text-xs text-white/75">Preparing local video preview…</p>}
        {error && <p role="alert" className="mt-2 rounded-xl bg-[#fce8e6] px-3 py-2 text-xs text-[#b3261e]">{error}</p>}
        <input ref={fileInputRef} type="file" accept={ALLOWED_VIDEO_TYPES.join(',')} className="sr-only" onChange={(event) => { void selectVideo(event.target.files?.[0]); event.target.value = ''; }} />
      </section>

      {showExitPicker && (
        <div className="fixed inset-0 z-[60] flex items-end bg-black/50 p-3" role="dialog" aria-modal="true" aria-label="Choose metro exit">
          <div className="mx-auto w-full max-w-[520px] rounded-[28px] bg-white p-4 text-[#1f1f1f]">
            <div className="flex items-center justify-between">
              <div><p className="text-xs text-[#5f6368]">Manual location</p><h2 className="mt-1 text-lg font-semibold">Choose a metro exit</h2></div>
              <button type="button" onClick={() => setShowExitPicker(false)} className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f1f3f4]" aria-label="Close exit selector"><X size={19} aria-hidden="true" /></button>
            </div>
            <div className="mt-3 max-h-[50dvh] space-y-1 overflow-y-auto">
              {stations.map((station) => (
                <button key={station.id} type="button" onClick={() => { onSelectStation(station.id); setLocation(null); setShowExitPicker(false); }} className={`flex min-h-12 w-full items-center justify-between rounded-xl px-3 text-left ${station.id === selectedStationId ? 'bg-[#e8f0fe] text-[#174ea6]' : 'active:bg-[#f1f3f4]'}`}>
                  <span><span className="block text-sm font-semibold">{station.stationName} · {station.exitLabel}</span><span className="block text-xs text-[#5f6368]">{station.line} · {station.neighborhood}</span></span>
                  {station.id === selectedStationId && <Check size={17} aria-hidden="true" />}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
