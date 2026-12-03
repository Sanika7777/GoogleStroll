import assert from 'node:assert/strict';
import test from 'node:test';
import { validateAnalysisResult } from '../src/data/analysis.js';
import { createMockAnalysis, mapReportsToHazards } from '../src/data/demo.js';
import { getVideoDurationSeconds } from '../src/data/video.js';

const validResult = {
  is_footpath_video: true,
  walkability_score: 54,
  summary: 'Broken paving is visible.',
  hazards: [
    {
      type: 'broken_paving',
      severity: 4,
      timestamp_sec: 11,
      description: 'Uneven and damaged pavement.',
      affects: ['wheelchair', 'elderly'],
    },
  ],
};

test('accepts a valid footpath analysis', () => {
  assert.deepEqual(validateAnalysisResult(validResult, 20), validResult);
});

test('rejects non-footpath videos', () => {
  assert.throws(
    () =>
      validateAnalysisResult(
        { ...validResult, is_footpath_video: false },
        20,
      ),
    /not recognized as a footpath/,
  );
});

test('rejects hazards outside the video duration and unsupported affected groups', () => {
  assert.throws(
    () =>
      validateAnalysisResult(
        {
          ...validResult,
          hazards: [{ ...validResult.hazards[0], timestamp_sec: 21 }],
        },
        20,
      ),
    /invalid hazard/,
  );
  assert.throws(
    () =>
      validateAnalysisResult(
        {
          ...validResult,
          hazards: [{ ...validResult.hazards[0], affects: ['everyone'] }],
        },
        20,
      ),
    /invalid hazard/,
  );
});

test('rejects scores and severities outside their allowed ranges', () => {
  assert.throws(
    () =>
      validateAnalysisResult({ ...validResult, walkability_score: 101 }, 20),
    /invalid walkability score/,
  );
  assert.throws(
    () =>
      validateAnalysisResult(
        {
          ...validResult,
          hazards: [{ ...validResult.hazards[0], severity: 6 }],
        },
        20,
      ),
    /invalid hazard/,
  );
});

test('creates clearly labeled demo findings within the selected video duration', () => {
  const analysis = createMockAnalysis(9);
  assert.match(analysis.summary, /Demo analysis only/);
  assert.ok(analysis.hazards.every((hazard) => hazard.timestamp_sec <= 9));
});

test('maps persisted report confirmations and fixed findings to map hazards', () => {
  const report = {
    id: 'audit-test',
    stationId: 'civil-court-exit-b',
    stationName: 'Civil Court',
    exitLabel: 'Exit B',
    line: 'Purple Line',
    focusAreas: [],
    notes: '',
    createdAt: '3 Dec 2026',
    status: 'In progress' as const,
    hazards: [
      {
        type: 'Broken paving',
        severity: 4,
        timestamp_sec: 8,
        description: 'Uneven route surface.',
        affects: ['wheelchair' as const],
        confirmations: 3,
      },
    ],
    fixedHazardIds: ['audit-test-hazard-0'],
    hazardConfirmations: { 'audit-test-hazard-0': 6 },
  };

  const [hazard] = mapReportsToHazards([report]);
  assert.equal(hazard.id, 'audit-test-hazard-0');
  assert.equal(hazard.confirmations, 6);
  assert.equal(hazard.isFixed, true);
  assert.equal(hazard.status, 'In progress');
});

test('reads actual MP4 duration from its movie header', () => {
  const fileType = Buffer.alloc(12);
  fileType.writeUInt32BE(fileType.length, 0);
  fileType.write('ftyp', 4, 'ascii');
  fileType.write('isom', 8, 'ascii');

  const movieHeader = Buffer.alloc(20);
  movieHeader.writeUInt32BE(1000, 12);
  movieHeader.writeUInt32BE(25000, 16);
  const movieHeaderBox = Buffer.alloc(8 + movieHeader.length);
  movieHeaderBox.writeUInt32BE(movieHeaderBox.length, 0);
  movieHeaderBox.write('mvhd', 4, 'ascii');
  movieHeader.copy(movieHeaderBox, 8);

  const movie = Buffer.alloc(8 + movieHeaderBox.length);
  movie.writeUInt32BE(movie.length, 0);
  movie.write('moov', 4, 'ascii');
  movieHeaderBox.copy(movie, 8);

  assert.equal(
    getVideoDurationSeconds(Buffer.concat([fileType, movie]), 'video/mp4'),
    25,
  );
  assert.equal(getVideoDurationSeconds(fileType, 'video/mp4'), undefined);

  const truncatedExtendedBox = Buffer.concat([
    fileType,
    Buffer.from([0, 0, 0, 1, 109, 111, 111, 118, 0, 0, 0, 0]),
  ]);
  assert.equal(
    getVideoDurationSeconds(truncatedExtendedBox, 'video/mp4'),
    undefined,
  );
});

test('reads actual WebM duration from its segment info', () => {
  const ebmlHeader = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x80]);
  const timecodeScale = Buffer.from([
    0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40,
  ]);
  const duration = Buffer.alloc(11);
  duration.set([0x44, 0x89, 0x88]);
  duration.writeDoubleBE(25_000, 3);
  const infoPayload = Buffer.concat([timecodeScale, duration]);
  const info = Buffer.concat([
    Buffer.from([0x15, 0x49, 0xa9, 0x66, 0x92]),
    infoPayload,
  ]);
  const segment = Buffer.concat([
    Buffer.from([0x18, 0x53, 0x80, 0x67, 0x97]),
    info,
  ]);

  assert.equal(
    getVideoDurationSeconds(
      Buffer.concat([ebmlHeader, segment]),
      'video/webm',
    ),
    25,
  );
});
