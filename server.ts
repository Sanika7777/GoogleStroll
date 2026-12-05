import { GoogleGenAI, Modality, type Content, type FunctionDeclaration, type Session } from '@google/genai';
import { Storage } from '@google-cloud/storage';
import dotenv from 'dotenv';
import express, { type ErrorRequestHandler, type NextFunction, type Request, type Response } from 'express';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { AggregateField, FieldValue, getFirestore } from 'firebase-admin/firestore';
import { existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import { AFFECTED_GROUPS, MAX_VIDEO_DURATION_SECONDS, MAX_VIDEO_SIZE_BYTES, validateAnalysisResult } from './src/data/analysis.js';
import { ALERT_HOURS, ALERT_KINDS, WORKING_VOTES_NEEDED, type AlertKind, type StationAlert } from './src/data/alerts.js';
import { AUTHORITIES, complaintBody, type Authority, type ComplaintDraft } from './src/data/complaint.js';
import { METRO_STATIONS, PUNE_METRO_EXITS, type AuditReportItem } from './src/data/stations.js';
import { exitScore } from './src/data/score.js';
import { getVideoDurationSeconds } from './src/data/video.js';
import { spokenLanguage } from './src/data/voice.js';

dotenv.config();
// A stray rejection inside a Google client library must not take the whole server down.
process.on('unhandledRejection', (error) => console.error('Unhandled rejection.', error));

const gcpProject = process.env.GOOGLE_CLOUD_PROJECT?.trim();
const app = express();
app.set('trust proxy', true); // Cloud Run sits behind Google's front end.
app.disable('x-powered-by');
app.use(express.json({ limit: '1.5mb' })); // the agent's voice clips arrive inline (~15 s of audio)
app.use((_request, response, next) => {
  response.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
const port = Number(process.env.PORT ?? process.env.API_PORT ?? 3001);

function respondError(response: Response, status: number, code: string, message: string) {
  response.status(status).json({ error: { code, message } });
}

/** Express 4 doesn't catch async errors; route them to the error handler. */
const route = (handler: (request: Request, response: Response) => Promise<unknown>) =>
  (request: Request, response: Response, next: NextFunction) => void handler(request, response).catch(next);

function isAllowedVideoSignature(buffer: Buffer, mimeType: string): boolean {
  if (mimeType === 'video/webm') {
    return buffer.length >= 4 && buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  }
  return (mimeType === 'video/mp4' || mimeType === 'video/quicktime') && buffer.length >= 12 && buffer.toString('ascii', 4, 8) === 'ftyp';
}

/* ───────────── Accounts: Firebase Auth (Google sign-in) + Firestore ─────────────
 * The browser signs in with Firebase and sends its ID token; only this server touches
 * Firestore (Admin SDK), so all validation lives here and client access stays denied. */
const firebaseEnabled = Boolean(gcpProject && process.env.FIREBASE_API_KEY?.trim());
if (gcpProject) initializeApp({ projectId: gcpProject });
const db = gcpProject ? getFirestore() : null;

interface SignedInUser { uid: string; name: string; email: string; picture: string }
type AuthedRequest = Request & { user: SignedInUser };

async function requireUser(request: Request, response: Response, next: NextFunction) {
  const token = request.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token || !firebaseEnabled) return respondError(response, 401, 'SIGN_IN_REQUIRED', 'Please sign in again.');
  try {
    const decoded = await getAuth().verifyIdToken(token);
    (request as AuthedRequest).user = { uid: decoded.uid, name: decoded.name ?? '', email: decoded.email ?? '', picture: decoded.picture ?? '' };
    next();
  } catch {
    respondError(response, 401, 'SIGN_IN_REQUIRED', 'Your session expired. Please sign in again.');
  }
}
const userOf = (request: Request) => (request as AuthedRequest).user;

// ponytail: in-memory per-user limit, per instance (max 3); move to Firestore counters if abuse appears.
const recentRequests = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_REQUESTS = 60; // per user per window, shared by every Gemini call and new reports (a spoken agent turn uses two)
function rateLimit(request: Request, response: Response, next: NextFunction) {
  const now = Date.now();
  const key = userOf(request).uid;
  const recent = (recentRequests.get(key) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_REQUESTS) return respondError(response, 429, 'RATE_LIMITED', 'Too many requests. Please try again in a few minutes.');
  recent.push(now);
  recentRequests.set(key, recent);
  next();
}

app.get('/api/health', (_request, response) => {
  response.json({ status: 'ok' });
});

// Firebase's sign-in helper pages, served from our own origin so sign-in works on
// iPhone Safari (which blocks the cross-site storage the default flow needs).
app.get(['/__/auth/*', '/__/firebase/*'], route(async (request, response) => {
  if (!gcpProject) return respondError(response, 404, 'NOT_FOUND', 'Not found.');
  const upstream = await fetch(`https://${gcpProject}.firebaseapp.com${request.originalUrl}`);
  response.status(upstream.status);
  for (const header of ['content-type', 'cache-control']) {
    const value = upstream.headers.get(header);
    if (value) response.setHeader(header, value);
  }
  response.send(Buffer.from(await upstream.arrayBuffer()));
}));

/** Comma-separated Google account emails allowed to open /admin (Cloud Run env ADMIN_EMAILS). */
const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
const isAdmin = (user: SignedInUser) => ADMIN_EMAILS.includes(user.email.toLowerCase());

/* Profile: created on first sign-in, preferences follow the user across devices. */
app.post('/api/me', requireUser, route(async (request, response) => {
  const user = userOf(request);
  const ref = db!.collection('users').doc(user.uid);
  const snapshot = await ref.get();
  const now = new Date().toISOString();
  await ref.set({ name: user.name, email: user.email, picture: user.picture, lastSeenAt: now, ...(snapshot.exists ? {} : { createdAt: now, preferences: ['wheelchair'] }) }, { merge: true });
  const preferences = snapshot.exists ? snapshot.get('preferences') : ['wheelchair'];
  response.json({ preferences: Array.isArray(preferences) ? preferences : ['wheelchair'], admin: isAdmin(user) });
}));

app.put('/api/me', requireUser, route(async (request, response) => {
  const preferences = request.body?.preferences;
  if (!Array.isArray(preferences) || !preferences.every((p) => AFFECTED_GROUPS.includes(p))) {
    return respondError(response, 400, 'INVALID_PREFERENCES', 'Preferences are invalid.');
  }
  await db!.collection('users').doc(userOf(request).uid).set({ preferences: [...new Set(preferences)] }, { merge: true });
  response.json({ ok: true });
}));

app.delete('/api/me', requireUser, route(async (request, response) => {
  const { uid } = userOf(request);
  const [mine, alerts] = await Promise.all([
    db!.collection('reports').where('uid', '==', uid).get(),
    db!.collection('alerts').where('uid', '==', uid).get(),
  ]);
  const batch = db!.batch();
  alerts.docs.forEach((doc) => batch.delete(doc.ref));
  mine.docs.forEach((doc) => {
    batch.delete(doc.ref);
    batch.delete(db!.collection('photos').doc(doc.id));
  });
  batch.delete(db!.collection('users').doc(uid));
  await batch.commit();
  await getAuth().deleteUser(uid);
  response.json({ ok: true });
}));

/* Reports: everyone's audits power the shared map; each person sees their own under My reports. */
interface StoredReport {
  uid: string;
  authorName: string;
  stationId: string;
  stationName: string;
  exitLabel: string;
  line: string;
  focusAreas: string[];
  notes: string;
  createdAt: string;
  recordedAt: string;
  clipDurationSeconds: number;
  /** Seen = the authority replied to the complaint email (found in the reporter's Gmail). */
  status: 'Submitted' | 'Sent' | 'Seen';
  recipient: 'PMC' | 'Maha Metro';
  sentAt?: string;
  sentTo?: Authority;
  repliedAt?: string;
  threadId?: string; // Gmail thread of the complaint; only its reporter ever sees it
  walkabilityScore: number;
  summary: string;
  hazards: AuditReportItem['hazards'];
  lat: number;
  lng: number;
  hazardCount: number; // for the landing page's hazard total (Firestore sum aggregation)
  confirmedBy?: Record<string, string[]>;
  fixedBy?: Record<string, string[]>;
  /** Hazard index -> when a later audit video showed it repaired, judged by Gemini. */
  geminiFixed?: Record<string, { at: string }>;
}

const FIXED_VOTES_NEEDED = 2; // a hazard is fixed when its reporter says so, or two other people do

function toClient(id: string, report: StoredReport, viewer: string): AuditReportItem & { mine: boolean; authorName: string } {
  const hazards = report.hazards ?? [];
  const fixedHazardIds = hazards
    .map((_, i) => report.fixedBy?.[i] ?? [])
    .flatMap((votes, i) => (votes.includes(report.uid) || votes.length >= FIXED_VOTES_NEEDED || report.geminiFixed?.[i] ? [`${id}-hazard-${i}`] : []));
  const status = hazards.length && fixedHazardIds.length === hazards.length ? 'Fixed' : fixedHazardIds.length ? 'In progress' : report.status;
  const { uid, confirmedBy, fixedBy, geminiFixed, hazardCount: _count, threadId, ...rest } = report;
  return {
    ...rest,
    geminiFixedIds: hazards.flatMap((_, i) => (geminiFixed?.[i] ? [`${id}-hazard-${i}`] : [])),
    ...(uid === viewer && threadId ? { threadId } : {}),
    id,
    status,
    fixedHazardIds,
    hazards: hazards.map((hazard, i) => ({ ...hazard, confirmations: confirmedBy?.[i]?.length ?? 0 })),
    mine: uid === viewer,
  };
}

// Public totals for the landing page. Cached for a minute so page views cost ~nothing.
let statsCache: { at: number; body: { audits: number; hazards: number; guardians: number } } | null = null;
app.get('/api/stats', route(async (_request, response) => {
  if (!db) return response.json({ audits: 0, hazards: 0, guardians: 0 });
  if (!statsCache || Date.now() - statsCache.at > 60_000) {
    const [reports, users] = await Promise.all([
      db.collection('reports').aggregate({ audits: AggregateField.count(), hazards: AggregateField.sum('hazardCount') }).get(),
      db.collection('users').count().get(),
    ]);
    statsCache = { at: Date.now(), body: { audits: reports.data().audits, hazards: reports.data().hazards ?? 0, guardians: users.data().count } };
  }
  response.setHeader('Cache-Control', 'public, max-age=60');
  response.json(statsCache.body);
}));

app.get('/api/reports', requireUser, route(async (request, response) => {
  // ponytail: newest 300 reports to every client; page by map bounds past a few thousand.
  const snapshot = await db!.collection('reports').orderBy('createdAt', 'desc').limit(300).get();
  const viewer = userOf(request).uid;
  response.json({ reports: snapshot.docs.map((doc) => toClient(doc.id, doc.data() as StoredReport, viewer)) });
}));

/** Up to 4 JPEG frames (base64, no data: prefix) grabbed in the browser at hazard timestamps.
 *  200 KB each keeps the photos doc under Firestore's 1 MiB limit. Bad entries are dropped. */
function cleanPhotos(input: unknown): Array<{ timestamp_sec: number; type: string; data: string }> {
  if (!Array.isArray(input)) return [];
  return input
    .filter((p) => p && typeof p.data === 'string' && p.data.startsWith('/9j/') && p.data.length <= 200_000 && /^[A-Za-z0-9+/=]+$/.test(p.data))
    .slice(0, 4)
    .map((p) => ({ timestamp_sec: Math.max(0, Number(p.timestamp_sec) || 0), type: String(p.type ?? 'Hazard').slice(0, 80), data: p.data }));
}

app.get('/api/reports/:id/photos', requireUser, route(async (request, response) => {
  const snapshot = await db!.collection('photos').doc(request.params.id).get();
  response.json({ photos: snapshot.exists ? snapshot.get('photos') : [] });
}));

app.post('/api/reports', requireUser, rateLimit, route(async (request, response) => {
  const body = request.body ?? {};
  const station = PUNE_METRO_EXITS.find((exit) => exit.id === body.stationId);
  const duration = Number(body.clipDurationSeconds);
  const lat = Number(body.lat ?? station?.lat);
  const lng = Number(body.lng ?? station?.lng);
  const recordedAt = new Date(typeof body.recordedAt === 'string' ? body.recordedAt : Date.now());
  const focusAreas = Array.isArray(body.focusAreas) ? body.focusAreas.filter((a: unknown) => AFFECTED_GROUPS.includes(a as never)) : [];
  if (
    !station ||
    !(duration > 0 && duration <= MAX_VIDEO_DURATION_SECONDS + 0.5) ||
    !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180) ||
    Number.isNaN(recordedAt.getTime()) ||
    (body.notes !== undefined && (typeof body.notes !== 'string' || body.notes.length > 500))
  ) {
    return respondError(response, 400, 'INVALID_REPORT', 'The report details are invalid.');
  }
  let findings: ReturnType<typeof validateAnalysisResult>;
  try {
    findings = validateAnalysisResult(
      { is_footpath_video: true, walkability_score: body.walkabilityScore, summary: body.summary, hazards: body.hazards },
      Math.ceil(duration),
    );
  } catch (error) {
    return respondError(response, 400, 'INVALID_FINDINGS', error instanceof Error ? error.message : 'The findings are invalid.');
  }
  const user = userOf(request);
  const report: StoredReport = {
    uid: user.uid,
    authorName: user.name.split(' ')[0] || 'A commuter',
    stationId: station.id,
    stationName: station.stationName,
    exitLabel: station.exitLabel,
    line: station.line,
    focusAreas,
    notes: body.notes ?? '',
    createdAt: new Date().toISOString(),
    recordedAt: recordedAt.toISOString(),
    clipDurationSeconds: duration,
    status: 'Submitted',
    recipient: body.recipient === 'Maha Metro' ? 'Maha Metro' : 'PMC',
    walkabilityScore: findings.walkability_score,
    summary: findings.summary,
    hazards: findings.hazards.map(({ confirmations: _ignored, ...hazard }) => hazard),
    hazardCount: findings.hazards.length,
    lat,
    lng,
  };
  const ref = await db!.collection('reports').add(report);
  // Hazard frames live in their own doc so the 300-report map feed stays small.
  const photos = cleanPhotos(body.photos);
  if (photos.length) await db!.collection('photos').doc(ref.id).set({ uid: user.uid, photos });
  response.status(201).json({ report: toClient(ref.id, report, user.uid) });
}));

app.delete('/api/reports/:id', requireUser, route(async (request, response) => {
  const ref = db!.collection('reports').doc(request.params.id);
  const snapshot = await ref.get();
  if (!snapshot.exists || snapshot.get('uid') !== userOf(request).uid) return respondError(response, 404, 'NOT_FOUND', 'Report not found.');
  await Promise.all([ref.delete(), db!.collection('photos').doc(ref.id).delete()]);
  response.json({ ok: true });
}));

// The reporter marks a report as sent after the complaint email goes out.
app.post('/api/reports/:id/sent', requireUser, route(async (request, response) => {
  const ref = db!.collection('reports').doc(request.params.id);
  const snapshot = await ref.get();
  if (!snapshot.exists || snapshot.get('uid') !== userOf(request).uid) return respondError(response, 404, 'NOT_FOUND', 'Report not found.');
  const { threadId, authority } = request.body ?? {};
  await ref.update({
    ...(snapshot.get('status') === 'Seen' ? {} : { status: 'Sent' }),
    sentAt: snapshot.get('sentAt') ?? new Date().toISOString(),
    ...(authority === 'PMC' || authority === 'Maha Metro' ? { sentTo: authority } : {}),
    ...(typeof threadId === 'string' && /^[0-9a-f]{1,32}$/.test(threadId) ? { threadId } : {}),
  });
  const updated = await ref.get();
  response.json({ report: toClient(updated.id, updated.data() as StoredReport, userOf(request).uid) });
}));

// The reporter's browser found the authority's reply in their Gmail thread. Only the date is stored, never the mail.
app.post('/api/reports/:id/reply', requireUser, route(async (request, response) => {
  const ref = db!.collection('reports').doc(request.params.id);
  const snapshot = await ref.get();
  if (!snapshot.exists || snapshot.get('uid') !== userOf(request).uid) return respondError(response, 404, 'NOT_FOUND', 'Report not found.');
  const at = new Date(String(request.body?.repliedAt ?? ''));
  if (Number.isNaN(at.getTime()) || at.getTime() > Date.now() + 60_000) return respondError(response, 400, 'INVALID_DATE', 'The reply date is invalid.');
  await ref.update({ status: 'Seen', repliedAt: at.toISOString() });
  const updated = await ref.get();
  response.json({ report: toClient(updated.id, updated.data() as StoredReport, userOf(request).uid) });
}));

// "Still broken" / "It's fixed": one vote per person per hazard.
app.post('/api/reports/:id/hazards/:index/:vote(confirm|fixed)', requireUser, route(async (request, response) => {
  const ref = db!.collection('reports').doc(request.params.id);
  const snapshot = await ref.get();
  const index = Number(request.params.index);
  if (!snapshot.exists || !Number.isInteger(index) || index < 0 || index >= (snapshot.get('hazards')?.length ?? 0)) {
    return respondError(response, 404, 'NOT_FOUND', 'Hazard not found.');
  }
  const field = request.params.vote === 'confirm' ? 'confirmedBy' : 'fixedBy';
  await ref.update({ [`${field}.${index}`]: FieldValue.arrayUnion(userOf(request).uid) });
  const updated = await ref.get();
  response.json({ report: toClient(updated.id, updated.data() as StoredReport, userOf(request).uid) });
}));

/* ───────────── Admin: who is using Stroll ─────────────
 * "Active" = opened the app (POST /api/me stamps lastSeenAt on every launch). */
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

app.get('/api/admin/stats', requireUser, route(async (request, response) => {
  if (!isAdmin(userOf(request))) return respondError(response, 403, 'FORBIDDEN', 'This page is for Stroll admins.');
  const users = db!.collection('users');
  const [total, day, week, month, recent, newUsers, reports, liveAlerts] = await Promise.all([
    users.count().get(),
    users.where('lastSeenAt', '>=', daysAgo(1)).count().get(),
    users.where('lastSeenAt', '>=', daysAgo(7)).count().get(),
    users.where('lastSeenAt', '>=', daysAgo(30)).count().get(),
    users.orderBy('lastSeenAt', 'desc').limit(50).get(),
    users.where('createdAt', '>=', daysAgo(14)).get(),
    // ponytail: newest 1000 reports; switch to count aggregations past that.
    db!.collection('reports').orderBy('createdAt', 'desc').limit(1000).get(),
    db!.collection('alerts').where('expiresAt', '>', new Date().toISOString()).count().get(),
  ]);
  const all = reports.docs.map((d) => ({ uid: d.get('uid') as string, ...toClient(d.id, d.data() as StoredReport, '') }));
  const days = Array.from({ length: 14 }, (_, i) => dayOf(daysAgo(13 - i)));
  const perDay = (dates: string[]) => days.map((date) => ({ date, count: dates.filter((d) => dayOf(d) === date).length }));
  const auditsBy = new Map<string, number>();
  all.forEach((r) => auditsBy.set(r.uid, (auditsBy.get(r.uid) ?? 0) + 1));
  response.json({
    users: { total: total.data().count, active1d: day.data().count, active7d: week.data().count, active30d: month.data().count },
    reports: {
      total: all.length,
      hazards: all.reduce((n, r) => n + (r.hazards?.length ?? 0), 0),
      fixed: all.reduce((n, r) => n + (r.fixedHazardIds?.length ?? 0), 0),
      emailed: all.filter((r) => r.sentAt || r.status === 'Sent' || r.status === 'Seen').length,
      replied: all.filter((r) => r.repliedAt).length,
    },
    liveAlerts: liveAlerts.data().count,
    signupsPerDay: perDay(newUsers.docs.map((d) => d.get('createdAt'))),
    auditsPerDay: perDay(all.map((r) => r.createdAt)),
    recentUsers: recent.docs.map((d) => ({ name: d.get('name') ?? '', email: d.get('email') ?? '', createdAt: d.get('createdAt') ?? '', lastSeenAt: d.get('lastSeenAt') ?? '', audits: auditsBy.get(d.id) ?? 0 })),
  });
}));

/* ───────────── Public dashboard for PMC and Maha Metro ─────────────
 * Open hazards ranked by priority, with no names or accounts: only places and findings. */
let dashboardCache: { at: number; body: unknown } | null = null;
app.get('/api/dashboard', route(async (_request, response) => {
  if (!db) return response.json({ exits: [], alerts: [] });
  if (!dashboardCache || Date.now() - dashboardCache.at > 60_000) {
    const [reports, alerts] = await Promise.all([
      db.collection('reports').orderBy('createdAt', 'desc').limit(1000).get(),
      activeAlerts(),
    ]);
    const all = reports.docs.map((d) => toClient(d.id, d.data() as StoredReport, ''));
    const liveAlerts = alerts.map((a) => ({ exitId: a.data.exitId, kind: a.data.kind }));
    const exits = PUNE_METRO_EXITS.flatMap((exit) => {
      const latest = all.find((r) => r.stationId === exit.id);
      if (!latest) return [];
      const open = (latest.hazards ?? []).filter((_, i) => !latest.fixedHazardIds?.includes(`${latest.id}-hazard-${i}`));
      return [{
        exitId: exit.id, station: exit.stationName, exit: exit.exitLabel, line: exit.line, lat: exit.lat, lng: exit.lng,
        score: exitScore(exit, all, liveAlerts).score,
        audits: all.filter((r) => r.stationId === exit.id).length,
        lastAudit: latest.createdAt,
        authority: latest.sentTo ?? latest.recipient ?? 'PMC',
        emailedAt: latest.sentAt ?? null,
        repliedAt: latest.repliedAt ?? null,
        fixed: latest.fixedHazardIds?.length ?? 0,
        // Severity, boosted by independent "still broken" confirmations.
        priority: open.reduce((n, h) => n + h.severity * (1 + Math.min(h.confirmations ?? 0, 3)), 0),
        open: open.map((h) => ({ type: h.type, severity: h.severity, affects: h.affects, confirmations: h.confirmations ?? 0, description: h.description })),
      }];
    }).sort((a, b) => b.priority - a.priority);
    dashboardCache = {
      at: Date.now(),
      body: { generatedAt: new Date().toISOString(), exits, alerts: alerts.map((a) => ({ station: a.data.stationName, exit: a.data.exitLabel, kind: a.data.kind, note: a.data.note, since: a.data.createdAt, stillOut: a.data.stillOutBy.length })) },
    };
  }
  response.setHeader('Cache-Control', 'public, max-age=60');
  response.json(dashboardCache.body);
}));

/* ───────────── Access alerts: lifts, escalators, closed exits ─────────────
 * Commuter-posted and short-lived: an alert expires ALERT_HOURS after its last "still out". */
interface StoredAlert {
  uid: string;
  authorName: string;
  exitId: string;
  stationName: string;
  exitLabel: string;
  kind: AlertKind;
  note: string;
  createdAt: string;
  expiresAt: string;
  stillOutBy: string[];
  workingBy: string[];
}

const alertToClient = (id: string, a: StoredAlert, viewer: string): StationAlert => ({
  id, exitId: a.exitId, stationName: a.stationName, exitLabel: a.exitLabel, kind: a.kind, note: a.note,
  createdAt: a.createdAt, expiresAt: a.expiresAt, authorName: a.authorName, mine: a.uid === viewer, stillOut: a.stillOutBy.length,
});
const alertExpiry = () => new Date(Date.now() + ALERT_HOURS * 3_600_000).toISOString();
// ponytail: every active alert to every client; fine for one city's metro, filter by station past a few hundred.
const activeAlerts = async () =>
  (await db!.collection('alerts').where('expiresAt', '>', new Date().toISOString()).get()).docs.map((d) => ({ id: d.id, data: d.data() as StoredAlert }));

app.get('/api/alerts', requireUser, route(async (request, response) => {
  const viewer = userOf(request).uid;
  const [active, mine] = await Promise.all([activeAlerts(), db!.collection('alerts').where('uid', '==', viewer).limit(100).get()]);
  response.json({
    alerts: active.map((a) => alertToClient(a.id, a.data, viewer)).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    // Including expired ones, for the profile's activity history.
    myAlerts: mine.docs.map((d) => alertToClient(d.id, d.data() as StoredAlert, viewer)),
  });
}));

app.post('/api/alerts', requireUser, rateLimit, route(async (request, response) => {
  const exit = PUNE_METRO_EXITS.find((e) => e.id === request.body?.exitId);
  const kind = request.body?.kind as AlertKind;
  const note = typeof request.body?.note === 'string' ? request.body.note.trim().slice(0, 140) : '';
  if (!exit || !(kind in ALERT_KINDS)) return respondError(response, 400, 'INVALID_ALERT', 'Pick an exit and what is wrong.');
  const user = userOf(request);
  // Same problem already posted: count this as a "still out" instead of a duplicate.
  const existing = (await activeAlerts()).find((a) => a.data.exitId === exit.id && a.data.kind === kind);
  if (existing) {
    await db!.collection('alerts').doc(existing.id).update({ stillOutBy: FieldValue.arrayUnion(user.uid), expiresAt: alertExpiry() });
    const updated = await db!.collection('alerts').doc(existing.id).get();
    return response.json({ alert: alertToClient(updated.id, updated.data() as StoredAlert, user.uid) });
  }
  const alert: StoredAlert = {
    uid: user.uid, authorName: user.name.split(' ')[0] || 'A commuter', exitId: exit.id, stationName: exit.stationName, exitLabel: exit.exitLabel,
    kind, note, createdAt: new Date().toISOString(), expiresAt: alertExpiry(), stillOutBy: [], workingBy: [],
  };
  const ref = await db!.collection('alerts').add(alert);
  response.status(201).json({ alert: alertToClient(ref.id, alert, user.uid) });
}));

app.post('/api/alerts/:id/:vote(still|working)', requireUser, route(async (request, response) => {
  const ref = db!.collection('alerts').doc(request.params.id);
  const snapshot = await ref.get();
  if (!snapshot.exists) return respondError(response, 404, 'NOT_FOUND', 'Alert not found.');
  const alert = snapshot.data() as StoredAlert;
  const { uid } = userOf(request);
  if (request.params.vote === 'still') {
    await ref.update({ stillOutBy: FieldValue.arrayUnion(uid), expiresAt: alertExpiry() });
  } else {
    const votes = new Set([...alert.workingBy, uid]);
    const cleared = uid === alert.uid || votes.size >= WORKING_VOTES_NEEDED;
    await ref.update({ workingBy: [...votes], ...(cleared ? { expiresAt: new Date().toISOString() } : {}) });
  }
  const updated = await ref.get();
  response.json({ alert: alertToClient(updated.id, updated.data() as StoredAlert, uid) });
}));

/* ───────────── Gemini on Vertex AI + Cloud Storage ─────────────
 * On Cloud Run the service account authenticates automatically (ADC), so no API
 * key is stored anywhere and usage bills to the project's credits.
 * Locally: `gcloud auth application-default login` and set the same env vars. */
const gcpLocation = process.env.GOOGLE_CLOUD_LOCATION?.trim() || 'global';
const geminiModel = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash';
const imageModel = process.env.GEMINI_IMAGE_MODEL?.trim() || 'gemini-2.5-flash-image';
const ttsModel = process.env.GEMINI_TTS_MODEL?.trim() || 'gemini-2.5-flash-tts';
const ttsVoice = process.env.GEMINI_TTS_VOICE?.trim() || 'Sulafat'; // also good: Achernar, Aoede, Leda, Kore, Despina
/** Stroll's copy style has no em dashes; Gemini likes them, so swap them for commas. */
const plain = (text: string | undefined) => (text ?? '').replace(/\s*\u2014\s*/g, ', ');
const videoBucket = process.env.VIDEO_BUCKET?.trim() ? new Storage().bucket(process.env.VIDEO_BUCKET.trim()) : null;
const genAI = gcpProject ? new GoogleGenAI({ vertexai: true, project: gcpProject, location: gcpLocation }) : null;
/** Gemini call with retries: Vertex returns 429/503 when shared capacity is briefly short. */
async function generate(params: Parameters<GoogleGenAI['models']['generateContent']>[0]) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await genAI!.models.generateContent(params);
    } catch (error) {
      const status = (error as { status?: number }).status;
      if (attempt >= 3 || (status !== 429 && status !== 503)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** attempt + Math.random() * 500)); // ~1 s, 2 s, 4 s
    }
  }
}
const OBJECT_NAME = /^uploads\/[0-9a-f-]{36}\.(mp4|mov|webm)$/;
const EXTENSION_BY_TYPE: Record<string, string> = { 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm' };

app.get('/api/config', (_request, response) => {
  response.json({
    mapsApiKey: process.env.GOOGLE_MAPS_API_KEY?.trim() ?? '',
    mapId: process.env.GOOGLE_MAPS_MAP_ID?.trim() || 'DEMO_MAP_ID',
    ai: Boolean(genAI && videoBucket),
    model: geminiModel,
    // Public web config (not a secret); sign-in is enforced by verifying ID tokens above.
    firebase: firebaseEnabled ? { apiKey: process.env.FIREBASE_API_KEY!.trim(), appId: process.env.FIREBASE_APP_ID?.trim() ?? '', projectId: gcpProject } : null,
  });
});

// Step 1: hand the browser a short-lived signed URL so the video goes straight to
// Cloud Storage (Cloud Run caps request bodies at 32 MB).
app.post('/api/uploads', requireUser, rateLimit, async (request, response) => {
  if (!videoBucket || !genAI) {
    respondError(response, 503, 'AI_NOT_CONFIGURED', 'Video analysis is not configured on this server.');
    return;
  }
  const mimeType = request.body?.mimeType;
  const size = Number(request.body?.size);
  const extension = typeof mimeType === 'string' ? EXTENSION_BY_TYPE[mimeType] : undefined;
  if (!extension) {
    respondError(response, 415, 'UNSUPPORTED_VIDEO_TYPE', 'Upload an MP4, MOV, or WebM video.');
    return;
  }
  if (!Number.isFinite(size) || size <= 0 || size > MAX_VIDEO_SIZE_BYTES) {
    respondError(response, 413, 'VIDEO_TOO_LARGE', `Videos must be ${MAX_VIDEO_SIZE_BYTES / 1048576} MB or smaller.`);
    return;
  }
  const objectName = `uploads/${randomUUID()}.${extension}`;
  try {
    // ponytail: size is enforced after upload (metadata check in /api/analyse) + bucket lifecycle; add x-goog-content-length-range if abuse appears.
    const [uploadUrl] = await videoBucket.file(objectName).getSignedUrl({
      version: 'v4',
      action: 'write',
      expires: Date.now() + 10 * 60 * 1000,
      contentType: mimeType,
    });
    response.json({ uploadUrl, objectName });
  } catch (error) {
    console.error('Could not sign upload URL.', error);
    respondError(response, 502, 'UPLOAD_URL_FAILED', 'The upload could not be prepared. Please retry.');
  }
});

// Step 2: validate the stored clip, then let Gemini watch it straight from gs://.
app.post('/api/analyse', requireUser, rateLimit, async (request, response) => {
  if (!videoBucket || !genAI) {
    respondError(response, 503, 'AI_NOT_CONFIGURED', 'Video analysis is not configured on this server.');
    return;
  }
  const { objectName, mimeType } = request.body ?? {};
  const claimedDuration = Number(request.body?.durationSeconds);
  if (typeof objectName !== 'string' || !OBJECT_NAME.test(objectName) || EXTENSION_BY_TYPE[mimeType] !== objectName.split('.').pop()) {
    respondError(response, 400, 'INVALID_UPLOAD', 'The uploaded video reference is invalid.');
    return;
  }

  const file = videoBucket.file(objectName);
  try {
    const [metadata] = await file.getMetadata().catch(() => [null]);
    const size = Number(metadata?.size ?? 0);
    if (!metadata || size === 0) {
      respondError(response, 400, 'VIDEO_NOT_FOUND', 'The video upload did not complete. Please retry.');
      return;
    }
    if (size > MAX_VIDEO_SIZE_BYTES) {
      await file.delete({ ignoreNotFound: true });
      respondError(response, 413, 'VIDEO_TOO_LARGE', `Videos must be ${MAX_VIDEO_SIZE_BYTES / 1048576} MB or smaller.`);
      return;
    }
    const [buffer] = await file.download();
    if (!isAllowedVideoSignature(buffer, mimeType)) {
      await file.delete({ ignoreNotFound: true });
      respondError(response, 400, 'INVALID_VIDEO_FILE', 'The uploaded file is not a valid MP4, MOV, or WebM video.');
      return;
    }
    // MediaRecorder output (WebM, fragmented MP4) often has no duration header; fall
    // back to the client's timer, still capped at 30 s. The 100 MB cap bounds cost either way.
    const parsed = getVideoDurationSeconds(buffer, mimeType);
    const durationSeconds = parsed ?? (Number.isFinite(claimedDuration) ? claimedDuration : Number.NaN);
    if (!(durationSeconds > 0) || durationSeconds > MAX_VIDEO_DURATION_SECONDS + 0.5) {
      await file.delete({ ignoreNotFound: true });
      respondError(response, 400, 'INVALID_VIDEO_DURATION', 'Videos must be 30 seconds or shorter.');
      return;
    }
    const limit = Math.ceil(durationSeconds);

    // Re-check: the newest earlier audit of this exit, its still-open hazards and their photos.
    const exitId = PUNE_METRO_EXITS.some((e) => e.id === request.body?.stationId) ? String(request.body.stationId) : null;
    const earlierDoc = exitId ? (await db?.collection('reports').where('stationId', '==', exitId).get())?.docs.sort((a, b) => String(b.get('createdAt')).localeCompare(String(a.get('createdAt'))))[0] : undefined;
    const earlier = earlierDoc ? toClient(earlierDoc.id, earlierDoc.data() as StoredReport, '') : null;
    const earlierOpen = (earlier?.hazards ?? []).map((h, index) => ({ index, ...h })).filter((h) => !earlier!.fixedHazardIds?.includes(`${earlier!.id}-hazard-${h.index}`)).slice(0, 10);
    const earlierPhotos: Array<{ timestamp_sec: number; type: string; data: string }> = earlierOpen.length ? (await db!.collection('photos').doc(earlier!.id).get()).get('photos') ?? [] : [];
    const recheckParts = earlierOpen.length
      ? [
          { text: `An earlier audit of this same exit (${earlier!.createdAt.slice(0, 10)}) reported these hazards, still open: ${JSON.stringify(earlierOpen.map((h) => ({ index: h.index, type: h.type, description: h.description })))}. Photos from that earlier video follow, each labelled.` },
          ...earlierPhotos.flatMap((p) => [{ text: `Earlier photo: ${p.type}` }, { inlineData: { data: p.data, mimeType: 'image/jpeg' } }]),
          { text: `For every earlier hazard, fill earlier_hazards: status "fixed" only if the same spot is clearly visible in the NEW video and the problem is gone; "still_there" if it is clearly still visible; otherwise "not_visible". timestamp_sec is when the spot appears in the new video (0 if not visible). reason is one short sentence.` },
        ]
      : [];

    const result = await generate({
      model: geminiModel,
      contents: [
        {
          role: 'user',
          parts: [
            { fileData: { fileUri: `gs://${videoBucket.name}/${objectName}`, mimeType } },
            {
              text: `You are auditing pedestrian accessibility on a ${limit}-second phone video of the walk outside a Pune Metro station exit.
Only report hazards that are clearly visible; never guess. If this is not primarily a footpath or pedestrian-route video, set is_footpath_video to false.
For each hazard give: type (short title case name, e.g. "Broken paving slab"), severity 1-5 (5 = forces people onto the road or is dangerous), timestamp_sec (0-${limit}, when it is most visible), description (one concrete sentence with approximate size or distance), affects (subset of wheelchair, elderly, pram, visually_impaired).
walkability_score is 0-100 (100 = continuous, wide, level, step-free). summary is two short plain sentences naming the worst problems and who they hurt.`,
            },
            ...recheckParts,
          ],
        },
      ],
      config: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseJsonSchema: {
          type: 'object',
          properties: {
            earlier_hazards: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  index: { type: 'integer' },
                  status: { type: 'string', enum: ['fixed', 'still_there', 'not_visible'] },
                  timestamp_sec: { type: 'number', minimum: 0, maximum: limit },
                  reason: { type: 'string' },
                },
                required: ['index', 'status', 'timestamp_sec', 'reason'],
              },
            },
            is_footpath_video: { type: 'boolean' },
            walkability_score: { type: 'integer', minimum: 0, maximum: 100 },
            summary: { type: 'string' },
            hazards: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  type: { type: 'string' },
                  severity: { type: 'integer', minimum: 1, maximum: 5 },
                  timestamp_sec: { type: 'number', minimum: 0, maximum: limit },
                  description: { type: 'string' },
                  affects: { type: 'array', items: { type: 'string', enum: ['wheelchair', 'elderly', 'pram', 'visually_impaired'] } },
                },
                required: ['type', 'severity', 'timestamp_sec', 'description', 'affects'],
              },
            },
          },
          required: ['is_footpath_video', 'walkability_score', 'summary', 'hazards'],
        },
      },
    });

    let parsedResult: unknown;
    try {
      parsedResult = JSON.parse(plain(result.text));
    } catch {
      respondError(response, 502, 'INVALID_AI_RESPONSE', 'Gemini returned an unreadable response. Please retry.');
      return;
    }
    try {
      const analysis = validateAnalysisResult(parsedResult, limit);
      // Apply the re-check to the earlier report: a fix seen on video clears that hazard for everyone.
      const verdicts = (Array.isArray((parsedResult as { earlier_hazards?: unknown }).earlier_hazards) ? (parsedResult as { earlier_hazards: Array<Record<string, unknown>> }).earlier_hazards : [])
        .map((v) => ({ index: Number(v.index), status: String(v.status), timestamp_sec: Math.min(limit, Math.max(0, Number(v.timestamp_sec) || 0)), reason: plain(String(v.reason ?? '')).slice(0, 240) }))
        .filter((v) => earlierOpen.some((h) => h.index === v.index) && ['fixed', 'still_there', 'not_visible'].includes(v.status));
      const now = new Date().toISOString();
      const uid = userOf(request).uid;
      const updates: Record<string, unknown> = {};
      verdicts.forEach((v) => {
        if (v.status === 'fixed') updates[`geminiFixed.${v.index}`] = { at: now };
        if (v.status === 'still_there') updates[`confirmedBy.${v.index}`] = FieldValue.arrayUnion(uid);
      });
      if (earlierDoc && Object.keys(updates).length) await earlierDoc.ref.update(updates);
      response.json({
        analysis,
        recheck: earlier && verdicts.length
          ? { reportId: earlier.id, recordedAt: earlier.createdAt, items: verdicts.map((v) => ({ ...v, type: earlierOpen.find((h) => h.index === v.index)!.type, earlier_timestamp_sec: earlierOpen.find((h) => h.index === v.index)!.timestamp_sec })) }
          : null,
        objectName,
        verification_notice: 'AI findings are suggestions and must be reviewed by a person.',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Gemini returned invalid findings.';
      const notFootpath = message.includes('not recognized as a footpath');
      if (notFootpath) await file.delete({ ignoreNotFound: true });
      respondError(response, notFootpath ? 422 : 502, notFootpath ? 'NOT_A_FOOTPATH_VIDEO' : 'INVALID_AI_RESPONSE', notFootpath ? 'This doesn’t look like a footpath. Point the camera at the path ahead and try again.' : message);
    }
  } catch (error) {
    console.error('Gemini video analysis failed.', error);
    respondError(response, 502, 'ANALYSIS_FAILED', 'Video analysis failed. Please try again.');
  }
});

const LANGUAGE_NAMES: Record<string, string> = { en: 'English', mr: 'Marathi (Devanagari script)', hi: 'Hindi (Devanagari script)' };

type ComplaintInput = Pick<AuditReportItem, 'stationName' | 'exitLabel' | 'line' | 'walkabilityScore' | 'summary' | 'hazards'>;

async function draftComplaint(report: ComplaintInput, language: string, recipient: string): Promise<ComplaintDraft> {
  const hazards = (report.hazards ?? []).slice(0, 20);
  const result = await generate({
    model: geminiModel,
    contents: `Write a short, factual civic complaint in ${LANGUAGE_NAMES[language]} to ${recipient} about the pedestrian route at a Pune Metro exit, based only on this human-reviewed audit. Do not invent laws, reference numbers, names, measurements or hazards that are not listed.
Return JSON: subject (one line, under 15 words, names the station and exit), impact (one or two sentences: who is forced into danger and how), action (one sentence: the specific repair requested, with a 30-day timeline).
Audit: ${JSON.stringify({ station: report.stationName, exit: report.exitLabel, line: report.line, walkability: report.walkabilityScore, summary: report.summary, hazards: hazards.map((h) => ({ type: h.type, severity: h.severity, description: h.description, affects: h.affects })) })}`,
    config: {
      temperature: 0.3,
      responseMimeType: 'application/json',
      responseJsonSchema: {
        type: 'object',
        properties: { subject: { type: 'string' }, impact: { type: 'string' }, action: { type: 'string' } },
        required: ['subject', 'impact', 'action'],
      },
    },
  });
  const draft = JSON.parse(plain(result.text)) as Record<string, unknown>;
  const fields = ['subject', 'impact', 'action'] as const;
  if (!fields.every((key) => typeof draft[key] === 'string' && (draft[key] as string).trim() && (draft[key] as string).length <= 2000)) {
    throw new Error('The complaint draft was invalid.');
  }
  return { subject: (draft.subject as string).trim(), impact: (draft.impact as string).trim(), action: (draft.action as string).trim() };
}

app.post('/api/complaints/generate', requireUser, rateLimit, async (request, response) => {
  if (!genAI) {
    respondError(response, 503, 'AI_NOT_CONFIGURED', 'Complaint drafting is not configured on this server.');
    return;
  }
  const { report, language, recipient } = request.body ?? {};
  const hazards = Array.isArray(report?.hazards) ? report.hazards.slice(0, 20) : [];
  if (
    !LANGUAGE_NAMES[language] ||
    typeof recipient !== 'string' || recipient.length > 120 ||
    typeof report?.stationName !== 'string' || report.stationName.length > 150 ||
    typeof report?.exitLabel !== 'string' || report.exitLabel.length > 200 ||
    !hazards.every((h: unknown) => h && typeof h === 'object' && typeof (h as { type?: unknown }).type === 'string')
  ) {
    respondError(response, 400, 'INVALID_REPORT', 'The report details are invalid.');
    return;
  }
  try {
    const complaint = await draftComplaint({ ...report, hazards }, language, recipient);
    response.json({ complaint, notice: 'This is an editable draft and has not been submitted to any authority.' });
  } catch (error) {
    console.error('Gemini complaint drafting failed.', error);
    respondError(response, 502, 'COMPLAINT_GENERATION_FAILED', 'The complaint draft could not be generated.');
  }
});

/* See it fixed: Gemini's image model repaints the hazard frame as it should look after repair.
 * The frame comes from the user's own clip (grabbed in the browser), so nothing extra is stored. */
/* Privacy: Gemini finds faces and number plates in hazard photos; the browser pixelates them
 * before the photo is saved or emailed. Boxes are [ymin, xmin, ymax, xmax] on a 0-1000 grid. */
app.post('/api/redact', requireUser, rateLimit, route(async (request, response) => {
  if (!genAI) return respondError(response, 503, 'AI_NOT_CONFIGURED', 'Redaction is not available right now.');
  const images = Array.isArray(request.body?.images) ? request.body.images : [];
  if (!images.length || images.length > 4 || !images.every((i: unknown) => typeof i === 'string' && i.startsWith('/9j/') && i.length <= 400_000)) {
    return respondError(response, 400, 'INVALID_IMAGES', 'Send 1-4 JPEG images.');
  }
  const boxes = await Promise.all(images.map(async (data: string) => {
    const result = await generate({
      model: geminiModel,
      contents: [{ role: 'user', parts: [
        { inlineData: { data, mimeType: 'image/jpeg' } },
        { text: 'Return a bounding box for every human face (including small, distant or partly hidden ones) and every vehicle number plate in this street photo. box_2d is [ymin, xmin, ymax, xmax] scaled 0-1000. Return an empty list if there are none.' },
      ] }],
      config: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseJsonSchema: {
          type: 'array',
          items: { type: 'object', properties: { label: { type: 'string', enum: ['face', 'plate'] }, box_2d: { type: 'array', items: { type: 'integer', minimum: 0, maximum: 1000 }, minItems: 4, maxItems: 4 } }, required: ['label', 'box_2d'] },
        },
      },
    });
    const parsed = JSON.parse(result.text ?? '[]') as Array<{ box_2d: number[] }>;
    return parsed.filter((b) => Array.isArray(b.box_2d) && b.box_2d.length === 4).map((b) => b.box_2d.map((n) => Math.min(1000, Math.max(0, Number(n) || 0))));
  }));
  response.json({ boxes });
}));

app.post('/api/visualise', requireUser, rateLimit, route(async (request, response) => {
  if (!genAI) return respondError(response, 503, 'AI_NOT_CONFIGURED', 'Image generation is not configured on this server.');
  const { image, hazard } = request.body ?? {};
  // "/9j/" is a base64 JPEG header; ~1 MB of base64 is plenty for a 768 px frame.
  if (typeof image !== 'string' || !image.startsWith('/9j/') || image.length > 1_400_000 ||
      typeof hazard?.type !== 'string' || hazard.type.length > 100 ||
      typeof hazard?.description !== 'string' || hazard.description.length > 1000) {
    return respondError(response, 400, 'INVALID_FRAME', 'The frame or hazard details are invalid.');
  }
  const result = await generate({
    model: imageModel,
    contents: [{
      role: 'user',
      parts: [
        { inlineData: { mimeType: 'image/jpeg', data: image } },
        { text: `Edit this phone photo of the footpath outside a Pune Metro exit to show it after a proper repair by the city. Fix only this hazard: ${hazard.type}. ${hazard.description}
Show what good repair looks like: level, continuous paving; a gentle kerb ramp where people cross; a tactile guide strip if the path has one; vehicles or obstructions moved off the footpath if they were the problem. Keep the same camera angle, buildings, road, sky and lighting. Photorealistic, as if the same phone took it. No text, labels or arrows.` },
      ],
    }],
    config: { responseModalities: ['IMAGE'], temperature: 0.4 },
  });
  const picture = result.candidates?.[0]?.content?.parts?.find((part) => part.inlineData?.data)?.inlineData;
  if (!picture?.data) return respondError(response, 502, 'NO_IMAGE', 'Gemini could not draw this one. Try another hazard.');
  response.json({ image: `data:${picture.mimeType ?? 'image/png'};base64,${picture.data}`, notice: 'AI illustration of a possible repair, not a real photo.' });
}));

/* Ask Stroll's voice: Gemini TTS, streamed as raw 24 kHz 16-bit mono PCM so the phone starts
 * playing after ~1 s instead of waiting for the whole clip. The style line sets the persona. */
const SPEAKING_STYLE = {
  mr: { code: 'mr-IN', style: 'a warm, friendly young woman from Pune, speaking natural everyday Marathi' },
  hi: { code: 'hi-IN', style: 'a warm, friendly young woman from Pune, speaking natural everyday Hindi' },
  en: { code: 'en-IN', style: 'a warm, friendly young woman from Pune, speaking Indian English with a light Marathi accent' },
} as const;

app.post('/api/speak', requireUser, rateLimit, route(async (request, response) => {
  if (!genAI) return respondError(response, 503, 'AI_NOT_CONFIGURED', 'Voice is not available right now.');
  const text = typeof request.body?.text === 'string' ? request.body.text.trim().slice(0, 1200) : '';
  if (!text) return respondError(response, 400, 'NOTHING_TO_SAY', 'Nothing to read aloud.');
  const { code, style } = SPEAKING_STYLE[spokenLanguage(text)];
  const stream = await genAI.models.generateContentStream({
    model: ttsModel,
    contents: [{ role: 'user', parts: [{ text: `Read this aloud as ${style}, at a relaxed conversational pace, like she is helping a neighbour: ${text}` }] }],
    config: { responseModalities: ['AUDIO'], speechConfig: { languageCode: code, voiceConfig: { prebuiltVoiceConfig: { voiceName: ttsVoice } } } },
  });
  response.setHeader('Content-Type', 'audio/L16; rate=24000; channels=1');
  response.setHeader('Cache-Control', 'no-store');
  try {
    for await (const chunk of stream) {
      const data = chunk.candidates?.[0]?.content?.parts?.find((part) => part.inlineData?.data)?.inlineData?.data;
      if (data) response.write(Buffer.from(data, 'base64'));
    }
  } catch (error) {
    console.error('Gemini TTS stream failed.', error); // headers are sent; the client falls back to the phone's voice
  }
  response.end();
}));

/* ───────────── Ask Stroll: a Gemini agent with tools ─────────────
 * Gemini plans and calls tools in a loop (max AGENT_STEPS). Server tools read live data
 * from Firestore or Google Search; "action" tools never act on their own: they queue a
 * card the user must tap (open a screen, start an audit, send an email from their Gmail). */
const AGENT_STEPS = 6;
const STATION_NAMES = METRO_STATIONS.map((s) => s.name);
const GROUP_NAMES = ['wheelchair', 'elderly', 'pram', 'visually_impaired'];

type AgentAction =
  | { type: 'open'; screen: 'map' | 'reports' | 'exit' | 'record'; exitId?: string; label: string }
  | { type: 'email'; reportId: string; authority: Authority; to: string; subject: string; body: string; language: string };

const metresBetween = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) =>
  Math.round(Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180)) * 111_320);

const AGENT_TOOLS = [
  {
    name: 'find_nearest_exits',
    description: "Metro exits closest to the user's current location, with their latest walkability score. Use when the user asks what is near them.",
    parametersJsonSchema: { type: 'object', properties: { limit: { type: 'integer', description: 'How many exits, 1-5' } } },
  },
  {
    name: 'get_station_status',
    description: 'Live community data for one Pune Metro station: every exit, its Stroll score (0-100: a baseline from public station facilities, minus open hazards, confirmations and lift alerts; null if not open yet), the latest Gemini footpath audit score, open hazards and who they affect, how many audits exist, and live access alerts (lift or escalator not working, exit closed) posted by commuters in the last day.',
    parametersJsonSchema: { type: 'object', properties: { station: { type: 'string', enum: STATION_NAMES } }, required: ['station'] },
  },
  {
    name: 'list_my_reports',
    description: "The signed-in user's own reports: id, station, exit, score, hazards, status (Submitted, Sent, Seen = authority replied, In progress, Fixed), when the complaint was emailed and when the authority replied.",
  },
  {
    name: 'search_web',
    description: 'Google Search for current public information, e.g. a civic helpline, an office address, a news item about a station. Returns an answer with source links.',
    parametersJsonSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
  },
  {
    name: 'open_in_app',
    description: 'Show the user a button that opens a screen: map, their reports, a station exit page, or the camera to record a new 30-second audit at an exit.',
    parametersJsonSchema: {
      type: 'object',
      properties: {
        screen: { type: 'string', enum: ['map', 'reports', 'exit', 'record'] },
        station: { type: 'string', enum: STATION_NAMES, description: 'Required for exit and record.' },
        exit_label: { type: 'string', description: 'Optional exit, e.g. "Exit B". Defaults to the first exit.' },
      },
      required: ['screen'],
    },
  },
  {
    name: 'email_complaint',
    description: "Draft a complaint email for one of the user's reports and show it with a Send button. Nothing is sent until the user taps Send; it then goes from their own Gmail.",
    parametersJsonSchema: {
      type: 'object',
      properties: {
        report_id: { type: 'string' },
        authority: { type: 'string', enum: ['PMC', 'Maha Metro'], description: 'PMC for footpaths, kerbs, drains, encroachment on city roads; Maha Metro for the station, its stairs, lifts, gates and premises.' },
        language: { type: 'string', enum: ['en', 'mr', 'hi'] },
      },
      required: ['report_id', 'authority', 'language'],
    },
  },
];

function agentInstruction(user: SignedInUser, where: { lat: number; lng: number } | null) {
  return `You are Stroll, a helpful agent inside a Pune app that audits footpaths outside Pune Metro exits for wheelchair users, elderly people, parents with prams and people with low vision.
The user is ${user.name || 'a commuter'}. Today is ${new Date().toDateString()}. Their location is ${where ? `${where.lat.toFixed(5)}, ${where.lng.toFixed(5)}` : 'unknown'}.
Reply in the language the user used (English, Marathi or Hindi; Devanagari for Marathi and Hindi). Keep replies short enough to be read aloud: 1-3 sentences, no markdown, no lists unless asked.
Use tools for every fact about stations, scores, hazards, reports and helplines; never invent numbers, scores, addresses or phone numbers. If a tool returns no data, say so plainly.
Station names must be one of: ${STATION_NAMES.join(', ')}.
Contacts you may state without searching: PMC CARE ${AUTHORITIES.PMC.phone}, ${AUTHORITIES.PMC.email}; Maha Metro Pune ${AUTHORITIES['Maha Metro'].phone}, ${AUTHORITIES['Maha Metro'].email}.
If an exit has access_alerts (lift or escalator out, exit closed), say so first and recommend another exit of the same station without alerts, especially for wheelchair users, elderly people and prams.
When the user wants to act (report, record, send, see something), call the matching action tool so they get a button, then tell them what you prepared. You cannot send anything yourself; the user taps Send.`;
}

async function runAgentTool(name: string, args: Record<string, unknown>, user: SignedInUser, where: { lat: number; lng: number } | null, actions: AgentAction[]): Promise<Record<string, unknown>> {
  const exitsOf = (station: string) => PUNE_METRO_EXITS.filter((e) => e.stationName === station);
  const reportsAt = async (station: string) =>
    (await db!.collection('reports').where('stationName', '==', station).limit(100).get()).docs
      .map((d) => toClient(d.id, d.data() as StoredReport, user.uid))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const openHazards = (r: AuditReportItem) => (r.hazards ?? []).filter((_, i) => !r.fixedHazardIds?.includes(`${r.id}-hazard-${i}`));
  const now = new Date().toISOString();
  const alertsAt = async (station: string) =>
    (await db!.collection('alerts').where('stationName', '==', station).limit(50).get()).docs
      .map((d) => d.data() as StoredAlert)
      .filter((a) => a.expiresAt > now);
  const alertSummary = (alerts: StoredAlert[], exitId: string) =>
    alerts.filter((a) => a.exitId === exitId).map((a) => ({ problem: ALERT_KINDS[a.kind], note: a.note || null, reported: a.createdAt, still_out_votes: a.stillOutBy.length }));

  switch (name) {
    case 'find_nearest_exits': {
      if (!where) return { error: 'Location unknown. Ask the user to allow location, or to name a station.' };
      const limit = Math.min(5, Math.max(1, Number(args.limit) || 3));
      const nearest = [...PUNE_METRO_EXITS].sort((a, b) => metresBetween(where, a) - metresBetween(where, b)).slice(0, limit);
      return {
        exits: await Promise.all(nearest.map(async (e) => {
          const [reports, alerts] = await Promise.all([reportsAt(e.stationName), alertsAt(e.stationName)]);
          const latest = reports.find((r) => r.stationId === e.id);
          return { station: e.stationName, exit: e.exitLabel, metres_away: metresBetween(where, e), stroll_score: exitScore(e, reports, alerts).score, audited: Boolean(latest), open_hazards: latest ? openHazards(latest).length : null, access_alerts: alertSummary(alerts, e.id) };
        })),
      };
    }
    case 'get_station_status': {
      const station = String(args.station);
      if (!STATION_NAMES.includes(station)) return { error: 'Unknown station.' };
      const [reports, alerts] = await Promise.all([reportsAt(station), alertsAt(station)]);
      return {
        station,
        lines: METRO_STATIONS.find((s) => s.name === station)?.lines,
        exits: exitsOf(station).map((e) => {
          const mine = reports.filter((r) => r.stationId === e.id);
          const latest = mine[0];
          return {
            exit: e.exitLabel,
            audits: mine.length,
            stroll_score: exitScore(e, reports, alerts).score,
            latest_audit_score: latest?.walkabilityScore ?? null,
            last_audited: latest?.recordedAt ?? null,
            summary: latest?.summary ?? null,
            open_hazards: latest ? openHazards(latest).map((h) => ({ type: h.type, severity: h.severity, affects: h.affects, confirmations: h.confirmations })) : [],
            access_alerts: alertSummary(alerts, e.id),
          };
        }),
      };
    }
    case 'list_my_reports': {
      const mine = (await db!.collection('reports').where('uid', '==', user.uid).limit(50).get()).docs
        .map((d) => toClient(d.id, d.data() as StoredReport, user.uid))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return { reports: mine.map((r) => ({ id: r.id, station: r.stationName, exit: r.exitLabel, score: r.walkabilityScore, status: r.status, recorded: r.recordedAt, emailed: r.sentAt ?? null, authority_replied: r.repliedAt ?? null, hazards: (r.hazards ?? []).map((h) => h.type) })) };
    }
    case 'search_web': {
      const result = await generate({
        model: geminiModel,
        contents: `${String(args.query).slice(0, 300)} (context: Pune, Maharashtra, India)`,
        config: { tools: [{ googleSearch: {} }], temperature: 0.2 },
      });
      const sources = (result.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [])
        .flatMap((c) => (c.web?.uri ? [{ title: c.web.title ?? '', url: c.web.uri }] : []))
        .slice(0, 3);
      return { answer: plain(result.text), sources };
    }
    case 'open_in_app': {
      const screen = String(args.screen) as 'map' | 'reports' | 'exit' | 'record';
      const station = typeof args.station === 'string' ? args.station : '';
      const exits = exitsOf(station);
      const exit = exits.find((e) => e.exitLabel.toLowerCase().startsWith(String(args.exit_label ?? '').toLowerCase()) && args.exit_label) ?? exits[0];
      if ((screen === 'exit' || screen === 'record') && !exit) return { error: 'Which station?' };
      const label = { map: 'Open the map', reports: 'Open my reports', exit: `Open ${exit?.stationName} · ${exit?.exitLabel.split(' · ')[0]}`, record: `Record at ${exit?.stationName} · ${exit?.exitLabel.split(' · ')[0]}` }[screen];
      actions.push({ type: 'open', screen, exitId: exit?.id, label });
      return { shown_button: label };
    }
    case 'email_complaint': {
      const snapshot = await db!.collection('reports').doc(String(args.report_id)).get();
      if (!snapshot.exists || snapshot.get('uid') !== user.uid) return { error: 'No such report belongs to this user. Call list_my_reports first.' };
      const report = toClient(snapshot.id, snapshot.data() as StoredReport, user.uid);
      if (!(report.hazards ?? []).length) return { error: 'This report has no hazards to complain about.' };
      const authority: Authority = args.authority === 'Maha Metro' ? 'Maha Metro' : 'PMC';
      const language = LANGUAGE_NAMES[String(args.language)] ? String(args.language) : 'en';
      const draft = await draftComplaint(report, language, AUTHORITIES[authority].full);
      const recorded = new Date(report.recordedAt ?? report.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' });
      actions.push({ type: 'email', reportId: report.id, authority, to: AUTHORITIES[authority].email, subject: draft.subject, body: complaintBody(report, draft, authority, recorded), language });
      return { drafted: true, to: AUTHORITIES[authority].email, subject: draft.subject, waiting_for_user_to_tap_send: true };
    }
    default:
      return { error: `Unknown tool ${name}` };
  }
}

app.post('/api/agent', requireUser, rateLimit, route(async (request, response) => {
  if (!genAI || !db) return respondError(response, 503, 'AI_NOT_CONFIGURED', 'The agent is not available right now.');
  const user = userOf(request);
  const body = request.body ?? {};
  const history = (Array.isArray(body.history) ? body.history : [])
    .filter((m: { role?: unknown; text?: unknown }) => (m.role === 'user' || m.role === 'model') && typeof m.text === 'string')
    .slice(-12)
    .map((m: { role: 'user' | 'model'; text: string }) => ({ role: m.role, parts: [{ text: m.text.slice(0, 2000) }] }));
  const lat = Number(body.location?.lat);
  const lng = Number(body.location?.lng);
  const where = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;

  // Voice: Gemini transcribes the clip first, so the transcript can be shown and kept in history.
  let text = typeof body.text === 'string' ? body.text.trim().slice(0, 2000) : '';
  const audio = body.audio;
  if (!text && audio && typeof audio.data === 'string' && /^audio\/[\w.+-]+$/.test(audio.mimeType ?? '') && audio.data.length < 1_400_000) {
    const heard = await generate({
      model: geminiModel,
      contents: [{ role: 'user', parts: [{ inlineData: { mimeType: audio.mimeType, data: audio.data } }, { text: 'Transcribe this voice message exactly, in its original language and script (English, Marathi or Hindi). Reply with the transcript only. If there is no speech, reply with an empty string.' }] }],
      config: { temperature: 0 },
    });
    text = (heard.text ?? '').trim().slice(0, 2000);
  }
  if (!text) return respondError(response, 400, 'NOTHING_HEARD', 'I didn’t catch that. Try again, or type your question.');

  const contents: Content[] = [...history, { role: 'user', parts: [{ text }] }];
  const actions: AgentAction[] = [];
  const steps: string[] = [];
  for (let step = 0; step < AGENT_STEPS; step += 1) {
    const result = await generate({
      model: geminiModel,
      contents,
      config: { systemInstruction: agentInstruction(user, where), tools: [{ functionDeclarations: AGENT_TOOLS as FunctionDeclaration[] }], temperature: 0.3 },
    });
    const calls = result.functionCalls ?? [];
    if (!calls.length) {
      return response.json({ heard: text, reply: plain(result.text).trim() || 'Done.', actions, steps });
    }
    contents.push(result.candidates![0].content!);
    const parts = await Promise.all(calls.map(async (call) => {
      steps.push(call.name ?? '');
      const output = await runAgentTool(call.name ?? '', (call.args ?? {}) as Record<string, unknown>, user, where, actions).catch((error: unknown) => {
        console.error(`Agent tool ${call.name} failed.`, error);
        return { error: 'The tool failed. Tell the user to try again.' };
      });
      return { functionResponse: { id: call.id, name: call.name, response: output } };
    }));
    contents.push({ role: 'user', parts });
  }
  response.json({ heard: text, reply: 'That took more steps than I can handle at once. Could you ask one thing at a time?', actions, steps });
}));

const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error?.type === 'entity.too.large') {
    respondError(response, 413, 'VIDEO_TOO_LARGE', `Video files must be ${MAX_VIDEO_SIZE_BYTES / 1048576} MB or smaller.`);
    return;
  }
  console.error('API request failed.', error);
  respondError(response, 500, 'INTERNAL_ERROR', 'The request could not be completed.');
};

// Production: serve the built app from the same origin (no CORS, one Cloud Run service).
const distDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
if (existsSync(distDir)) {
  app.use(express.static(distDir, { index: false, maxAge: '1h', setHeaders: (res, file) => file.includes(`${path.sep}assets${path.sep}`) && res.setHeader('Cache-Control', 'public, max-age=31536000, immutable') }));
  app.get(/^(?!\/api\/).*/, (_request, response) => response.sendFile(path.join(distDir, 'index.html')));
}

app.use(errorHandler);

const server = app.listen(port, '0.0.0.0', () => {
  console.log(`Stroll API listening on port ${port}.`);
});

/* ───────────── Walk guide: Gemini Live, relayed over a WebSocket ─────────────
 * The phone streams camera frames (~1 fps JPEG) and mic audio (16 kHz PCM) to /api/live; we relay them
 * to a Gemini Live session on Vertex AI (credentials never reach the browser) and stream its voice back.
 * Live models are regional: gemini-live-2.5-flash-native-audio answered in us-central1 on this project. */
const liveAI = gcpProject ? new GoogleGenAI({ vertexai: true, project: gcpProject, location: process.env.GEMINI_LIVE_LOCATION?.trim() || 'us-central1' }) : null;
const liveModel = process.env.GEMINI_LIVE_MODEL?.trim() || 'gemini-live-2.5-flash-native-audio';
const LIVE_MAX_MS = 4 * 60_000; // cost cap per session, and under Cloud Run's 300 s request timeout
const LIVE_NUDGE_MS = 6_000; // ask for a fresh look this often while the camera is streaming
const liveUsers = new Set<string>();
const wss = new WebSocketServer({ noServer: true, maxPayload: 1_000_000 });

server.on('upgrade', (request, socket, head) => {
  if (new URL(request.url ?? '/', 'http://x').pathname !== '/api/live' || !liveAI || !firebaseEnabled) return socket.destroy();
  wss.handleUpgrade(request, socket, head, (ws) => void runLiveGuide(ws));
});

async function liveContext(exitId: unknown): Promise<string> {
  const exit = PUNE_METRO_EXITS.find((e) => e.id === exitId);
  if (!exit || !db) return '';
  const [reports, alerts] = await Promise.all([
    db.collection('reports').where('stationId', '==', exit.id).get(),
    db.collection('alerts').where('stationName', '==', exit.stationName).get(),
  ]);
  const latest = reports.docs.map((d) => toClient(d.id, d.data() as StoredReport, '')).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const open = (latest?.hazards ?? []).filter((_, i) => !latest!.fixedHazardIds?.includes(`${latest!.id}-hazard-${i}`));
  const live = alerts.docs.map((d) => d.data() as StoredAlert).filter((a) => a.expiresAt > new Date().toISOString());
  return `\nThe user is at ${exit.stationName} metro station, ${exit.exitLabel}.` +
    (open.length ? ` Commuters reported these hazards on this route: ${open.map((h) => `${h.type} (${h.description})`).join('; ')}. Watch for them and mention them when you see them.` : '') +
    (live.length ? ` Live access alerts here: ${live.map((a) => `${ALERT_KINDS[a.kind]} at ${a.exitLabel}`).join('; ')}.` : '');
}

async function runLiveGuide(ws: WebSocket) {
  let session: Session | null = null;
  let uid = '';
  let speaking = false;
  let lastFrame = 0;
  let nudge: NodeJS.Timeout | undefined;
  let deadline: NodeJS.Timeout | undefined;
  const send = (message: Record<string, unknown>) => ws.readyState === ws.OPEN && ws.send(JSON.stringify(message));
  const end = (reason: string) => {
    clearInterval(nudge);
    clearTimeout(deadline);
    if (uid) liveUsers.delete(uid);
    send({ type: 'ended', reason });
    session?.close();
    session = null;
    ws.close();
  };

  ws.on('close', () => end('closed'));
  ws.on('message', async (raw) => {
    let message: { type?: string; token?: string; data?: string; lang?: string; exitId?: string };
    try {
      message = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (message.type === 'start' && !session && !uid) {
      try {
        const decoded = await getAuth().verifyIdToken(String(message.token ?? ''));
        if (liveUsers.has(decoded.uid)) return end('Walk guide is already open on another screen.');
        uid = decoded.uid;
        liveUsers.add(uid);
        const language = LANGUAGE_NAMES[String(message.lang)] ?? LANGUAGE_NAMES.en;
        session = await liveAI!.live.connect({
          model: liveModel,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: ttsVoice } } },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            systemInstruction: `You are Stroll's walking guide for a person with low vision, a wheelchair user, an elderly person or a parent with a pram, walking on a footpath in Pune, India. You see their rear phone camera, about one frame per second, held at chest height.
Speak ${language}. Be brief: one short sentence, under 12 words, with a direction (ahead, left, right) and a distance in steps or metres, then what to do. Example: "Broken slab two steps ahead, keep right."
Look at the GROUND first, from their feet outward: cracks, broken, tilted or missing slabs, potholes, open drains, loose debris, uneven or unpaved surface, kerbs and steps without ramps. Then obstacles: parked two-wheelers, vendors, poles, low branches, vehicles, and where the footpath ends and they must enter the road.
A broken or uneven surface is never clear. Only when asked to check, and only if the walking surface for the next 10 metres is intact and unobstructed, say "Clear." Never describe people's faces. Never guess when the picture is dark or blurred: say "Hold the phone up, I can't see the path." Answer the user's spoken questions about the surroundings.${await liveContext(message.exitId)}`,
          },
          callbacks: {
            onmessage: (m) => {
              const content = m.serverContent;
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  speaking = true;
                  send({ type: 'audio', data: part.inlineData.data });
                }
              }
              if (content?.outputTranscription?.text) send({ type: 'text', text: plain(content.outputTranscription.text) });
              if (content?.inputTranscription?.text) send({ type: 'heard', text: content.inputTranscription.text });
              if (content?.interrupted) send({ type: 'interrupted' });
              if (content?.turnComplete) {
                speaking = false;
                send({ type: 'turn' });
              }
            },
            onerror: (e) => {
              console.error('Gemini Live error.', e);
              end('Gemini Live had a problem. Please try again.');
            },
            onclose: () => session && end('Gemini Live ended the session.'),
          },
        });
        send({ type: 'ready', maxSeconds: LIVE_MAX_MS / 1000 });
        deadline = setTimeout(() => end('Walk guide stops after 4 minutes. Tap start to continue.'), LIVE_MAX_MS);
        nudge = setInterval(() => {
          if (session && !speaking && Date.now() - lastFrame < 3_000) session.sendRealtimeInput({ text: 'Check the path ahead now.' });
        }, LIVE_NUDGE_MS);
      } catch (error) {
        console.error('Walk guide could not start.', error);
        end(uid ? 'Gemini Live is not available right now.' : 'Please sign in again.');
      }
      return;
    }
    if (!session || typeof message.data !== 'string' || message.data.length > 800_000) return;
    if (message.type === 'frame' && Date.now() - lastFrame > 450) {
      lastFrame = Date.now();
      session.sendRealtimeInput({ video: { data: message.data, mimeType: 'image/jpeg' } });
    } else if (message.type === 'audio') {
      session.sendRealtimeInput({ audio: { data: message.data, mimeType: 'audio/pcm;rate=16000' } });
    }
  });
}
