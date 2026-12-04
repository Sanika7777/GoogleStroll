import { GoogleGenAI } from '@google/genai';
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
import { AFFECTED_GROUPS, MAX_VIDEO_DURATION_SECONDS, MAX_VIDEO_SIZE_BYTES, validateAnalysisResult } from './src/data/analysis.js';
import { PUNE_METRO_EXITS, type AuditReportItem } from './src/data/stations.js';
import { getVideoDurationSeconds } from './src/data/video.js';

dotenv.config();
// A stray rejection inside a Google client library must not take the whole server down.
process.on('unhandledRejection', (error) => console.error('Unhandled rejection.', error));

const gcpProject = process.env.GOOGLE_CLOUD_PROJECT?.trim();
const app = express();
app.set('trust proxy', true); // Cloud Run sits behind Google's front end.
app.disable('x-powered-by');
app.use(express.json({ limit: '128kb' }));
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
const RATE_LIMIT_REQUESTS = 30; // per user per window, shared by upload, analyse, complaint and new reports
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

/* Profile: created on first sign-in, preferences follow the user across devices. */
app.post('/api/me', requireUser, route(async (request, response) => {
  const user = userOf(request);
  const ref = db!.collection('users').doc(user.uid);
  const snapshot = await ref.get();
  const now = new Date().toISOString();
  await ref.set({ name: user.name, email: user.email, picture: user.picture, lastSeenAt: now, ...(snapshot.exists ? {} : { createdAt: now, preferences: ['wheelchair'] }) }, { merge: true });
  const preferences = snapshot.exists ? snapshot.get('preferences') : ['wheelchair'];
  response.json({ preferences: Array.isArray(preferences) ? preferences : ['wheelchair'] });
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
  const mine = await db!.collection('reports').where('uid', '==', uid).get();
  const batch = db!.batch();
  mine.docs.forEach((doc) => batch.delete(doc.ref));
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
  status: 'Submitted' | 'Sent';
  recipient: 'PMC' | 'Maha Metro';
  walkabilityScore: number;
  summary: string;
  hazards: AuditReportItem['hazards'];
  lat: number;
  lng: number;
  hazardCount: number; // for the landing page's hazard total (Firestore sum aggregation)
  confirmedBy?: Record<string, string[]>;
  fixedBy?: Record<string, string[]>;
}

const FIXED_VOTES_NEEDED = 2; // a hazard is fixed when its reporter says so, or two other people do

function toClient(id: string, report: StoredReport, viewer: string): AuditReportItem & { mine: boolean; authorName: string } {
  const hazards = report.hazards ?? [];
  const fixedHazardIds = hazards
    .map((_, i) => report.fixedBy?.[i] ?? [])
    .flatMap((votes, i) => (votes.includes(report.uid) || votes.length >= FIXED_VOTES_NEEDED ? [`${id}-hazard-${i}`] : []));
  const status = hazards.length && fixedHazardIds.length === hazards.length ? 'Fixed' : fixedHazardIds.length ? 'In progress' : report.status;
  const { uid, confirmedBy, fixedBy, hazardCount: _count, ...rest } = report;
  return {
    ...rest,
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
  response.status(201).json({ report: toClient(ref.id, report, user.uid) });
}));

app.delete('/api/reports/:id', requireUser, route(async (request, response) => {
  const ref = db!.collection('reports').doc(request.params.id);
  const snapshot = await ref.get();
  if (!snapshot.exists || snapshot.get('uid') !== userOf(request).uid) return respondError(response, 404, 'NOT_FOUND', 'Report not found.');
  await ref.delete();
  response.json({ ok: true });
}));

// The reporter marks a report as sent after the complaint email goes out.
app.post('/api/reports/:id/sent', requireUser, route(async (request, response) => {
  const ref = db!.collection('reports').doc(request.params.id);
  const snapshot = await ref.get();
  if (!snapshot.exists || snapshot.get('uid') !== userOf(request).uid) return respondError(response, 404, 'NOT_FOUND', 'Report not found.');
  await ref.update({ status: 'Sent' });
  response.json({ ok: true });
}));

// "Still broken" / "It's fixed" — one vote per person per hazard.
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

/* ───────────── Gemini on Vertex AI + Cloud Storage ─────────────
 * On Cloud Run the service account authenticates automatically (ADC), so no API
 * key is stored anywhere and usage bills to the project's credits.
 * Locally: `gcloud auth application-default login` and set the same env vars. */
const gcpLocation = process.env.GOOGLE_CLOUD_LOCATION?.trim() || 'global';
const geminiModel = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash';
const videoBucket = process.env.VIDEO_BUCKET?.trim() ? new Storage().bucket(process.env.VIDEO_BUCKET.trim()) : null;
const genAI = gcpProject ? new GoogleGenAI({ vertexai: true, project: gcpProject, location: gcpLocation }) : null;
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

    const result = await genAI.models.generateContent({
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
          ],
        },
      ],
      config: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseJsonSchema: {
          type: 'object',
          properties: {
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
      parsedResult = JSON.parse(result.text ?? '');
    } catch {
      respondError(response, 502, 'INVALID_AI_RESPONSE', 'Gemini returned an unreadable response. Please retry.');
      return;
    }
    try {
      response.json({
        analysis: validateAnalysisResult(parsedResult, limit),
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
    const result = await genAI.models.generateContent({
      model: geminiModel,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Write a short, factual civic complaint in ${LANGUAGE_NAMES[language]} to ${recipient} about the pedestrian route at a Pune Metro exit, based only on this human-reviewed audit. Do not invent laws, reference numbers, names, measurements or hazards that are not listed.
Return JSON: subject (one line, under 15 words, names the station and exit), impact (one or two sentences: who is forced into danger and how), action (one sentence: the specific repair requested, with a 30-day timeline).
Audit: ${JSON.stringify({ station: report.stationName, exit: report.exitLabel, line: report.line, walkability: report.walkabilityScore, summary: report.summary, hazards: hazards.map((h: Record<string, unknown>) => ({ type: h.type, severity: h.severity, description: h.description, affects: h.affects })) })}`,
            },
          ],
        },
      ],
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
    const draft = JSON.parse(result.text ?? '') as Record<string, unknown>;
    const fields = ['subject', 'impact', 'action'] as const;
    if (!fields.every((key) => typeof draft[key] === 'string' && (draft[key] as string).trim() && (draft[key] as string).length <= 2000)) {
      respondError(response, 502, 'INVALID_AI_RESPONSE', 'The complaint draft was invalid.');
      return;
    }
    response.json({
      complaint: { subject: (draft.subject as string).trim(), impact: (draft.impact as string).trim(), action: (draft.action as string).trim() },
      notice: 'This is an editable draft and has not been submitted to any authority.',
    });
  } catch (error) {
    console.error('Gemini complaint drafting failed.', error);
    respondError(response, 502, 'COMPLAINT_GENERATION_FAILED', 'The complaint draft could not be generated.');
  }
});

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

app.listen(port, '0.0.0.0', () => {
  console.log(`Stroll API listening on port ${port}.`);
});
