import assert from 'node:assert/strict';
import test from 'node:test';
import { alternativeExit, type StationAlert } from '../src/data/alerts.js';
import { PUNE_METRO_EXITS } from '../src/data/stations.js';

const alert = (exitId: string): StationAlert => ({
  id: exitId, exitId, stationName: '', exitLabel: '', kind: 'lift', note: '', createdAt: '', expiresAt: '', authorName: '', mine: false, stillOut: 0,
});

test('alternativeExit suggests a clear sibling exit only when this exit has an alert', () => {
  assert.equal(alternativeExit('civil-court-exit-a', [], PUNE_METRO_EXITS), undefined);
  assert.equal(alternativeExit('civil-court-exit-a', [alert('civil-court-exit-a')], PUNE_METRO_EXITS)?.id, 'civil-court-exit-b');
  // B also has a fault, so skip to C.
  assert.equal(alternativeExit('civil-court-exit-a', [alert('civil-court-exit-a'), alert('civil-court-exit-b')], PUNE_METRO_EXITS)?.id, 'civil-court-exit-c');
  // Single-exit station: nowhere else to send people.
  assert.equal(alternativeExit('vanaz-gate-2', [alert('vanaz-gate-2')], PUNE_METRO_EXITS), undefined);
});
