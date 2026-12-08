export const PRACTICE_ATTEMPTS_BASE_KEY = 'mbot2_practice_attempts_v1';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function practiceAttemptsStorageKey(ownerId) {
  if (typeof ownerId !== 'string' || !uuidPattern.test(ownerId)) return null;
  return `${PRACTICE_ATTEMPTS_BASE_KEY}_${ownerId.toLowerCase()}`;
}

export function hasProgramEvidence(attempt) {
  if (!attempt || !Number.isInteger(attempt.programRuns) || attempt.programRuns < 1 || attempt.programRuns > 100) return false;
  if (!Array.isArray(attempt.programSnapshot) || attempt.programSnapshot.length < 1) return false;
  try {
    const serialized = JSON.stringify(attempt.programSnapshot);
    if (new TextEncoder().encode(serialized).byteLength > 100 * 1024) return false;
    const pending = JSON.parse(serialized);
    let count = 0;
    while (pending.length) {
      const block = pending.pop();
      count += 1;
      if (count > 100) return false;
      if (Array.isArray(block?.children)) {
        for (const child of block.children) pending.push(child);
      }
    }
    return count > 0;
  } catch {
    return false;
  }
}
