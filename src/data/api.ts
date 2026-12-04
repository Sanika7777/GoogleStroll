import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type Auth,
  type User,
} from 'firebase/auth';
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
  /** Firebase web config (public). Null when sign-in isn't set up on the server. */
  firebase: { apiKey: string; appId: string; projectId: string } | null;
}

const FALLBACK: RuntimeConfig = {
  mapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '',
  mapId: 'DEMO_MAP_ID',
  ai: false,
  model: '',
  firebase: null,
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

/* ───────────── Sign-in (Firebase Auth, Google accounts) ───────────── */
let authPromise: Promise<Auth | null> | null = null;

function firebaseAuth(): Promise<Auth | null> {
  authPromise ??= loadConfig().then((config) => {
    if (!config.firebase) return null;
    // Production serves Firebase's sign-in pages from our own origin (server.ts proxies /__/auth)
    // so iPhone Safari keeps the session; local dev uses Firebase's default domain.
    const local = ['localhost', '127.0.0.1'].includes(window.location.hostname);
    const firebaseApp = initializeApp({ ...config.firebase, authDomain: local ? `${config.firebase.projectId}.firebaseapp.com` : window.location.host });
    return getAuth(firebaseApp);
  });
  return authPromise;
}

export type AuthState =
  | { status: 'loading' | 'signedOut' | 'unavailable'; user: null }
  | { status: 'signedIn'; user: User };

export function useAuth(): AuthState {
  const [state, setState] = useState<AuthState>({ status: 'loading', user: null });
  useEffect(() => {
    let unsubscribe = () => {};
    void firebaseAuth().then((auth) => {
      if (!auth) return setState({ status: 'unavailable', user: null });
      unsubscribe = onAuthStateChanged(auth, (user) => setState(user ? { status: 'signedIn', user } : { status: 'signedOut', user: null }));
    });
    return () => unsubscribe();
  }, []);
  return state;
}

export async function signInWithGoogle(): Promise<void> {
  const auth = await firebaseAuth();
  if (!auth) throw new Error('Sign-in is not available right now.');
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
  } catch (error) {
    const code = (error as { code?: string }).code ?? '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
    // Home-screen apps and strict browsers block popups; a full-page redirect always works.
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') return signInWithRedirect(auth, provider);
    throw new Error('Sign-in failed. Please try again.');
  }
}

export async function signOut(): Promise<void> {
  const auth = await firebaseAuth();
  if (auth) await firebaseSignOut(auth);
}

/** JSON request to our API with the signed-in user's ID token. */
export async function api<T>(method: string, url: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const user = (await firebaseAuth())?.currentUser;
  const response = await fetch(url, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(user ? { Authorization: `Bearer ${await user.getIdToken()}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message ?? 'The request could not be completed.');
  return data as T;
}

const postJson = <T>(url: string, body: unknown, signal?: AbortSignal) => api<T>('POST', url, body, signal);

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
