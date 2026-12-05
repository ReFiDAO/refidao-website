#!/usr/bin/env node
// scripts/probe-dec-9.mjs <base URL> [--no-nodes] — probes a deployed refidao.com (a Netlify draft or production)
// after the Dec 9 patch: pages answer 200, the door, the call and the survey are on Home and Join, the flow pages and
// the old onboarding addresses resolve, and (unless --no-nodes) the old node pages 301 to nodes.refidao.com.
// Read-only: GET requests, no redirects followed. Exits 1 listing each problem.
const [base0, ...rest] = process.argv.slice(2);
if (!base0) { console.error('usage: node scripts/probe-dec-9.mjs <base URL> [--no-nodes]'); process.exit(2); }
const base = base0.replace(/\/+$/, '');
const NODES = !rest.includes('--no-nodes');
const SIGN_IN = 'https://steward.refidao.com/sign-in?return=https%3A%2F%2Fsteward.refidao.com%2F';
const problems = [];
const get = async (path) => {
  const r = await fetch(base + path, { redirect: 'manual', headers: { 'user-agent': 'refidao-probe' } });
  return { status: r.status, location: r.headers.get('location'), body: r.status === 200 ? await r.text() : '' };
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const path of ['/', '/about', '/media', '/initiatives', '/resources-hub', '/join-the-network',
  '/become-a-member', '/open-a-node', '/start-an-initiative', '/keep-your-node-active', '/covenant', '/local-node-agreement',
  '/become-a-member.html', '/covenant.html']) {
  const r = await get(path); await sleep(150);
  if (r.status !== 200) { problems.push(`${path}: ${r.status}`); continue; }
  const signIns = r.body.split(`href="${SIGN_IN}"`).length - 1;
  if (signIns !== 2) problems.push(`${path}: ${signIns} Sign in links (want 2)`);
  if (['/', '/join-the-network'].includes(path)) {
    if (!r.body.includes('https://luma.com/qc0hv9de')) problems.push(`${path}: no Dec 9 call link`);
    if (!r.body.includes('https://tally.so/r/GeKZpj')) problems.push(`${path}: no survey link`);
    if (!r.body.includes('href="/become-a-member"')) problems.push(`${path}: no /become-a-member link`);
  }
  if (/notion\.site\/(local-node-onboarding|Starting-a-ReFi-Network-Initiative)/.test(r.body)) problems.push(`${path}: a Notion onboarding link`);
}
for (const [from, to, code] of [
  ['/resources-hub/onboarding/network-member', '/become-a-member', 302],
  ['/resources-hub/onboarding/local-node', '/open-a-node', 302],
  ['/resources-hub/onboarding/network-initiative', '/start-an-initiative', 302],
  ['/resources-hub/onboarding', '/join-the-network', 302],
  ...(NODES ? [['/local-nodes', 'https://nodes.refidao.com/', 301], ['/network', 'https://nodes.refidao.com/', 301], ['/network.html', 'https://nodes.refidao.com/', 301]] : []),
]) {
  const r = await get(from); await sleep(150);
  const loc = r.location ? new URL(r.location, base + '/').href.replace(base, '') : null;
  if (r.status !== code || loc !== to) problems.push(`${from}: ${r.status} → ${loc} (want ${code} → ${to})`);
}
// Trailing-slash addresses: the page (after any redirect) answers 200 and its stylesheet resolves from there.
for (const path of ['/open-a-node/', '/become-a-member/', '/covenant/', '/about/', '/join-the-network/']) {
  const r = await fetch(base + path, { redirect: 'follow', headers: { 'user-agent': 'refidao-probe' } }); await sleep(150);
  if (r.status !== 200) { problems.push(`${path}: ${r.status} after redirects`); continue; }
  const css = (await r.text()).match(/<link rel="stylesheet" href="([^"]+)"/)?.[1];
  if (!css) { problems.push(`${path}: no stylesheet link`); continue; }
  const c = await fetch(new URL(css, r.url), { headers: { 'user-agent': 'refidao-probe' } }); await sleep(150);
  if (c.status !== 200) problems.push(`${path}: its stylesheet ${new URL(css, r.url).pathname} answers ${c.status}`);
}

if (problems.length) { console.error(problems.join('\n')); console.error(`\n${problems.length} problem(s) on ${base}`); process.exit(1); }
console.log(`probe ok: ${base}${NODES ? '' : ' (nodes redirects not checked)'}`);
