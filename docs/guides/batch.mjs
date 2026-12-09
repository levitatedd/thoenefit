// Check a batch of movement guides together (#305).
//
//   node docs/guides/batch.mjs <slug> [<slug> ...]
//   node docs/guides/batch.mjs --manifest path/to/batch.json
//
// A manifest is { "batch": "name", "slugs": [...], "blocked": { "<slug>": "missing rig capability" } }.
// Slugs listed under "blocked" have no guide yet because the rig can't draw them; they are
// reported, not failed.
//
// For the batch this:
//   1. checks every slug is a built-in exercise, once;
//   2. finds each guide (in web/guides/index.json, or authored but not listed yet);
//   3. runs the same format, contact, grip and framing checks as the guide suite (problems());
//   4. regenerates the previews with docs/guides/render-previews.mjs, which also refreshes
//      web/guides/renders.json for the whole index (the legacy baseline is kept);
//   5. runs the full guide suite, node tests/guides.test.mjs, which checks those fingerprints;
//   6. prints a report and exits 1 if anything failed, 2 for a bad command line.
//
// Passing checks are technical only: they never stand in for comparing poses with the
// references, looking at the sheets, or the admin's review.
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { problems } from '../../web/js/guides.js';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class UsageError extends Error {}

/** Built-in exercise slugs, read from the catalog the same way the guide suite does. */
export function catalogSlugs(root) {
  const php = readFileSync(new URL('web/private/src/Catalog.php', root), 'utf8');
  return [...php.matchAll(/^\s*\['([a-z0-9-]+)', (?:'(?:[^'\\]|\\.)+'|"(?:[^"\\]|\\.)+"), '(?:barbell|dumbbell|kettlebell|cable|machine|band|bodyweight|cardio|stretch)'/gm)].map((m) => m[1]);
}

/** The command line as { slugs, blocked, batch, root }, or a UsageError. */
export function parseArgs(argv, cwd = process.cwd()) {
  const out = { slugs: [], blocked: {}, batch: '', root: null };
  let manifest = null;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--manifest') {
      manifest = argv[++i];
      if (!manifest) throw new UsageError('--manifest needs a file path.');
    } else if (a === '--root') {
      // For the tests: check a copy of the repository somewhere else.
      out.root = argv[++i];
      if (!out.root) throw new UsageError('--root needs a directory.');
    } else if (a.startsWith('-')) {
      throw new UsageError(`Unknown option ${a}.`);
    } else {
      out.slugs.push(a);
    }
  }
  if (manifest) {
    if (out.slugs.length) throw new UsageError('Give either slugs or --manifest, not both.');
    let m;
    try {
      m = JSON.parse(readFileSync(new URL(manifest, pathToFileURL(`${cwd}/`)), 'utf8'));
    } catch (e) {
      throw new UsageError(`Could not read the manifest ${manifest}: ${e.message}`);
    }
    const extra = Object.keys(m || {}).filter((k) => !['batch', 'slugs', 'blocked'].includes(k));
    if (!m || !Array.isArray(m.slugs) || extra.length) throw new UsageError('A manifest has "slugs" (a list) and optionally "batch" and "blocked", nothing else.');
    out.slugs = m.slugs;
    out.batch = typeof m.batch === 'string' ? m.batch : '';
    out.blocked = m.blocked && typeof m.blocked === 'object' ? m.blocked : {};
    for (const [slug, why] of Object.entries(out.blocked)) {
      if (!out.slugs.includes(slug)) throw new UsageError(`"${slug}" is under "blocked" but not in "slugs".`);
      if (typeof why !== 'string' || !why.trim()) throw new UsageError(`Say which capability "${slug}" is blocked on.`);
    }
  }
  if (!out.slugs.length) throw new UsageError('Name at least one exercise slug, or use --manifest.');
  return out;
}

/** Every slug well formed, a built-in exercise, and listed once. */
export function checkSlugs(slugs, known) {
  const seen = new Set();
  for (const s of slugs) {
    if (typeof s !== 'string' || !SLUG.test(s)) throw new UsageError(`"${s}" is not an exercise slug.`);
    if (seen.has(s)) throw new UsageError(`"${s}" is listed twice.`);
    if (!known.includes(s)) throw new UsageError(`"${s}" is not a built-in exercise in web/private/src/Catalog.php.`);
    seen.add(s);
  }
}

const node = (root, args) => {
  const r = spawnSync(process.execPath, args, { cwd: fileURLToPath(root), encoding: 'utf8' });
  return { status: r.status ?? 1, output: `${r.stdout || ''}${r.stderr || ''}` };
};

/** The default steps: the repository's own preview renderer and guide suite. */
export const defaultSteps = {
  previews: (root, paths) => node(root, ['docs/guides/render-previews.mjs', ...paths]),
  suite: (root) => node(root, ['tests/guides.test.mjs']),
};

/**
 * Checks a batch and returns { ok, rows, suite, previews, coverage }. Never throws for a
 * failing guide: everything that went wrong is in the rows and ok is false.
 */
export function runBatch({ root, slugs, blocked = {}, steps = defaultSteps }) {
  const known = catalogSlugs(root);
  checkSlugs(slugs, known);
  const index = JSON.parse(readFileSync(new URL('web/guides/index.json', root), 'utf8')).guides || {};
  const rows = [];
  for (const slug of slugs) {
    const row = { slug, state: '', file: null, sheet: null, problems: [], note: '' };
    const listed = index[slug];
    const file = listed ? `web/guides/${listed}` : `web/guides/${slug}.json`;
    const exists = existsSync(new URL(file, root));
    if (listed && exists) row.state = 'indexed';
    else if (listed) Object.assign(row, { state: 'broken', note: `web/guides/index.json lists ${listed}, which is missing` });
    else if (exists) Object.assign(row, { state: 'not indexed', note: 'add it to web/guides/index.json' });
    else if (blocked[slug]) Object.assign(row, { state: 'blocked', note: blocked[slug] });
    else Object.assign(row, { state: 'missing', note: `no web/guides/${slug}.json` });
    if (exists) {
      row.file = file;
      if (blocked[slug]) row.note = `has a guide, but the manifest still lists it as blocked on: ${blocked[slug]}`;
      try {
        const g = JSON.parse(readFileSync(new URL(file, root), 'utf8'));
        row.problems = problems(g, { slugs: known });
        if (g.exercise !== slug) row.problems.push(`its "exercise" is ${g.exercise}, not ${slug}`);
      } catch (e) {
        row.problems = [`could not read it: ${e.message}`];
      }
    }
    rows.push(row);
  }
  // Previews for the guides that can be drawn. This also refreshes the fingerprints of the
  // whole index, which the suite then checks.
  const drawable = rows.filter((r) => r.file && !r.problems.length);
  const previews = drawable.length ? steps.previews(root, drawable.map((r) => r.file)) : { status: 0, output: '' };
  if (previews.status === 0) {
    for (const r of drawable) r.sheet = `docs/guides/${r.slug}/sheet.svg`;
  }
  const suite = steps.suite(root);
  const failed = (r) => r.problems.length > 0 || ['broken', 'not indexed', 'missing'].includes(r.state);
  const coverage = { indexed: Object.keys(index).length, builtIn: known.length };
  return { ok: !rows.some(failed) && previews.status === 0 && suite.status === 0, rows, previews, suite, coverage, failed };
}

/** The report as plain text. */
export function report({ batch = '', result }) {
  const { rows, previews, suite, coverage, failed } = result;
  const count = (s) => rows.filter((r) => r.state === s).length;
  const lines = [`Movement guide batch${batch ? `: ${batch}` : ''}`, `Requested ${rows.length}: ${count('indexed')} indexed, ${count('not indexed')} not indexed, ${count('missing') + count('broken')} missing, ${count('blocked')} blocked`, ''];
  for (const r of rows) {
    const mark = failed(r) ? 'FAIL ' : r.state === 'blocked' ? 'BLOCK' : 'ok   ';
    lines.push(`  ${mark} ${r.slug}  ${r.state}${r.sheet ? `  ${r.sheet}` : ''}${r.note ? `  (${r.note})` : ''}`);
    for (const p of r.problems) lines.push(`        - ${p}`);
  }
  lines.push('');
  lines.push(`Previews: ${previews.status === 0 ? 'generated' : 'FAILED'}`);
  if (previews.status !== 0) lines.push(previews.output.trim().split('\n').slice(-10).map((l) => `  ${l}`).join('\n'));
  const tally = (suite.output.match(/(\d+) passed, (\d+) failed/) || []).slice(1);
  lines.push(`Guide suite (tests/guides.test.mjs): ${suite.status === 0 ? 'passed' : 'FAILED'}${tally.length ? ` (${tally[0]} passed, ${tally[1]} failed)` : ''}`);
  if (suite.status !== 0) lines.push(suite.output.split('\n').filter((l) => /FAIL/.test(l)).slice(0, 15).map((l) => `  ${l.trim()}`).join('\n'));
  lines.push(`Coverage: ${coverage.indexed} of ${coverage.builtIn} built-in exercises have a guide in web/guides/index.json`);
  lines.push('');
  lines.push(result.ok
    ? 'Technical checks passed. Still to do by hand: compare the poses with the references and look at every sheet. The admin reviews them after deploy.'
    : 'Batch FAILED. Fix the items above and run it again.');
  return lines.join('\n');
}

const main = () => {
  let args;
  try {
    args = parseArgs(process.argv.slice(2));
    const root = args.root ? pathToFileURL(`${args.root.replace(/\/$/, '')}/`) : new URL('../../', import.meta.url);
    const result = runBatch({ root, slugs: args.slugs, blocked: args.blocked });
    console.log(report({ batch: args.batch, result }));
    process.exit(result.ok ? 0 : 1);
  } catch (e) {
    if (e instanceof UsageError) {
      console.error(`${e.message}\nUsage: node docs/guides/batch.mjs <slug> [<slug> ...]   or   --manifest batch.json`);
      process.exit(2);
    }
    throw e;
  }
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
