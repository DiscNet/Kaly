import { readFileSync, writeFileSync } from 'node:fs';

const raw = process.env.KALY_API_BASE?.trim();
if (!raw) {
  console.log('KALY_API_BASE is unset; retaining the checked-in configuration (same-origin by default).');
} else {
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('KALY_API_BASE must be a public HTTPS origin without a path, credentials, query or fragment.');
  }
  const config = new URL('../docs/static/config.js', import.meta.url);
  readFileSync(config, 'utf8');
  writeFileSync(config, 'window.KALY_API_BASE = ' + JSON.stringify(url.origin) + ';\n');
  console.log('Kaly backend origin configured.');
}
