import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('Starting FaceTrack Pro - Face Recognition Attendance System...');

// 1. Start backend server (with --watch for auto-restart on backend edits)
const serverEnv = { ...process.env };
if (serverEnv.NODE_ENV !== 'production' && !serverEnv.JWT_SECRET) {
  serverEnv.JWT_SECRET = randomBytes(32).toString('hex');
}
const serverProcess = spawn('node', ['--watch', 'server/src/index.js'], {
  stdio: 'inherit',
  shell: true,
  cwd: __dirname,
  env: serverEnv
});

// 2. Start Vite client dev server
const clientProcess = spawn('npm', ['--prefix', 'client', 'run', 'dev'], {
  stdio: 'inherit',
  shell: true,
  cwd: __dirname
});

const cleanup = () => {
  console.log('\nShutting down services...');
  serverProcess.kill();
  clientProcess.kill();
  process.exit();
};

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
