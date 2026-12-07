const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.resolve(root, 'classroom-dist');
const outputPrefix = `${root}${path.sep}`;

if (!output.startsWith(outputPrefix)) {
  throw new Error('Refusing to clean a build folder outside the project workspace.');
}

if (fs.existsSync(output)) fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(path.join(output, 'dist'), { recursive: true });
fs.copyFileSync(path.join(root, 'dist', 'output.css'), path.join(output, 'dist', 'output.css'));

for (const file of [
  'camera-phone.js',
  'camera-phone-sw.js',
  'camera-station.js',
  'pose-tracker-worker.js',
  'camera-phone.webmanifest',
  'camera-app-icon.svg'
]) {
  fs.copyFileSync(path.join(root, file), path.join(output, file));
}

fs.cpSync(path.join(root, 'moduleCad'), path.join(output, 'moduleCad'), { recursive: true });
