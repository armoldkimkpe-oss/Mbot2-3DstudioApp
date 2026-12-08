const { defineConfig } = require('vite');
const path = require('node:path');
const react = require('@vitejs/plugin-react').default;

const root = __dirname;

module.exports = defineConfig({
  plugins: [react()],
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
