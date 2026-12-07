export const MAKEX_2026_DIVISIONS = [
  {
    id: 'starter-signal-rise',
    name: 'MakeX Starter — Signal Rise',
    rulesVersion: 'V1.2',
    sourceFile: 'English-2026-MakeX-Starter-Signal-Rise-Rules-Guide-V1.2.pdf',
    field: { widthMm: 2335, heightMm: 2335, label: '2335 × 2335 mm internal' },
    match: {
      durationSec: 240,
      phaseMode: 'switchable',
      label: '240 seconds total; teams request the automatic-to-manual switch'
    },
    robot: { maxLengthMm: 300, maxWidthMm: 300, maxHeightMm: 300 },
    setupAvailable: true
  },
  {
    id: 'spark-smart-terra',
    name: 'MakeX Spark — Smart Terra',
    rulesVersion: 'V1.0-2',
    sourceFile: 'English-2026-MakeX-Spark-Smart-Terra-Rules-Guide-V1.0-2.pdf',
    field: null,
    match: null,
    robot: null,
    setupAvailable: false,
    note: 'The supplied PDF is image-based. Arena dimensions, match timing, and robot limits still need visual verification before they can safely drive the simulator.'
  },
  {
    id: 'inspire-code-courier',
    name: 'MakeX Inspire — Code Courier',
    rulesVersion: 'V1.2',
    sourceFile: 'English-2026-MakeX-Inspire-Code-Courier-Rules-Guide-V1.2.pdf',
    field: { widthMm: 1170, heightMm: 1170, label: '1170 × 1170 mm internal (1200 × 1200 mm external frame)' },
    match: { durationSec: 150, phaseMode: 'single', label: '150-second single match' },
    robot: { maxLengthMm: 250, maxWidthMm: 250, maxHeightMm: 300 },
    setupAvailable: true
  },
  {
    id: 'challenge-storm-breaker',
    name: 'MakeX Challenge — Storm Breaker',
    rulesVersion: 'V1.1',
    sourceFile: 'English-2026-MakeX-Challenge-Storm-Breaker-Rules-Guide-V1.1.pdf',
    field: { widthMm: 4655, heightMm: 3055, label: '4655 × 3055 mm' },
    match: { durationSec: 280, phaseMode: 'single', label: '280-second match' },
    robot: null,
    setupAvailable: true,
    note: 'The field envelope and match length are from the guide; mission structures, robot limits, stage transitions, and official scoring are not modeled.'
  },
  {
    id: 'explorer-strategy-front',
    name: 'MakeX Explorer — Strategy Front',
    rulesVersion: 'V1.1',
    sourceFile: 'English-2026-Explorer-Strategy-Front-Rules-Guide-V1.1.pdf',
    field: { widthMm: 2400, heightMm: 2400, label: '2400 × 2400 mm' },
    match: { durationSec: 240, phaseMode: 'fixed', automaticSec: 30, manualSec: 210, label: '30-second automatic + 210-second manual stage' },
    robot: { maxLengthMm: 320, maxWidthMm: 320, maxHeightMm: 450 },
    setupAvailable: true
  }
];

export function getMakeX2026Division(id) {
  return MAKEX_2026_DIVISIONS.find(division => division.id === id) || MAKEX_2026_DIVISIONS[0];
}
