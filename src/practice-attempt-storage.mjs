export const PRACTICE_ATTEMPTS_BASE_KEY = 'mbot2_practice_attempts_v1';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function practiceAttemptsStorageKey(ownerId) {
  if (typeof ownerId !== 'string' || !uuidPattern.test(ownerId)) return null;
  return `${PRACTICE_ATTEMPTS_BASE_KEY}_${ownerId.toLowerCase()}`;
}
