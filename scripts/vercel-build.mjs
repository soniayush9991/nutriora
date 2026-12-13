// Writes Vercel's Build Output (static app + one API function + the daily agent job) into .vercel/output.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { build } from 'esbuild';

const out = '.vercel/output', fn = `${out}/functions/api.func`;
execSync('npm run build', { stdio: 'inherit' });
rmSync(out, { recursive: true, force: true });
mkdirSync(fn, { recursive: true });
cpSync('dist', `${out}/static`, { recursive: true });
await build({ entryPoints: ['server/vercel.ts'], outfile: `${fn}/index.mjs`, bundle: true, platform: 'node', format: 'esm', target: 'node22', logLevel: 'warning' });
const json = (path, value) => writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
json(`${fn}/.vc-config.json`, { runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', shouldAddHelpers: false, supportsResponseStreaming: true, maxDuration: 60 });
json(`${out}/config.json`, {
  version: 3,
  routes: [
    { src: '/(.*)', headers: { 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'x-frame-options': 'DENY' }, continue: true },
    { src: '^/assets/(.*)$', headers: { 'cache-control': 'public, max-age=31536000, immutable' }, continue: true },
    { src: '^/api/(.*)$', dest: '/api?__path=$1' },
    { handle: 'filesystem' },
    { src: '/(.*)', dest: '/index.html' },
  ],
  crons: [{ path: '/api/cron/agent', schedule: '30 1 * * *' }], // 01:30 UTC = 7:00 in India
});
console.log('Vercel output written to .vercel/output');
