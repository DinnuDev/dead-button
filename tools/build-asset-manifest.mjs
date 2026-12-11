// Generates asset-manifest.json: the list of files the service worker caches, split into
// "core" (needed to boot and play Chapter 1) and "campaign" (later chapters). The version is a
// content hash, so any change produces a new cache and an update notice for players.
// Usage: node tools/build-asset-manifest.mjs
import { readdirSync, statSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';

const root = new URL('..', import.meta.url).pathname;
const walk = (dir) => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = ['index.html', 'manifest.json', ...['src', 'data', 'styles', 'vendor', 'assets'].flatMap((d) => walk(join(root, d)).map((p) => relative(root, p)))]
  .filter((f) => !f.endsWith('.md') && !f.includes('LICENSE')).sort();
const isCampaign = (f) => /(^|\/)ch(0[2-9]|10)\b/.test(f);
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(join(root, f)));
const version = hash.digest('hex').slice(0, 12);
const out = { version, core: ['./', ...files.filter((f) => !isCampaign(f))], campaign: files.filter(isCampaign) };
writeFileSync(join(root, 'asset-manifest.json'), JSON.stringify(out, null, 1));
console.log(`asset-manifest.json · v${version} · core ${out.core.length} · campaign ${out.campaign.length}`);
