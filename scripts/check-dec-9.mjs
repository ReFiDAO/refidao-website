#!/usr/bin/env node
// scripts/check-dec-9.mjs — the Dec 9 patch on v1 (refi-dao-os docs/agent-plans/2026-11-12-refidao-website-v2-plan.md
// Task 9, lane L6). Run after `npm run build:main`; exits 1 listing each problem.
//
//   node scripts/check-dec-9.mjs                      # DOOR=house build, before the call
//   node scripts/check-dec-9.mjs --door off           # a build made with DOOR=off: no Sign in link anywhere
//   node scripts/check-dec-9.mjs --after-call         # a build made with BUILD_NOW after the call's end
//   node scripts/check-dec-9.mjs --after-survey       # a build made with BUILD_NOW after the survey's close
//   --dist <dir>  (default: dist/)
import { readFileSync, readdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const DIST = opt('--dist') || join(ROOT, 'dist');
const DOOR = opt('--door') || 'house';
const AFTER_CALL = args.includes('--after-call') || args.includes('--after-survey');
const AFTER_SURVEY = args.includes('--after-survey');

const SIGN_IN = 'https://steward.refidao.com/sign-in?return=https%3A%2F%2Fsteward.refidao.com%2F';
const LUMA = 'https://luma.com/qc0hv9de';
const SURVEY = 'https://tally.so/r/GeKZpj';
const CALL_UNTIL = '2026-12-09T18:00:00Z';
const SURVEY_UNTIL = '2026-12-16T23:59:59Z';
const BANNER_PAGES = ['index.html', 'join-the-network.html'];
// The old node pages are retired by L4's forced 301s once nodes-link-v2 lands; they still get the nav, so they count.
// Wallet-shaped strings inside app.gardens.fund links are community pool contracts (the ratified node agreement
// quotes one), not anyone's wallet; everything else that looks like a wallet fails.
const FLOW_PATHS = ['become-a-member', 'open-a-node', 'start-an-initiative', 'keep-your-node-active', 'covenant', 'local-node-agreement'];
const NOTION_ONBOARDING = /notion\.site\/(local-node-onboarding|Starting-a-ReFi-Network-Initiative)/;

const problems = [];
const fail = (m) => problems.push(m);
if (!existsSync(join(DIST, 'index.html'))) { console.error(`${DIST}/index.html is missing: run npm run build:main first`); process.exit(2); }

const pages = readdirSync(DIST).filter((f) => f.endsWith('.html') && f !== '404.html');
const count = (s, needle) => s.split(needle).length - 1;

for (const file of pages) {
  const html = readFileSync(join(DIST, file), 'utf8');
  const n = count(html, `href="${SIGN_IN}"`);
  // door: one in the desktop bar, one in the mobile menu
  if (DOOR === 'house' && n !== 2) fail(`${file}: door: ${n} Sign in links (want 2: bar + mobile menu)`);
  if (DOOR === 'off' && (n !== 0 || /steward\.refidao\.com\/sign-in/.test(html))) fail(`${file}: door off: a Sign in link is still there`);
  if (DOOR === 'house' && n === 2) {
    const actions = html.match(/<div class="nav__actions">([\s\S]*?)<\/div>/)?.[1] || '';
    const mobile = html.match(/<div class="mobile-menu__cta">([\s\S]*?)<\/div>/)?.[1] || '';
    if (!actions.includes(SIGN_IN)) fail(`${file}: door: not inside nav__actions`);
    if (!mobile.includes(SIGN_IN)) fail(`${file}: door: not inside mobile-menu__cta`);
    if (!/>Sign in<\/a>/.test(actions)) fail(`${file}: door: the label must be exactly "Sign in"`);
  }
  if (/\blog ?in\b/i.test(html.replace(/<[^>]+>/g, ' '))) fail(`${file}: copy: says "log in"/"login" (say "Sign in")`);
  if (/(?:href|src)="(?:\.\/|\.\.\/)(?:styles|assets|scripts)\//.test(html)) fail(`${file}: a relative asset path (breaks at a trailing-slash URL)`);
  if (!html.includes('<style>html, .cta-section, .join-inline { overflow-x: clip; }</style>')) fail(`${file}: phones: the root overflow clip is missing (the menu button goes off-screen)`);
  if (/podcast\.refidao\.com/.test(html)) fail(`${file}: podcast.refidao.com has not resolved since Aug 2026 (data/assets.yaml)`);
  if (NOTION_ONBOARDING.test(html)) fail(`${file}: a Notion onboarding guide link is still there`);
  if (/until:|<!-- \/until -->/.test(html)) fail(`${file}: an until marker leaked into dist`);
  if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z0-9.-]*[a-z]{2,}/.test(html.replace(/@(media|import|font-face|keyframes|supports)\b/g, ''))) fail(`${file}: public-only: an email address`);
  if (/0x[0-9a-fA-F]{40}/.test(html.replace(/https:\/\/app\.gardens\.fund\/[^"\s<]*/g, ""))) fail(`${file}: public-only: a wallet address`);
}

for (const file of BANNER_PAGES) {
  const html = readFileSync(join(DIST, file), 'utf8');
  const hasCall = html.includes(`href="${LUMA}"`);
  const hasSurvey = html.includes(`href="${SURVEY}"`);
  if (!AFTER_CALL && !hasCall) fail(`${file}: the Dec 9 call (Luma) link is missing`);
  if (AFTER_CALL && hasCall) fail(`${file}: the call block is still there after the call`);
  if (!AFTER_SURVEY && !hasSurvey) fail(`${file}: the survey link is missing`);
  if (AFTER_SURVEY && hasSurvey) fail(`${file}: the survey block is still there after it closed`);
  if (!AFTER_CALL && !html.includes(`data-until="${CALL_UNTIL}"`)) fail(`${file}: the call block has no data-until="${CALL_UNTIL}"`);
  if (!AFTER_SURVEY && !html.includes(`data-until="${SURVEY_UNTIL}"`)) fail(`${file}: the survey block has no data-until="${SURVEY_UNTIL}"`);
  if (!AFTER_SURVEY && !/document\.querySelectorAll\('\[data-until\]'\)/.test(html)) fail(`${file}: the inline script that hides past blocks is missing`);
  if (!html.includes('href="/become-a-member"')) fail(`${file}: no link to /become-a-member`);
}

// Every "Join" path goes to the flow pages, never to Notion (L2's Task 4 re-points).
const linksTo = (file, path) => readFileSync(join(DIST, file), 'utf8').includes(`href="/${path}"`);
for (const [file, path] of [
  ['index.html', 'open-a-node'], ['index.html', 'start-an-initiative'],
  ['join-the-network.html', 'open-a-node'], ['join-the-network.html', 'start-an-initiative'],
  ['initiatives.html', 'start-an-initiative'], ['local-nodes.html', 'open-a-node'],
  ['resources-hub.html', 'open-a-node'], ['resources-hub.html', 'start-an-initiative'],
  ['resources-hub.html', 'become-a-member'], ['resources-hub.html', 'keep-your-node-active'],
]) if (!linksTo(file, path)) fail(`${file}: no link to /${path}`);

// Redirects: the six clean URLs and the old onboarding addresses, in netlify.toml and in dist/_redirects
// (Netlify reads _redirects first).
const toml = readFileSync(join(ROOT, 'netlify.toml'), 'utf8');
const rules = toml.split(/^\[\[redirects\]\]\s*$/m).slice(1).map((b) => ({
  from: b.match(/from\s*=\s*"([^"]+)"/)?.[1], to: b.match(/to\s*=\s*"([^"]+)"/)?.[1], status: Number(b.match(/status\s*=\s*(\d+)/)?.[1]),
}));
const red = existsSync(join(DIST, '_redirects')) ? readFileSync(join(DIST, '_redirects'), 'utf8') : '';
const redRules = red.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((l) => { const [from, to, status] = l.split(/\s+/); return { from, to, status }; });
const want = [
  ...FLOW_PATHS.map((p) => [`/${p}`, `/${p}.html`, '200']),
  ['/resources-hub/onboarding/network-member', '/become-a-member', '302'],
  ['/resources-hub/onboarding/local-node', '/open-a-node', '302'],
  ['/resources-hub/onboarding/network-initiative', '/start-an-initiative', '302'],
  ['/resources-hub/onboarding', '/join-the-network', '302'],
];
for (const [from, to, status] of want) {
  const t = rules.find((r) => r.from === from);
  if (!t || t.to !== to || String(t.status) !== status) fail(`netlify.toml: want ${from} → ${to} ${status}, found ${t ? `${t.to} ${t.status}` : 'none'}`);
  const r = redRules.find((x) => x.from === from);
  if (!r || r.to !== to || r.status !== status) fail(`dist/_redirects: want ${from} ${to} ${status}, found ${r ? `${r.to} ${r.status}` : 'none'}`);
}
const vercel = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8'));
for (const p of FLOW_PATHS) if (!vercel.rewrites?.some((r) => r.source === `/${p}` && r.destination === `/${p}.html`)) fail(`vercel.json: no rewrite /${p}`);

if (problems.length) { console.error(problems.join('\n')); console.error(`\n${problems.length} problem(s)`); process.exit(1); }
console.log(`dec-9 patch: ok (${pages.length} pages, door ${DOOR}${AFTER_SURVEY ? ', after the survey' : AFTER_CALL ? ', after the call' : ''})`);
