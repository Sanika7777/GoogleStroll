import { useEffect, useState } from 'react';
import { validateAnalysisResult, type AnalysisResult } from './analysis';
import type { AuditReportItem } from './stations';

export interface RuntimeConfig {
  /** Browser key for the Maps JavaScript API (restrict it by HTTP referrer). */
  mapsApiKey: string;
  mapId: string;
  /** True when the server can upload to Cloud Storage and call Gemini. */
  ai: boolean;
  model: string;
}

const FALLBACK: RuntimeConfig = {
  mapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '',
  mapId: 'DEMO_MAP_ID',
  ai: false,
  model: '',
};

let configPromise: Promise<RuntimeConfig> | null = null;

export function loadConfig(): Promise<RuntimeConfig> {
  configPromise ??= fetch('/api/config')
    .then((response) => (response.ok ? response.json() : FALLBACK))
    .then((config: Partial<RuntimeConfig>) => ({ ...FALLBACK, ...config, mapsApiKey: config.mapsApiKey || FALLBACK.mapsApiKey }))
    .catch(() => FALLBACK);
  return configPromise;
}

export function useConfig(): RuntimeConfig | null {
  const [config, setConfig] = useState<RuntimeConfig | null>(null);
  useEffect(() => {
    void loadConfig().then(setConfig);
  }, []);
  return config;
}

async function postJson<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message ?? 'The request could not be completed.');
  return data as T;
}

/**
 * Real analysis path: browser → Cloud Storage (signed URL, bypasses Cloud Run's 32 MB
 * request limit) → server asks Gemini to watch gs://… directly.
 */
export async function analyseWithGemini(
  file: File,
  mimeType: string,
  durationSeconds: number,
  signal?: AbortSignal,
): Promise<AnalysisResult> {
  const { uploadUrl, objectName } = await postJson<{ uploadUrl: string; objectName: string }>(
    '/api/uploads',
    { mimeType, size: file.size },
    signal,
  );
  const upload = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': mimeType }, body: file, signal });
  if (!upload.ok) throw new Error('The video could not be uploaded. Check your connection and try again.');

  const { analysis } = await postJson<{ analysis: unknown }>(
    '/api/analyse',
    { objectName, mimeType, durationSeconds },
    signal,
  );
  return validateAnalysisResult(analysis, Math.ceil(durationSeconds));
}

export interface ComplaintDraft {
  subject: string;
  impact: string;
  action: string;
}

export async function draftComplaintWithGemini(
  report: AuditReportItem,
  language: 'en' | 'mr' | 'hi',
  recipient: string,
): Promise<ComplaintDraft> {
  const { complaint } = await postJson<{ complaint: ComplaintDraft }>('/api/complaints/generate', {
    language,
    recipient,
    report: {
      stationName: report.stationName,
      exitLabel: report.exitLabel,
      line: report.line,
      walkabilityScore: report.walkabilityScore,
      summary: report.summary,
      hazards: report.hazards ?? [],
    },
  });
  return complaint;
}
