const { readFileSync } = require('node:fs');
const { spawnSync } = require('node:child_process');
const { resolve } = require('node:path');

const root = resolve(__dirname, '..');
const sourceFiles = [
  ['classroom-workspace.js', true],
  ['src/simulator-auth.js', true],
  ['src/practice-attempt-storage.mjs', true],
  ['camera-phone.js', false],
  ['camera-station.js', false],
  ['camera-phone-sw.js', false],
  ['pose-tracker-worker.js', false],
  ['makex-2026.js', true]
];

function checkSource(source, filename, isModule) {
  const args = ['--check'];
  if (isModule) args.push('--input-type=module');
  const result = spawnSync(process.execPath, args, { input: source, encoding: 'utf8' });
  if (result.status !== 0) {
    process.stderr.write(`${filename}:\n${result.stderr || result.stdout}`);
    process.exitCode = 1;
  }
}

for (const [filename, isModule] of sourceFiles) {
  checkSource(readFileSync(resolve(root, filename), 'utf8'), filename, isModule);
}

for (const filename of ['index.html', 'upgrade2.html']) {
  const html = readFileSync(resolve(root, filename), 'utf8');
  const scripts = html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi);
  let inlineCount = 0;
  for (const [, attributes, source] of scripts) {
    if (/\bsrc\s*=/.test(attributes) || !source.trim()) continue;
    inlineCount += 1;
    checkSource(source, `${filename} inline script ${inlineCount}`, /\btype\s*=\s*["']module["']/i.test(attributes));
  }
}

if (!process.exitCode) process.stdout.write('Source syntax checks passed.\n');
