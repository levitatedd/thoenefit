// Records an agent validation for movement guides (#305), or reports which
// guides have one for their current version:
//
//   node docs/guides/validate.mjs --status
//   node docs/guides/validate.mjs --checks "What was compared" barbell-row pendlay-row
//
// A validation says an agent (Claude) looked at the rendered sheet and the
// in-between frames, and compared the poses with the written cue and the
// references in the guide file. It is stored in web/guides/validations.json
// against the guide's revision, worked out exactly as the server does
// (GuideReviews::guides()), so any change to the guide file or its rendered
// artwork leaves the validation behind and the guide goes back to the admin's
// queue. Run docs/guides/render-previews.mjs first so renders.json is current.
//
// Only record a validation after actually inspecting the guide. It is never a
// human decision and never names a person.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../../', import.meta.url);
const dir = new URL('web/guides/', root);
const BY = 'Claude (agent)';
const DEFAULT_CHECKS = 'Rendered sheet and in-between frames inspected; setup, grip, contacts, range and path compared with the written cue and the references; descriptions agree with the cue.';

/** The guide's revision, as GuideReviews::guides() computes it. */
export function revisionOf(slug, file, art = readJson(new URL('renders.json', dir), {})) {
  const raw = readFileSync(new URL(file, dir));
  const render = art.renders?.[slug];
  const h = createHash('sha256');
  if (typeof render === 'string' && render !== art.legacy?.[slug]) h.update(render).update('\0');
  return h.update(raw).digest('hex').slice(0, 12);
}

function readJson(url, fallback) {
  return existsSync(url) ? JSON.parse(readFileSync(url, 'utf8')) : fallback;
}

export function status() {
  const index = readJson(new URL('index.json', dir), { guides: {} }).guides;
  const v = readJson(new URL('validations.json', dir), { guides: {} }).guides;
  const out = { validated: [], stale: [], missing: [] };
  for (const [slug, file] of Object.entries(index)) {
    const rec = v[slug];
    if (!rec) out.missing.push(slug);
    else if (rec.revision === revisionOf(slug, file)) out.validated.push(slug);
    else out.stale.push(slug);
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  if (args[0] === '--status') {
    const s = status();
    console.log(`Agent-validated at the current version: ${s.validated.length}`);
    console.log(`Validated earlier, changed since: ${s.stale.length}${s.stale.length ? ` (${s.stale.join(', ')})` : ''}`);
    console.log(`Never validated: ${s.missing.length}${s.missing.length ? ` (${s.missing.join(', ')})` : ''}`);
    process.exit(0);
  }
  let checks = DEFAULT_CHECKS;
  const slugs = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--checks') checks = args[++i] || '';
    else if (args[i].startsWith('-')) { console.error(`Unknown option ${args[i]}`); process.exit(2); }
    else slugs.push(args[i]);
  }
  const index = readJson(new URL('index.json', dir), { guides: {} }).guides;
  const bad = slugs.filter((s) => !index[s]);
  if (!slugs.length || bad.length || !checks.trim()) {
    console.error(bad.length ? `Not in web/guides/index.json: ${bad.join(', ')}` : 'Usage: node docs/guides/validate.mjs [--checks "..."] <slug>... | --status');
    process.exit(2);
  }
  const file = new URL('validations.json', dir);
  const data = readJson(file, { format: 'thoenefit-guide-validations', version: 1, guides: {} });
  const today = new Date().toISOString().slice(0, 10);
  for (const slug of slugs) {
    const g = JSON.parse(readFileSync(new URL(index[slug], dir), 'utf8'));
    data.guides[slug] = { revision: revisionOf(slug, index[slug]), validated: today, by: BY, checks, references: g.review?.references || [] };
    console.log(`validated ${slug} ${data.guides[slug].revision}`);
  }
  data.guides = Object.fromEntries(Object.entries(data.guides).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
}
