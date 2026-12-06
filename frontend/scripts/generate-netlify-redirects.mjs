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

if (!existsSync(distDir)) {
  mkdirSync(distDir, { recursive: true });
}

const lines = ['# Auto-generated during Netlify build'];

if (rawBackendUrl) {
  const backendBase = normalizeBackendUrl(rawBackendUrl);
  lines.push(`/api/*  ${backendBase}/api/:splat  200!`);
  console.log(`Generated dist/_redirects proxying /api/* -> ${backendBase}/api/:splat`);
} else {
  console.warn(
    'WARN: RENDER_BACKEND_URL is not set; skipping /api/* proxy rewrite in dist/_redirects. Set RENDER_BACKEND_URL in Netlify Site configuration -> Environment variables and redeploy.'
  );
}

lines.push('/*      /index.html                200', '');
writeFileSync(resolve(distDir, '_redirects'), lines.join('\n'), 'utf8');
