#!/usr/bin/env node
/**
 * Windows-safe production build.
 *
 * `next dev` holds Prisma client files under `.next/dev`; deleting `.next` while
 * it runs fails with EPERM, and force-stopping it can leave a corrupt dev
 * cache. Refuse to run while port 3000 is in use, clear `.next`, then build.
 */
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import net from 'node:net';

function portInUse(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: '127.0.0.1', port });
    const done = (value) => {
      socket.destroy();
      resolve(value);
    };
    socket.once('connect', () => done(true));
    socket.once('error', () => done(false));
    socket.setTimeout(700, () => done(false));
  });
}

const devRunning = await portInUse(3000);
if (devRunning) {
  console.error(
    'Port 3000 is in use. Stop `npm run dev` (and any other process on port 3000), then rerun `npm run build:clean`.'
  );
  process.exit(1);
}

try {
  rmSync('.next', { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
} catch (error) {
  console.error('Could not remove .next:', error instanceof Error ? error.message : error);
  process.exit(1);
}

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const result = spawnSync(npm, ['run', 'build'], { stdio: 'inherit', shell: true });
process.exit(result.status ?? 1);
