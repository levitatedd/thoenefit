// The movement guide batch command (#305): `node tests/guide-batch.test.mjs`.
// Checks the command line, slug and path handling, and that every failure reaches the
// exit code. The guide checks themselves are tests/guides.test.mjs; these don't repeat them.
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, cpSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { parseArgs, checkSlugs, runBatch, report, UsageError } from '../docs/guides/batch.mjs';

let pass = 0;
let fail = 0;
const check = (name, ok, detail = '') => {
  if (ok) pass++;
  else fail++;
  console.log(`  ${ok ? 'ok   ' : 'FAIL '} ${name}${ok || !detail ? '' : `  (${detail})`}`);
};
const usage = (fn, re) => {
  try {
    fn();
    return false;
  } catch (e) {
    return e instanceof UsageError && re.test(e.message);
  }
};
const repo = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, repo), 'utf8');

// A throwaway copy with just what the command reads: the catalog, the index and two guides.
const dir = mkdtempSync(join(tmpdir(), 'tf-batch-'));
mkdirSync(join(dir, 'web/private/src'), { recursive: true });
mkdirSync(join(dir, 'web/guides'), { recursive: true });
cpSync(fileURLToPath(new URL('web/private/src/Catalog.php', repo)), join(dir, 'web/private/src/Catalog.php'));
const curl = JSON.parse(read('web/guides/dumbbell-curl.json'));
const hammer = JSON.parse(read('web/guides/hammer-curl.json'));
const setIndex = (guides) => writeFileSync(join(dir, 'web/guides/index.json'), JSON.stringify({ format: 'thoenefit-movement-guides-index', version: 1, guides }));
writeFileSync(join(dir, 'web/guides/dumbbell-curl.json'), JSON.stringify(curl));
writeFileSync(join(dir, 'web/guides/hammer-curl.json'), JSON.stringify(hammer));
setIndex({ 'dumbbell-curl': 'dumbbell-curl.json', 'hammer-curl': 'hammer-curl.json' });
const root = pathToFileURL(`${dir}/`);
const calls = [];
const steps = (previews = 0, suite = 0) => ({
  previews: (r, paths) => { calls.push(['previews', paths]); return { status: previews, output: previews ? 'Error: preview broke' : '' }; },
  suite: () => { calls.push(['suite']); return { status: suite, output: suite ? '  FAIL  render fingerprints match every indexed guide\n300 passed, 1 failed' : '307 passed, 0 failed' }; },
});

console.log('Command line');
check('slugs are read in order', parseArgs(['hammer-curl', 'dumbbell-curl']).slugs.join() === 'hammer-curl,dumbbell-curl');
check('no slugs is refused', usage(() => parseArgs([]), /at least one/));
check('an unknown option is refused', usage(() => parseArgs(['--all']), /Unknown option --all/));
check('--manifest without a path is refused', usage(() => parseArgs(['--manifest']), /needs a file path/));
check('slugs and a manifest together are refused', usage(() => parseArgs(['dumbbell-curl', '--manifest', 'x.json']), /not both/));
check('a manifest that cannot be read is refused', usage(() => parseArgs(['--manifest', 'nope.json'], dir), /Could not read the manifest/));
const manifest = (m) => { writeFileSync(join(dir, 'm.json'), JSON.stringify(m)); return () => parseArgs(['--manifest', 'm.json'], dir); };
check('a manifest needs a list of slugs and no other keys', usage(manifest({ slugs: 'dumbbell-curl' }), /has "slugs"/) && usage(manifest({ slugs: ['dumbbell-curl'], go: true }), /has "slugs"/));
check('a blocked slug must be in the batch and say why', usage(manifest({ slugs: ['dumbbell-curl'], blocked: { 'hammer-curl': 'rig' } }), /not in "slugs"/) && usage(manifest({ slugs: ['hammer-curl'], blocked: { 'hammer-curl': ' ' } }), /which capability/));
const m = manifest({ batch: '#315 curls', slugs: ['hammer-curl', 'zottman-curl'], blocked: { 'zottman-curl': 'mid-rep grip turn' } })();
check('a manifest gives the batch name, slugs and blockers', m.batch === '#315 curls' && m.slugs.length === 2 && m.blocked['zottman-curl'] === 'mid-rep grip turn');

console.log('Slugs and paths');
const known = ['dumbbell-curl', 'hammer-curl'];
check('an unknown exercise is refused', usage(() => checkSlugs(['dumbell-curl'], known), /not a built-in exercise/));
check('a slug listed twice is refused', usage(() => checkSlugs(['hammer-curl', 'hammer-curl'], known), /listed twice/));
check('anything that is not a slug (paths, capitals) is refused', ['../web/guides/x', 'web/guides/dumbbell-curl.json', 'Hammer-Curl', ''].every((s) => usage(() => checkSlugs([s], known), /not an exercise slug/)));
check('runBatch refuses unknown slugs before running anything', usage(() => runBatch({ root, slugs: ['not-a-lift'], steps: steps() }), /not a built-in/) && calls.length === 0);

console.log('Results and failures');
let r = runBatch({ root, slugs: ['dumbbell-curl', 'hammer-curl'], steps: steps() });
check('two good indexed guides pass, with their sheets listed', r.ok && r.rows.every((x) => x.state === 'indexed' && x.sheet === `docs/guides/${x.slug}/sheet.svg`));
check('previews run for exactly those guide files, then the guide suite', JSON.stringify(calls.slice(-2)) === JSON.stringify([['previews', ['web/guides/dumbbell-curl.json', 'web/guides/hammer-curl.json']], ['suite']]));
check('the report names the guides, the suite tally and coverage, and says the visual check is still by hand', (() => { const t = report({ result: r }); return /ok {4}dumbbell-curl {2}indexed/.test(t) && /307 passed, 0 failed/.test(t) && /Coverage: 2 of \d+/.test(t) && /look at every sheet/.test(t); })());
check('a failing preview step fails the batch', !runBatch({ root, slugs: ['hammer-curl'], steps: steps(1, 0) }).ok);
r = runBatch({ root, slugs: ['hammer-curl'], steps: steps(0, 1) });
check('a failing guide suite fails the batch and its FAIL lines are reported', !r.ok && /FAIL {2}render fingerprints/.test(report({ result: r })));
const bad = structuredClone(hammer);
bad.poses[0].joints.elbow = 200;
writeFileSync(join(dir, 'web/guides/hammer-curl.json'), JSON.stringify(bad));
calls.length = 0;
r = runBatch({ root, slugs: ['dumbbell-curl', 'hammer-curl'], steps: steps() });
check('a guide with a bad pose fails, with the problem reported, and is not sent for previews', !r.ok && r.rows[1].problems.some((p) => /elbow 200/.test(p)) && JSON.stringify(calls[0]) === JSON.stringify(['previews', ['web/guides/dumbbell-curl.json']]));
writeFileSync(join(dir, 'web/guides/hammer-curl.json'), JSON.stringify({ ...hammer, exercise: 'dumbbell-curl' }));
check('a guide filed under the wrong exercise fails', !runBatch({ root, slugs: ['hammer-curl'], steps: steps() }).ok);
writeFileSync(join(dir, 'web/guides/hammer-curl.json'), JSON.stringify(hammer));
setIndex({ 'dumbbell-curl': 'dumbbell-curl.json' });
r = runBatch({ root, slugs: ['hammer-curl'], steps: steps() });
check('a guide that is written but not in the index fails, saying so', !r.ok && r.rows[0].state === 'not indexed' && /index\.json/.test(r.rows[0].note));
r = runBatch({ root, slugs: ['dumbbell-curl', 'barbell-curl'], steps: steps() });
check('a requested exercise with no guide fails', !r.ok && r.rows[1].state === 'missing');
r = runBatch({ root, slugs: ['dumbbell-curl', 'barbell-curl'], blocked: { 'barbell-curl': 'needs a straight-bar grip' }, steps: steps() });
check('one with no guide that is recorded as blocked is reported, not failed', r.ok && r.rows[1].state === 'blocked' && /BLOCK barbell-curl {2}blocked {2}\(needs a straight-bar grip\)/.test(report({ result: r })));
setIndex({ 'dumbbell-curl': 'dumbbell-curl.json', 'hammer-curl': 'gone.json' });
check('an index entry pointing at a missing file fails', (() => { const x = runBatch({ root, slugs: ['hammer-curl'], steps: steps() }); return !x.ok && x.rows[0].state === 'broken'; })());

console.log('Exit codes from the command');
const cli = (...args) => spawnSync(process.execPath, [fileURLToPath(new URL('docs/guides/batch.mjs', repo)), ...args], { encoding: 'utf8' });
let c = cli('not-a-lift');
check('a bad command line exits 2 with the usage line', c.status === 2 && /not a built-in exercise/.test(c.stderr) && /Usage:/.test(c.stderr));
c = cli('hammer-curl', 'hammer-curl');
check('a duplicate slug exits 2', c.status === 2 && /listed twice/.test(c.stderr));
setIndex({ 'dumbbell-curl': 'dumbbell-curl.json' });
c = cli('--root', dir, 'barbell-curl');
check('a failing batch exits 1', c.status === 1 && /Batch FAILED/.test(c.stdout), c.stdout + c.stderr);

rmSync(dir, { recursive: true, force: true });
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
