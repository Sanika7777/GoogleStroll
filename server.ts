import { GoogleGenAI } from '@google/genai';
import { Storage } from '@google-cloud/storage';
import dotenv from 'dotenv';
import express, { type ErrorRequestHandler } from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALLOWED_VIDEO_TYPES,
  MAX_VIDEO_DURATION_SECONDS,
  MAX_VIDEO_SIZE_BYTES,
  validateAnalysisResult,
} from './src/data/analysis.js';
import { getVideoDurationSeconds } from './src/data/video.js';
import { PUNE_METRO_EXITS } from './src/data/stations.js';
import { getSupabaseClient } from './src/server/supabase.js';

dotenv.config();

const app = express();
app.set('trust proxy', true); // Cloud Run sits behind Google's front end; use the real client IP for rate limits.
app.disable('x-powered-by');
app.use(express.json({ limit: '128kb' }));
app.use((_request, response, next) => {
  response.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=(self)');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
const port = Number(process.env.PORT ?? process.env.API_PORT ?? 3001);
const analysisRequests = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_REQUESTS = 30; // per IP per window, shared by upload + analyse + complaint calls
const auditUploads = multer({
  storage: multer.diskStorage({
    destination: tmpdir(),
    filename: (_request, _file, callback) =>
      callback(null, `${randomUUID()}.upload`),
  }),
  limits: { fileSize: MAX_VIDEO_SIZE_BYTES, files: 1, fields: 12, fieldSize: 128 * 1024 },
});

function respondError(
  response: express.Response,
  status: number,
  code: string,
  message: string,
) {
  response.status(status).json({ error: { code, message } });
}

async function removeTemporaryFile(filePath: string) {
  try {
    await rm(filePath, { force: true });
  } catch {
    console.error('Could not remove temporary upload.');
  }
}

async function removeStoredVideo(
  supabase: NonNullable<ReturnType<typeof getSupabaseClient>>,
  videoPath: string,
) {
  const { error } = await supabase.storage.from('videos').remove([videoPath]);
  if (error) console.error('Could not remove an incomplete audit video.');
}

function isAllowedVideoSignature(buffer: Buffer, mimeType: string): boolean {
  if (mimeType === 'video/webm') {
    return buffer.length >= 4 && buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]));
  }

  return (
    (mimeType === 'video/mp4' || mimeType === 'video/quicktime') &&
    buffer.length >= 12 &&
    buffer.toString('ascii', 4, 8) === 'ftyp'
  );
}

function analysisRateLimit(
  request: express.Request,
  response: express.Response,
  next: express.NextFunction,
) {
  const now = Date.now();
  const clientKey = request.ip ?? request.socket.remoteAddress ?? 'unknown';
  const recentRequests = (analysisRequests.get(clientKey) ?? []).filter(
    (timestamp) => now - timestamp < RATE_LIMIT_WINDOW_MS,
  );

  if (recentRequests.length >= RATE_LIMIT_REQUESTS) {
    response.status(429).json({
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many analysis requests. Please try again later.',
      },
    });
    return;
  }

  recentRequests.push(now);
  analysisRequests.set(clientKey, recentRequests);
  next();
}

app.get('/api/health', (_request, response) => {
  response.json({
    status: 'ok',
    supabaseConfigured: Boolean(getSupabaseClient()),
  });
});

app.get('/api/stations', async (_request, response) => {
  const supabase = getSupabaseClient();
  if (!supabase) {
    response.json({ stations: PUNE_METRO_EXITS, source: 'fallback' });
    return;
  }

  const { data, error } = await supabase
    .from('stations')
    .select('id, name, exit_label, line, neighborhood, lat, lng')
    .order('name');

  if (error || !data) {
    console.error('Could not load station records from Supabase.');
    response.json({ stations: PUNE_METRO_EXITS, source: 'fallback' });
    return;
  }

  response.json({
    stations: data.map((station) => ({
      id: station.id,
      stationName: station.name,
      exitLabel: station.exit_label,
      line: station.line,
      neighborhood: station.neighborhood ?? '',
      lat: station.lat,
      lng: station.lng,
    })),
    source: 'database',
  });
});

app.get('/api/audits', async (_request, response) => {
  const supabase = getSupabaseClient();
  if (!supabase) {
    respondError(
      response,
      503,
      'SUPABASE_NOT_CONFIGURED',
      'Audit storage is unavailable until Supabase is configured on the server.',
    );
    return;
  }

  const { data, error } = await supabase
    .from('audits')
    .select(
      'id, station_id, station_name, exit_label, line, lat, lng, walkability_score, summary, focus_areas, recorded_at, created_at, status, hazards(id, type, severity, timestamp_sec, description, affects, confirmations, status, created_at)',
    )
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) {
    console.error('Could not load audit records from Supabase.');
    respondError(response, 502, 'AUDITS_UNAVAILABLE', 'Reports could not be loaded.');
    return;
  }

  response.json({ audits: data ?? [] });
});

app.get('/api/hazards', async (_request, response) => {
  const supabase = getSupabaseClient();
  if (!supabase) {
    respondError(
      response,
      503,
      'SUPABASE_NOT_CONFIGURED',
      'Hazard data is unavailable until Supabase is configured on the server.',
    );
    return;
  }

  const { data, error } = await supabase
    .from('hazards')
    .select(
      'id, audit_id, type, severity, timestamp_sec, description, affects, lat, lng, confirmations, status, created_at, audit:audits(station_id, station_name, exit_label, line, created_at)',
    )
    .order('created_at', { ascending: false })
    .limit(500);

  if (error) {
    console.error('Could not load hazard records from Supabase.');
    respondError(response, 502, 'HAZARDS_UNAVAILABLE', 'Hazards could not be loaded.');
    return;
  }

  response.json({ hazards: data ?? [] });
});

app.post(
  '/api/audits',
  analysisRateLimit,
  auditUploads.single('video'),
  async (request, response) => {
    const upload = request.file;
    if (!upload) {
      respondError(response, 400, 'VIDEO_REQUIRED', 'Attach a video to submit the audit.');
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      await removeTemporaryFile(upload.path);
      respondError(
        response,
        503,
        'SUPABASE_NOT_CONFIGURED',
        'Audit storage is unavailable until Supabase is configured on the server.',
      );
      return;
    }

    let uploadedVideoPath: string | undefined;
    try {
      const fileBuffer = await readFile(upload.path);
      const mimeType = upload.mimetype;
      if (
        !ALLOWED_VIDEO_TYPES.includes(
          mimeType as (typeof ALLOWED_VIDEO_TYPES)[number],
        ) ||
        !isAllowedVideoSignature(fileBuffer, mimeType)
      ) {
        respondError(
          response,
          400,
          'INVALID_VIDEO_FILE',
          'The uploaded file is not a valid MP4, MOV, or WebM video.',
        );
        return;
      }

      const durationSeconds = getVideoDurationSeconds(fileBuffer, mimeType);
      if (
        !durationSeconds ||
        durationSeconds > MAX_VIDEO_DURATION_SECONDS
      ) {
        respondError(
          response,
          400,
          'INVALID_VIDEO_DURATION',
          'Video duration could not be verified or exceeds the 30-second limit.',
        );
        return;
      }

      let findings: ReturnType<typeof validateAnalysisResult>;
      try {
        const analysis = JSON.parse(request.body.analysis ?? '');
        findings = validateAnalysisResult(analysis, durationSeconds);
      } catch {
        respondError(
          response,
          400,
          'INVALID_ANALYSIS',
          'Reviewed findings are missing or invalid.',
        );
        return;
      }

      let focusAreas: unknown;
      try {
        focusAreas = JSON.parse(request.body.focusAreas ?? '[]');
      } catch {
        respondError(response, 400, 'INVALID_FOCUS_AREAS', 'Audit focus areas are invalid.');
        return;
      }
      if (
        !Array.isArray(focusAreas) ||
        focusAreas.length > 20 ||
        !focusAreas.every(
          (area) => typeof area === 'string' && area.length <= 100,
        )
      ) {
        respondError(response, 400, 'INVALID_FOCUS_AREAS', 'Audit focus areas are invalid.');
        return;
      }

      const stationId =
        typeof request.body.stationId === 'string' &&
        request.body.stationId.length > 0
          ? request.body.stationId
          : null;
      const stationName =
        typeof request.body.stationName === 'string'
          ? request.body.stationName.trim()
          : '';
      const exitLabel =
        typeof request.body.exitLabel === 'string'
          ? request.body.exitLabel.trim()
          : '';
      const line =
        typeof request.body.line === 'string' ? request.body.line.trim() : '';
      const notes =
        typeof request.body.notes === 'string' ? request.body.notes.trim() : '';
      const lat =
        request.body.lat === undefined || request.body.lat === ''
          ? null
          : Number(request.body.lat);
      const lng =
        request.body.lng === undefined || request.body.lng === ''
          ? null
          : Number(request.body.lng);

      if (
        !stationName ||
        stationName.length > 150 ||
        !exitLabel ||
        exitLabel.length > 200 ||
        !line ||
        line.length > 80 ||
        notes.length > 2000 ||
        (lat !== null && (!Number.isFinite(lat) || lat < -90 || lat > 90)) ||
        (lng !== null && (!Number.isFinite(lng) || lng < -180 || lng > 180)) ||
        (lat === null) !== (lng === null)
      ) {
        respondError(response, 400, 'INVALID_AUDIT', 'Audit details are invalid.');
        return;
      }

      const extension =
        mimeType === 'video/quicktime'
          ? 'mov'
          : mimeType === 'video/webm'
            ? 'webm'
            : 'mp4';
      const videoPath = `${randomUUID()}/video.${extension}`;
      const { error: storageError } = await supabase.storage
        .from('videos')
        .upload(videoPath, fileBuffer, {
          contentType: mimeType,
          upsert: false,
        });

      if (storageError) {
        console.error('Could not store audit video in Supabase Storage.');
        respondError(response, 502, 'VIDEO_STORAGE_FAILED', 'The video could not be saved.');
        return;
      }
      uploadedVideoPath = videoPath;

      let linkedStationId: string | null = null;
      if (stationId) {
        const { data: station, error: stationError } = await supabase
          .from('stations')
          .select('id')
          .eq('id', stationId)
          .maybeSingle();
        if (stationError) {
          await removeStoredVideo(supabase, videoPath);
          uploadedVideoPath = undefined;
          console.error('Could not verify the selected station.');
          respondError(response, 502, 'STATION_LOOKUP_FAILED', 'The station could not be verified.');
          return;
        }
        linkedStationId = station?.id ?? null;
      }

      const { data: audit, error: auditError } = await supabase
        .from('audits')
        .insert({
          station_id: linkedStationId,
          station_name: stationName,
          exit_label: exitLabel,
          line,
          video_path: videoPath,
          lat,
          lng,
          walkability_score: findings.walkability_score,
          summary: findings.summary,
          focus_areas: focusAreas,
          notes,
          status: 'Draft',
        })
        .select('id, created_at, recorded_at, lat, lng')
        .single();

      if (auditError || !audit) {
        await removeStoredVideo(supabase, videoPath);
        uploadedVideoPath = undefined;
        console.error('Could not save audit metadata to Supabase.');
        respondError(response, 502, 'AUDIT_SAVE_FAILED', 'The report could not be saved.');
        return;
      }

      const hazards = findings.hazards.map((hazard) => ({
        audit_id: audit.id,
        type: hazard.type,
        severity: hazard.severity,
        timestamp_sec: hazard.timestamp_sec,
        description: hazard.description,
        affects: hazard.affects,
        lat,
        lng,
      }));

      if (hazards.length > 0) {
        const { error: hazardError } = await supabase
          .from('hazards')
          .insert(hazards);
        if (hazardError) {
          const { error: rollbackError } = await supabase
            .from('audits')
            .delete()
            .eq('id', audit.id);
          if (rollbackError) console.error('Could not roll back incomplete audit metadata.');
          await removeStoredVideo(supabase, videoPath);
          uploadedVideoPath = undefined;
          console.error('Could not save audit hazards to Supabase.');
          respondError(response, 502, 'HAZARD_SAVE_FAILED', 'The findings could not be saved.');
          return;
        }
      }

      uploadedVideoPath = undefined;
      response.status(201).json({
        audit: {
          ...audit,
          station_id: linkedStationId,
          station_name: stationName,
          exit_label: exitLabel,
          line,
          walkability_score: findings.walkability_score,
          summary: findings.summary,
          focus_areas: focusAreas,
          notes,
          status: 'Draft',
          hazards,
        },
      });
    } catch {
      if (uploadedVideoPath) await removeStoredVideo(supabase, uploadedVideoPath);
      console.error('Could not process audit submission.');
      respondError(response, 500, 'AUDIT_SUBMISSION_FAILED', 'The report could not be saved.');
    } finally {
      await removeTemporaryFile(upload.path);
    }
  },
);

/* ───────────── Gemini on Vertex AI + Cloud Storage ─────────────
 * On Cloud Run the service account authenticates automatically (ADC), so no API
 * key is stored anywhere and usage bills to the project's credits.
 * Locally: `gcloud auth application-default login` and set the same env vars. */
const gcpProject = process.env.GOOGLE_CLOUD_PROJECT?.trim();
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
  });
});

// Step 1: hand the browser a short-lived signed URL so the video goes straight to
// Cloud Storage (Cloud Run caps request bodies at 32 MB).
app.post('/api/uploads', analysisRateLimit, async (request, response) => {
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
app.post('/api/analyse', analysisRateLimit, async (request, response) => {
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

app.post('/api/complaints/generate', analysisRateLimit, async (request, response) => {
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
  if (error instanceof multer.MulterError) {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message =
      error.code === 'LIMIT_FILE_SIZE'
        ? `Video files must be ${MAX_VIDEO_SIZE_BYTES / 1048576} MB or smaller.`
        : 'The uploaded form contains invalid fields.';
    respondError(response, status, error.code, message);
    return;
  }

  console.error('API request failed.');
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
  console.log(`Paulwaat API listening on port ${port}.`);
});
