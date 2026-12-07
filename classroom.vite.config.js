const { defineConfig } = require('vite');
const path = require('node:path');

const root = __dirname;

module.exports = defineConfig({
  publicDir: false,
  build: {
    outDir: 'classroom-dist',
    emptyOutDir: false,
    rollupOptions: {
      input: {
        simulator: path.resolve(root, 'index.html'),
        advancedSimulator: path.resolve(root, 'upgrade2.html'),
        classroom: path.resolve(root, 'classroom-workspace.html'),
        student: path.resolve(root, 'student.html'),
        cameraStation: path.resolve(root, 'camera-station.html'),
        cameraPhone: path.resolve(root, 'camera-phone.html')
      }
    }
  }
});
