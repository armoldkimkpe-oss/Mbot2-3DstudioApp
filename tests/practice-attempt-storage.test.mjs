import test from 'node:test';
import assert from 'node:assert/strict';
import { hasProgramEvidence, PRACTICE_ATTEMPTS_BASE_KEY, practiceAttemptsStorageKey } from '../src/practice-attempt-storage.mjs';

test('practice runs use a separate browser key for each valid Supabase user', () => {
  const firstStudent = '8f850ea6-83b6-4dbb-9c97-8bb0c845381f';
  const secondStudent = '9a481d39-29b2-4a3c-b571-a3a7d49376f6';

  assert.equal(practiceAttemptsStorageKey(firstStudent), `${PRACTICE_ATTEMPTS_BASE_KEY}_${firstStudent}`);
  assert.notEqual(practiceAttemptsStorageKey(firstStudent), practiceAttemptsStorageKey(secondStudent));
});

test('practice run keys normalize UUID case and reject malformed owners', () => {
  const studentId = '8F850EA6-83B6-4DBB-9C97-8BB0C845381F';

  assert.equal(practiceAttemptsStorageKey(studentId), `${PRACTICE_ATTEMPTS_BASE_KEY}_${studentId.toLowerCase()}`);
  assert.equal(practiceAttemptsStorageKey('not-a-user-id'), null);
  assert.equal(practiceAttemptsStorageKey(null), null);
});

test('program evidence requires a saved block snapshot and a valid run count', () => {
  assert.equal(hasProgramEvidence({ programRuns: 1, programSnapshot: [{ type: 'move' }] }), true);
  assert.equal(hasProgramEvidence({ programRuns: 0, programSnapshot: [{ type: 'move' }] }), false);
  assert.equal(hasProgramEvidence({ programRuns: 1, programSnapshot: [] }), false);
  assert.equal(hasProgramEvidence({ programRuns: 1, programSnapshot: Array(101).fill({ type: 'move' }) }), false);
  assert.equal(hasProgramEvidence({ programRuns: 1, programSnapshot: [{ type: 'loop', children: Array(100).fill({ type: 'move' }) }] }), false);
  assert.equal(hasProgramEvidence({ programRuns: 101, programSnapshot: [{ type: 'move' }] }), false);
  assert.equal(hasProgramEvidence({ programRuns: 1, programSnapshot: [{ value: 'x'.repeat(101 * 1024) }] }), false);
  assert.equal(hasProgramEvidence(null), false);
});
