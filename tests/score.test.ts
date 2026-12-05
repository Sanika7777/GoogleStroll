import assert from 'node:assert/strict';
import test from 'node:test';
import { STATION_FACTS, baseline, exitScore } from '../src/data/score.js';
import { METRO_STATIONS, PUNE_METRO_EXITS, type AuditReportItem } from '../src/data/stations.js';

const now = new Date('2026-12-05T10:00:00Z');
const exit = (id: string) => PUNE_METRO_EXITS.find((e) => e.id === id)!;

test('every station has public facts, so no exit silently lacks a baseline', () => {
  for (const s of METRO_STATIONS) assert.ok(STATION_FACTS[s.name], `missing facts for ${s.name}`);
});

test('baseline: new stations start high, underground hubs lower, unopened stations unscored', () => {
  assert.equal(baseline(exit('vanaz-gate-2'), now).score, 92); // Maha Metro, elevated, 2022
  assert.equal(baseline(exit('aundh-main'), now).score, 90); // Pink Line, opened Nov 2026
  assert.equal(baseline(exit('swargate-gate-b'), now).score, 84); // underground + bus terminal
  assert.equal(baseline(exit('range-hills-main'), now).score, null);
});

test('hazards pull the score down, fixes and expired alerts bring it back', () => {
  const report: AuditReportItem = {
    id: 'r1', stationId: 'vanaz-gate-2', stationName: 'Vanaz', exitLabel: 'Gate 2', line: 'Aqua Line', focusAreas: [], notes: '',
    createdAt: '2026-12-01T00:00:00Z', status: 'Sent',
    hazards: [
      { type: 'Broken slab', severity: 4, timestamp_sec: 3, description: '', affects: ['wheelchair'], confirmations: 2 },
      { type: 'Parked bikes', severity: 3, timestamp_sec: 9, description: '', affects: ['pram'], confirmations: 0 },
    ],
  };
  const v = exit('vanaz-gate-2');
  // 92 - (12 + 9) hazards - 8 confirmations (2 x sev 4) - 8 lift alert = 55
  assert.equal(exitScore(v, [report], [{ exitId: 'vanaz-gate-2', kind: 'lift' }], now).score, 55);
  const fixedOne = { ...report, fixedHazardIds: ['r1-hazard-0'] };
  assert.equal(exitScore(v, [fixedOne], [], now).score, 83);
  const allFixed = { ...report, fixedHazardIds: ['r1-hazard-0', 'r1-hazard-1'] };
  assert.equal(exitScore(v, [allFixed], [], now).score, 92);
});
