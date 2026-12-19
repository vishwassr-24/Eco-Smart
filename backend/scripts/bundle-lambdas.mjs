import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const entryPoints = [
  'src/handlers/dashboard.ts',
  'src/handlers/readings.ts',
  'src/handlers/alerts.ts',
  'src/handlers/locations.ts',
  'src/handlers/thresholds.ts',
].map((p) => path.join(rootDir, p));

await build({
  entryPoints,
  outdir: path.join(rootDir, 'dist/handlers'),
  bundle: true,
  minify: true,
  sourcemap: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  external: ['@aws-sdk/*'],
});

console.log('Successfully bundled all Lambda handlers to backend/dist/handlers');
