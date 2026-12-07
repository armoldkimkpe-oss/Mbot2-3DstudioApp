const STORAGE_KEY = 'mbot2_competition_pack_drafts_v1';

export const PACK_SCHEMA_VERSION = 1;
export const PACK_DRAFT_STATUS = 'draft';
export const FIELD_OBJECT_KINDS = ['reference', 'barrier', 'scoring_zone', 'start_zone', 'prop'];

export function validateCompetitionPack(pack) {
  const errors = [];
  if (!pack || typeof pack !== 'object') return ['Competition pack must be an object.'];
  if (pack.schemaVersion !== PACK_SCHEMA_VERSION) errors.push('Unsupported pack schema version.');
  if (!pack.name?.trim()) errors.push('Add a competition or practice pack name.');
  if (!pack.season?.trim()) errors.push('Add the competition season or year.');
  if (!pack.field || !(Number(pack.field.widthMm) > 0) || !(Number(pack.field.depthMm) > 0)) {
    errors.push('Field width and depth must be greater than zero.');
  }
  if (Number(pack.matchDurationSec) <= 0) errors.push('Match duration must be greater than zero.');
  if (pack.rulesSourceUrl && !/^https?:\/\//i.test(pack.rulesSourceUrl)) {
    errors.push('Rules source must be an http or https URL.');
  }
  for (const [label, value] of Object.entries(pack.robotConstraints || {})) {
    if (label === 'notes') continue;
    if (value !== null && value !== '' && (!Number.isFinite(Number(value)) || Number(value) <= 0)) {
      errors.push(`${label} must be greater than zero.`);
    }
  }
  for (const [index, element] of (pack.field?.elements || []).entries()) {
    const values = ['x', 'y', 'width', 'depth'].map(key => Number(element[key]));
    if (element.kind !== undefined && !FIELD_OBJECT_KINDS.includes(element.kind)) {
      errors.push(`Field object ${index + 1} has an unsupported object type.`);
    }
    if (!element.name?.trim() || values.some(value => !Number.isFinite(value) || value < 0)) {
      errors.push(`Field object ${index + 1} needs a name and non-negative coordinates and dimensions.`);
      continue;
    }
    if (values[2] === 0 || values[3] === 0 || values[0] + values[2] > Number(pack.field.widthMm) || values[1] + values[3] > Number(pack.field.depthMm)) {
      errors.push(`Field object ${index + 1} must have positive dimensions and fit inside the ${pack.field.widthMm} × ${pack.field.depthMm} mm field.`);
    }
  }
  for (const [index, item] of (pack.scoring || []).entries()) {
    if (!item.action?.trim() || !Number.isFinite(Number(item.points)) || Number(item.points) < 0 || !['manual', 'zone'].includes(item.trigger)) {
      errors.push(`Scoring event ${index + 1} needs an action, non-negative points, and a manual or zone trigger.`);
    }
    const zoneName = String(item.zoneName || '').trim();
    if (zoneName && item.trigger !== 'zone') {
      errors.push(`Scoring event ${index + 1} can name a field zone only when its trigger is zone.`);
    } else if (zoneName) {
      const matches = (pack.field?.elements || []).filter(element =>
        element.kind === 'scoring_zone' && String(element.name || '').trim().toLowerCase() === zoneName.toLowerCase());
      if (matches.length !== 1) {
        errors.push(`Scoring event ${index + 1} must name exactly one field object typed as Scoring zone.`);
      }
    }
  }
  return errors;
}

export function readCompetitionPackDrafts() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter(pack => pack?.schemaVersion === PACK_SCHEMA_VERSION) : [];
  } catch {
    return [];
  }
}

export function buildCompetitionPackRevision(pack, previous = null) {
  const savedAt = new Date().toISOString();
  const changedFields = previous
    ? ['name', 'season', 'region', 'rulesSourceUrl', 'field', 'matchDurationSec', 'rules', 'scoring', 'robotConstraints', 'simulationCoverage']
      .filter(key => JSON.stringify(previous[key]) !== JSON.stringify(pack[key]))
    : ['name', 'season', 'region', 'rulesSourceUrl', 'field', 'matchDurationSec', 'rules', 'scoring', 'robotConstraints', 'simulationCoverage'];
  const revision = (previous?.revision || 0) + 1;
  return {
    ...pack,
    createdAt: previous?.createdAt || pack.createdAt || savedAt,
    updatedAt: savedAt,
    revision,
    changeHistory: [...(previous?.changeHistory || []), {
      revision,
      action: previous ? 'updated' : 'created',
      savedAt,
      changedFields
    }].slice(-25)
  };
}

export function saveCompetitionPackDraft(pack) {
  const errors = validateCompetitionPack(pack);
  if (errors.length) return { errors };
  const drafts = readCompetitionPackDrafts();
  const existingIndex = drafts.findIndex(item => item.id === pack.id);
  const previous = existingIndex >= 0 ? drafts[existingIndex] : null;
  const savedPack = buildCompetitionPackRevision(pack, previous);
  if (existingIndex >= 0) drafts[existingIndex] = savedPack;
  else drafts.unshift(savedPack);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts));
    return { errors: [], drafts, pack: savedPack };
  } catch {
    return { errors: ['Could not save this draft in this browser.'] };
  }
}

export function deleteCompetitionPackDraft(id) {
  const drafts = readCompetitionPackDrafts().filter(pack => pack.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts));
    return { errors: [], drafts };
  } catch {
    return { errors: ['Could not update local drafts in this browser.'] };
  }
}
