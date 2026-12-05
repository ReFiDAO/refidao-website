#!/usr/bin/env node
// scripts/check-nodes-links.mjs — refidao.com sends people to nodes.refidao.com (refi-dao-os spec
// docs/specs/2026-11-16-nodes-refidao-com-design.md C6). Run after `npm run build:main`; exits 1 listing each problem.
import { readFileSync, readdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const DIST = join(ROOT, 'dist');
const NODES = 'https://nodes.refidao.com/';
const OLD = ['/local-nodes', '/local-nodes.html', '/network', '/network.html', '/network-v1.html'];
// The old node pages themselves are never served once the forced redirects are in, so their own links don't count.
const RETIRED = new Set(['local-nodes.html', 'network.html', 'network-v1.html']);
const problems = [];

if (!existsSync(join(DIST, 'index.html'))) { console.error('dist/ is missing: run npm run build:main first'); process.exit(2); }

for (const file of readdirSync(DIST).filter(f => f.endsWith('.html') && !RETIRED.has(f))) {
  readFileSync(join(DIST, file), 'utf8').split('\n').forEach((line, i) => {
    if (/href="(?:\.{0,2}\/)?(?:local-nodes|network|network-v1)(?:\.html)?(?:#[^"]*)?"/.test(line)) problems.push(`dist/${file}:${i + 1}: link to the old nodes page`);
    if (/#node-/.test(line)) problems.push(`dist/${file}:${i + 1}: #node- anchor`);
  });
}

const home = readFileSync(join(DIST, 'index.html'), 'utf8');
// The 2024 map goes (image, pins, node data, node modal), but its stylesheet stays: it also sets the home page's
// tokens and cards, and C6 changes nothing else on the page.
home.split('\n').forEach((line, i) => {
  if (/refi-node-map/.test(line) && !/<link rel="stylesheet" href="\.\/refi-node-map\/style\.css">/.test(line)) problems.push(`dist/index.html:${i + 1}: refi-node-map map asset on the home page`);
});
if (!/<link rel="stylesheet" href="\.\/refi-node-map\/style\.css">/.test(home)) problems.push('dist/index.html: the refi-node-map stylesheet is gone (it styles the whole home page; keep it)');
if (/id="(?:mapPinsLanding|nodeModalLanding)"/.test(home)) problems.push('dist/index.html: the 2024 map pins or node modal are still there');
if (!home.includes(`href="${NODES}"`)) problems.push(`dist/index.html: no link to ${NODES}`);

// netlify.toml: a forced 301 from each old address, and no 200 rewrite left for them.
const toml = readFileSync(join(ROOT, 'netlify.toml'), 'utf8');
const rules = toml.split(/^\[\[redirects\]\]\s*$/m).slice(1).map(b => ({
  from: b.match(/from\s*=\s*"([^"]+)"/)?.[1], to: b.match(/to\s*=\s*"([^"]+)"/)?.[1],
  status: Number(b.match(/status\s*=\s*(\d+)/)?.[1]), force: /force\s*=\s*true/.test(b),
}));
for (const from of OLD) {
  const first = rules.find(r => r.from === from);
  if (!first) problems.push(`netlify.toml: no redirect from ${from}`);
  else if (first.to !== NODES || first.status !== 301 || !first.force) problems.push(`netlify.toml: ${from} must be a forced 301 to ${NODES} (found ${first.status} to ${first.to}${first.force ? ', forced' : ''})`);
  if (rules.some(r => r.from === from && r.status === 200)) problems.push(`netlify.toml: a 200 rewrite for ${from} is still there`);
}
// dist/_redirects is read before netlify.toml, so it must not rewrite them either.
const red = existsSync(join(DIST, '_redirects')) ? readFileSync(join(DIST, '_redirects'), 'utf8') : '';
red.split('\n').forEach((line, i) => {
  const [from, , status] = line.trim().split(/\s+/);
  if (OLD.includes(from) && !line.trim().startsWith('#') && status !== '301!') problems.push(`dist/_redirects:${i + 1}: ${line.trim()}`);
});

if (problems.length) { console.error(problems.join('\n')); console.error(`\n${problems.length} problem(s)`); process.exit(1); }
console.log('nodes links: ok (refidao.com sends Local Nodes to nodes.refidao.com)');
