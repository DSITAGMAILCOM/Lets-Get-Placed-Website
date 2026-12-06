import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const frontendRoot = resolve(__dirname, '..');
const distDir = resolve(frontendRoot, 'dist');

const rawBackendUrl = (
  process.env.RENDER_BACKEND_URL ||
  process.env.BACKEND_URL ||
  process.env.VITE_API_BASE_URL ||
  ''
).trim();

const normalizeBackendUrl = (url) => {
  const withScheme = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  const parsed = new URL(withScheme);
  return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
};

if (!rawBackendUrl) {
  if (process.env.NETLIFY === 'true') {
    console.error(
      'ERROR: Missing RENDER_BACKEND_URL environment variable in Netlify.\n' +
        'Add RENDER_BACKEND_URL = https://<your-render-service>.onrender.com under Netlify Site configuration -> Environment variables, then redeploy.'
    );
    process.exit(1);
  }
  console.warn(
    'Skipping _redirects API proxy rule (set RENDER_BACKEND_URL to generate Netlify /api/* proxy).'
  );
  process.exit(0);
}

const backendBase = normalizeBackendUrl(rawBackendUrl);

if (!existsSync(distDir)) {
  mkdirSync(distDir, { recursive: true });
}

const redirectsContent = [
  `# Auto-generated during Netlify build`,
  `/api/*  ${backendBase}/api/:splat  200!`,
  `/*      /index.html                200`,
  '',
].join('\n');

writeFileSync(resolve(distDir, '_redirects'), redirectsContent, 'utf8');
console.log(`Generated dist/_redirects proxying /api/* -> ${backendBase}/api/:splat`);
