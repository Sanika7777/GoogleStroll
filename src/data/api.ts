import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  getAuth,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type Auth,
  type User,
} from 'firebase/auth';
import { useEffect, useState } from 'react';
import { validateAnalysisResult, type AnalysisResult } from './analysis';
import type { ComplaintDraft } from './complaint';
import type { AlertKind, StationAlert } from './alerts';
import type { AuditReportItem, ReportPhoto } from './stations';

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

/** The signed-in user's Firebase ID token (for the walk guide's WebSocket, which can't send headers). */
export async function idToken(): Promise<string> {
  const user = (await firebaseAuth())?.currentUser;
  if (!user) throw new Error('Please sign in again.');
  return user.getIdToken();
}

/** JSON request to our API with the signed-in user's ID token. */
async function request(method: string, url: string, body?: unknown, signal?: AbortSignal): Promise<Response> {
  const user = (await firebaseAuth())?.currentUser;
  return fetch(url, {
    method,
    headers: {
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(user ? { Authorization: `Bearer ${await user.getIdToken()}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal,
  });
}

/** Raw streamed response (used for Gemini's voice). Throws on HTTP errors. */
export async function apiStream(url: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  const response = await request('POST', url, body, signal);
  if (!response.ok || !response.body) throw new Error('Voice is not available right now.');
  return response;
}

export async function api<T>(method: string, url: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await request(method, url, body, signal);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message ?? 'The request could not be completed.');
  return data as T;
}

const postJson = <T>(url: string, body: unknown, signal?: AbortSignal) => api<T>('POST', url, body, signal);

/**
 * Real analysis path: browser → Cloud Storage (signed URL, bypasses Cloud Run's 32 MB
 * request limit) → server asks Gemini to watch gs://… directly.
 */
/** Gemini's verdict on hazards an earlier audit of the same exit reported. */
export interface Recheck {
  reportId: string;
  recordedAt: string;
  items: Array<{ index: number; type: string; status: 'fixed' | 'still_there' | 'not_visible'; timestamp_sec: number; earlier_timestamp_sec: number; reason: string }>;
}

export async function analyseWithGemini(
  file: File,
  mimeType: string,
  durationSeconds: number,
  stationId: string,
  signal?: AbortSignal,
): Promise<{ analysis: AnalysisResult; recheck: Recheck | null }> {
  const { uploadUrl, objectName } = await postJson<{ uploadUrl: string; objectName: string }>(
    '/api/uploads',
    { mimeType, size: file.size },
    signal,
  );
  const upload = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': mimeType }, body: file, signal });
  if (!upload.ok) throw new Error('The video could not be uploaded. Check your connection and try again.');

  const { analysis, recheck } = await postJson<{ analysis: unknown; recheck: Recheck | null }>(
    '/api/analyse',
    { objectName, mimeType, durationSeconds, stationId },
    signal,
  );
  return { analysis: validateAnalysisResult(analysis, Math.ceil(durationSeconds)), recheck };
}

export type { ComplaintDraft };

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

/* ───────────── Ask Stroll agent ───────────── */

export type AgentAction =
  | { type: 'open'; screen: 'map' | 'reports' | 'exit' | 'record'; exitId?: string; label: string }
  | { type: 'email'; reportId: string; authority: 'PMC' | 'Maha Metro'; to: string; subject: string; body: string; language: string };

export interface AgentTurn {
  heard: string;
  reply: string;
  actions: AgentAction[];
  steps: string[];
}

export function askAgent(input: {
  text?: string;
  audio?: { data: string; mimeType: string };
  history: Array<{ role: 'user' | 'model'; text: string }>;
  location: { lat: number; lng: number } | null;
}): Promise<AgentTurn> {
  return api<AgentTurn>('POST', '/api/agent', input);
}

/* ───────────── Send from the user's own Gmail ─────────────
 * Asks once for the gmail.send scope (send only: Stroll can't read mail), keeps the
 * short-lived token in memory, and calls the Gmail API straight from the browser. */
const GMAIL_SEND = 'https://www.googleapis.com/auth/gmail.send';
const GMAIL_READ = 'https://www.googleapis.com/auth/gmail.readonly';
const gmailTokens = new Map<string, { value: string; expires: number }>();

async function gmailAccessToken(scope = GMAIL_SEND): Promise<string> {
  const cached = gmailTokens.get(scope);
  if (cached && cached.expires > Date.now()) return cached.value;
  const user = (await firebaseAuth())?.currentUser;
  if (!user) throw new Error('Please sign in again.');
  const provider = new GoogleAuthProvider();
  provider.addScope(scope);
  provider.setCustomParameters({ login_hint: user.email ?? '' });
  const result = await reauthenticateWithPopup(user, provider);
  const token = GoogleAuthProvider.credentialFromResult(result)?.accessToken;
  if (!token) throw new Error('Gmail permission was not granted.');
  gmailTokens.set(scope, { value: token, expires: Date.now() + 50 * 60 * 1000 });
  return token;
}

const base64Utf8 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));

export function fetchReportPhotos(reportId: string): Promise<ReportPhoto[]> {
  return api<{ photos: ReportPhoto[] }>('GET', `/api/reports/${encodeURIComponent(reportId)}/photos`).then((r) => r.photos ?? []);
}

/** File name for an attached hazard frame, e.g. photo-1-broken-slab-0m12s.jpg */
export const photoName = (p: ReportPhoto, i: number) =>
  `photo-${i + 1}-${p.type.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'photo'}-${Math.floor(p.timestamp_sec / 60)}m${String(Math.floor(p.timestamp_sec) % 60).padStart(2, '0')}s.jpg`;

const wrap76 = (b64: string) => b64.replace(/.{76}/g, '$&\r\n');

/** Sends the complaint and returns its Gmail thread id, so replies can be found later. */
export async function sendWithGmail(to: string, subject: string, body: string, photos: ReportPhoto[] = []): Promise<string | undefined> {
  const token = await gmailAccessToken();
  const textPart = ['Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', wrap76(base64Utf8(body))];
  const boundary = `stroll-${crypto.randomUUID()}`;
  const mime = [
    `To: ${to}`,
    `Subject: =?UTF-8?B?${base64Utf8(subject)}?=`,
    'MIME-Version: 1.0',
    ...(photos.length
      ? [
          `Content-Type: multipart/mixed; boundary="${boundary}"`,
          '',
          `--${boundary}`,
          ...textPart,
          ...photos.flatMap((p, i) => [
            `--${boundary}`,
            `Content-Type: image/jpeg; name="${photoName(p, i)}"`,
            `Content-Disposition: attachment; filename="${photoName(p, i)}"`,
            'Content-Transfer-Encoding: base64',
            '',
            wrap76(p.data),
          ]),
          `--${boundary}--`,
        ]
      : textPart),
  ].join('\r\n');
  // mime is pure ASCII by now; plain btoa avoids base64Utf8's argument spread, which overflows on photo-sized input.
  const raw = btoa(mime).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ raw }),
  });
  if (response.status === 401) gmailTokens.delete(GMAIL_SEND);
  if (!response.ok) throw new Error('Gmail could not send the email. Please try again.');
  return ((await response.json().catch(() => ({}))) as { threadId?: string }).threadId;
}

export interface AuthorityMail {
  id: string;
  threadId: string;
  from: string;
  subject: string;
  snippet: string;
  date: string;
}

/** Senders whose mail counts as an official follow-up. */
const AUTHORITY_DOMAINS = ['punecorporation.org', 'mahametro.org', 'punemetrorail.org'];

/**
 * Read-only look at the user's Gmail, in the browser (nothing is stored on our server except
 * the reply date of a matched report): replies inside each complaint's thread, plus recent mail
 * from PMC / Maha Metro domains (their ticket systems often reply from a new thread).
 */
export async function checkGmailFollowups(reports: AuditReportItem[]): Promise<{ replies: Array<{ reportId: string; at: string }>; inbox: AuthorityMail[] }> {
  const token = await gmailAccessToken(GMAIL_READ);
  const me = (await firebaseAuth())?.currentUser?.email?.toLowerCase() ?? '';
  const gmail = async <T>(path: string): Promise<T> => {
    const response = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`, { headers: { Authorization: `Bearer ${token}` } });
    if (response.status === 401) gmailTokens.delete(GMAIL_READ);
    if (!response.ok) throw new Error('Could not read Gmail right now. Please try again.');
    return response.json() as Promise<T>;
  };
  type Message = { id: string; threadId: string; internalDate: string; snippet?: string; payload?: { headers?: Array<{ name: string; value: string }> } };
  const header = (m: Message, name: string) => m.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';
  const metadata = 'format=metadata&metadataHeaders=From&metadataHeaders=Subject';

  const replies = (
    await Promise.all(
      reports.filter((r) => r.threadId).map(async (r) => {
        const thread = await gmail<{ messages?: Message[] }>(`threads/${r.threadId}?${metadata}`).catch(() => ({ messages: [] as Message[] }));
        const reply = (thread.messages ?? []).find((m) => !header(m, 'From').toLowerCase().includes(me));
        return reply ? [{ reportId: r.id, at: new Date(Number(reply.internalDate)).toISOString() }] : [];
      }),
    )
  ).flat();

  const query = encodeURIComponent(`from:(${AUTHORITY_DOMAINS.join(' OR ')}) newer_than:180d`);
  const list = await gmail<{ messages?: Array<{ id: string }> }>(`messages?q=${query}&maxResults=10`);
  const inbox = await Promise.all(
    (list.messages ?? []).map(async ({ id }) => {
      const m = await gmail<Message>(`messages/${id}?${metadata}`);
      return { id, threadId: m.threadId, from: header(m, 'From'), subject: header(m, 'Subject'), snippet: m.snippet ?? '', date: new Date(Number(m.internalDate)).toISOString() };
    }),
  );
  return { replies, inbox };
}

/** Face and number-plate boxes per image, [ymin, xmin, ymax, xmax] on a 0-1000 grid. */
export const findPrivateRegions = (images: string[]) => api<{ boxes: number[][][] }>('POST', '/api/redact', { images }).then((r) => r.boxes);

/* ───────────── Access alerts ───────────── */
export const fetchAlerts = () => api<{ alerts: StationAlert[]; myAlerts: StationAlert[] }>('GET', '/api/alerts');
export const postAlert = (exitId: string, kind: AlertKind, note: string) => api<{ alert: StationAlert }>('POST', '/api/alerts', { exitId, kind, note }).then((r) => r.alert);
export const voteAlert = (id: string, vote: 'still' | 'working') => api<{ alert: StationAlert }>('POST', `/api/alerts/${encodeURIComponent(id)}/${vote}`).then((r) => r.alert);

/** See it fixed: Gemini's image model repaints a hazard frame as it would look after repair. */
export function visualiseFix(image: string, hazard: { type: string; description: string }): Promise<{ image: string; notice: string }> {
  return api('POST', '/api/visualise', { image, hazard });
}
