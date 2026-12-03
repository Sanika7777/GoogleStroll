import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import express, { type ErrorRequestHandler } from 'express';
import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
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
app.use(express.json({ limit: '128kb' }));
const port = Number(process.env.PORT ?? process.env.API_PORT ?? 3001);
const analysisRequests = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_REQUESTS = 5;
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

app.post('/api/complaints/generate', analysisRateLimit, async (request, response) => {
  const auditId = request.body?.auditId;
  if (
    typeof auditId !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      auditId,
    )
  ) {
    respondError(response, 400, 'INVALID_AUDIT_ID', 'A valid audit ID is required.');
    return;
  }

  const supabase = getSupabaseClient();
  if (!supabase) {
    respondError(
      response,
      503,
      'SUPABASE_NOT_CONFIGURED',
      'Complaint generation requires a saved audit in Supabase.',
    );
    return;
  }
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    respondError(
      response,
      503,
      'AI_NOT_CONFIGURED',
      'Complaint drafting is unavailable until the server AI service is configured.',
    );
    return;
  }

  try {
    const { data: audit, error } = await supabase
      .from('audits')
      .select(
        'id, station_name, exit_label, line, walkability_score, summary, lat, lng, recorded_at, hazards(type, severity, timestamp_sec, description, affects)',
      )
      .eq('id', auditId)
      .maybeSingle();

    if (error) {
      console.error('Could not load audit data for complaint drafting.');
      respondError(response, 502, 'AUDIT_LOOKUP_FAILED', 'The selected report could not be loaded.');
      return;
    }
    if (!audit) {
      respondError(response, 404, 'AUDIT_NOT_FOUND', 'The selected report was not found.');
      return;
    }

    const genAI = new GoogleGenAI({ apiKey });
    const result = await genAI.models.generateContent({
      model: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Draft a concise, factual civic complaint from this human-reviewed walkability report. Do not invent jurisdiction, official names, laws, reference numbers, evidence, complainant identity, or a claim that a complaint was submitted. Only describe the provided hazards. Return JSON with exactly subject, impact_summary, requested_action as strings. Report data: ${JSON.stringify(
                {
                  station: audit.station_name,
                  exit: audit.exit_label,
                  line: audit.line,
                  score: audit.walkability_score,
                  summary: audit.summary,
                  hazards: audit.hazards,
                },
              )}`,
            },
          ],
        },
      ],
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: {
          type: 'object',
          properties: {
            subject: { type: 'string' },
            impact_summary: { type: 'string' },
            requested_action: { type: 'string' },
          },
          required: ['subject', 'impact_summary', 'requested_action'],
        },
      },
    });

    let draft: unknown;
    try {
      draft = JSON.parse(result.text ?? '');
    } catch {
      respondError(
        response,
        502,
        'INVALID_AI_RESPONSE',
        'The complaint service returned an unreadable draft. Please retry.',
      );
      return;
    }

    if (!draft || typeof draft !== 'object') {
      respondError(response, 502, 'INVALID_AI_RESPONSE', 'The complaint draft was invalid.');
      return;
    }
    const fields = draft as Record<string, unknown>;
    if (
      typeof fields.subject !== 'string' ||
      typeof fields.impact_summary !== 'string' ||
      typeof fields.requested_action !== 'string' ||
      fields.subject.trim().length === 0 ||
      fields.subject.length > 300 ||
      fields.impact_summary.trim().length === 0 ||
      fields.impact_summary.length > 2000 ||
      fields.requested_action.trim().length === 0 ||
      fields.requested_action.length > 2000
    ) {
      respondError(response, 502, 'INVALID_AI_RESPONSE', 'The complaint draft was invalid.');
      return;
    }

    response.json({
      complaint: {
        subject: fields.subject.trim(),
        impact_summary: fields.impact_summary.trim(),
        requested_action: fields.requested_action.trim(),
      },
      audit: {
        stationName: audit.station_name,
        exitLabel: audit.exit_label,
        line: audit.line,
        lat: audit.lat,
        lng: audit.lng,
        recordedAt: audit.recorded_at,
        hazards: audit.hazards ?? [],
      },
      notice: 'This is an editable draft and has not been submitted to any authority.',
    });
  } catch {
    console.error('Gemini complaint drafting failed.');
    respondError(response, 502, 'COMPLAINT_GENERATION_FAILED', 'The complaint draft could not be generated.');
  }
});

app.post(
  '/api/analyse',
  analysisRateLimit,
  express.raw({ type: '*/*', limit: MAX_VIDEO_SIZE_BYTES }),
  async (request, response) => {
    const mimeType = request.header('content-type')?.split(';')[0].trim();
    const durationSeconds = Number(
      request.header('x-video-duration-seconds'),
    );

    if (
      !mimeType ||
      !ALLOWED_VIDEO_TYPES.includes(mimeType as (typeof ALLOWED_VIDEO_TYPES)[number])
    ) {
      response.status(415).json({
        error: {
          code: 'UNSUPPORTED_VIDEO_TYPE',
          message: 'Upload an MP4, MOV, or WebM video.',
        },
      });
      return;
    }

    if (!Buffer.isBuffer(request.body) || request.body.length === 0) {
      response.status(400).json({
        error: {
          code: 'EMPTY_VIDEO',
          message: 'Choose a video before starting analysis.',
        },
      });
      return;
    }

    if (
      request.body.length > MAX_VIDEO_SIZE_BYTES ||
      !isAllowedVideoSignature(request.body, mimeType)
    ) {
      response.status(400).json({
        error: {
          code: 'INVALID_VIDEO_FILE',
          message: 'The uploaded file is not a valid supported video or exceeds 50 MB.',
        },
      });
      return;
    }

    const actualDurationSeconds = getVideoDurationSeconds(request.body, mimeType);
    if (
      !actualDurationSeconds ||
      actualDurationSeconds > MAX_VIDEO_DURATION_SECONDS ||
      !Number.isFinite(durationSeconds) ||
      Math.abs(durationSeconds - actualDurationSeconds) > 0.5
    ) {
      response.status(400).json({
        error: {
          code: 'INVALID_VIDEO_DURATION',
          message:
            'Video duration could not be verified or exceeds the 30-second limit.',
        },
      });
      return;
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      response.status(503).json({
        error: {
          code: 'AI_NOT_CONFIGURED',
          message: 'Video analysis is unavailable until the server is configured.',
        },
      });
      return;
    }

    const fileExtension =
      mimeType === 'video/quicktime'
        ? '.mov'
        : mimeType === 'video/webm'
          ? '.webm'
          : '.mp4';
    let temporaryDirectory: string | undefined;
    let genAI: GoogleGenAI | undefined;
    let uploadedFileName: string | undefined;

    try {
      temporaryDirectory = await mkdtemp(
        path.join(tmpdir(), 'paulwaat-video-'),
      );
      const videoPath = path.join(temporaryDirectory, `upload${fileExtension}`);
      const analysisClient = new GoogleGenAI({ apiKey });
      genAI = analysisClient;
      await writeFile(videoPath, request.body);
      const uploadedFile = await analysisClient.files.upload({
        file: videoPath,
        config: { mimeType },
      });

      if (!uploadedFile.name || !uploadedFile.uri) {
        throw new Error('Video upload did not return a usable file reference.');
      }
      uploadedFileName = uploadedFile.name;

      let activeFile = uploadedFile;
      const processingDeadline = Date.now() + 120_000;
      while (activeFile.state === 'PROCESSING' && Date.now() < processingDeadline) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        activeFile = await analysisClient.files.get({ name: uploadedFile.name });
      }
      if (activeFile.state !== 'ACTIVE') {
        response.status(422).json({
          error: {
            code: 'VIDEO_PROCESSING_FAILED',
            message: 'The video could not be prepared for analysis. Try another video.',
          },
        });
        return;
      }

      const result = await analysisClient.models.generateContent({
        model: process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Analyze this real video of a pedestrian route near a Pune Metro exit. Do not infer hazards that are not visible. If it is not primarily a footpath or pedestrian-route video, return is_footpath_video false. Return JSON with exactly these fields: is_footpath_video (boolean), walkability_score (integer 0-100), summary (string), hazards (array of {type (short string), severity (integer 1-5), timestamp_sec (number from 0 to ${actualDurationSeconds}), description (string), affects (array containing only wheelchair, elderly, pram, visually_impaired)}). Use timestamps within the stated ${actualDurationSeconds}-second video. If no hazards are clearly visible, return an empty hazards array.`,
              },
              {
                fileData: {
                  fileUri: uploadedFile.uri,
                  mimeType,
                },
              },
            ],
          },
        ],
        config: {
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
                    timestamp_sec: { type: 'number', minimum: 0, maximum: actualDurationSeconds },
                    description: { type: 'string' },
                    affects: {
                      type: 'array',
                      items: {
                        type: 'string',
                        enum: ['wheelchair', 'elderly', 'pram', 'visually_impaired'],
                      },
                    },
                  },
                  required: ['type', 'severity', 'timestamp_sec', 'description', 'affects'],
                },
              },
            },
            required: ['is_footpath_video', 'walkability_score', 'summary', 'hazards'],
          },
        },
      });

      let parsed: unknown;
      try {
        parsed = JSON.parse(result.text ?? '');
      } catch {
        response.status(502).json({
          error: {
            code: 'INVALID_AI_RESPONSE',
            message: 'The analysis service returned an unreadable response. Please retry.',
          },
        });
        return;
      }

      try {
        response.json({
          analysis: validateAnalysisResult(parsed, actualDurationSeconds),
          verification_notice:
            'AI findings are suggestions and must be reviewed by a person.',
        });
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'The analysis service returned invalid findings.';
        const notFootpath = message.includes('not recognized as a footpath');
        response.status(notFootpath ? 422 : 502).json({
          error: {
            code: notFootpath ? 'NOT_A_FOOTPATH_VIDEO' : 'INVALID_AI_RESPONSE',
            message,
          },
        });
      }
    } catch {
      console.error('Gemini video analysis failed.');
      response.status(502).json({
        error: {
          code: 'ANALYSIS_FAILED',
          message: 'Video analysis failed. Please try again.',
        },
      });
    } finally {
      if (uploadedFileName && genAI) {
        try {
          await genAI.files.delete({ name: uploadedFileName });
        } catch {
          console.error('Could not remove temporary Gemini video.');
        }
      }
      if (temporaryDirectory) {
        try {
          await rm(temporaryDirectory, { recursive: true, force: true });
        } catch {
          console.error('Could not remove temporary video file.');
        }
      }
    }
  },
);

const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error?.type === 'entity.too.large') {
    respondError(response, 413, 'VIDEO_TOO_LARGE', 'Video files must be 50 MB or smaller.');
    return;
  }
  if (error instanceof multer.MulterError) {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message =
      error.code === 'LIMIT_FILE_SIZE'
        ? 'Video files must be 50 MB or smaller.'
        : 'The uploaded form contains invalid fields.';
    respondError(response, status, error.code, message);
    return;
  }

  console.error('API request failed.');
  respondError(response, 500, 'INTERNAL_ERROR', 'The request could not be completed.');
};

app.use(errorHandler);

app.listen(port, '0.0.0.0', () => {
  console.log(`Paulwaat API listening on port ${port}.`);
});
