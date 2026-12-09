// Movement guides (#256, pilot #259): run with `node tests/guides.test.mjs`.
// Checks every guide listed in web/guides/index.json against the format in
// docs/movement-guides.md, and that the figure keeps its proportions as it moves.
import { readFileSync, readdirSync } from 'node:fs';
import { RIGS, RIGS3D, CAMERAS, GRIPS, joints, between, ease, render, problems, rigOf, pose3d, checkLoop, viewBoxOf } from '../web/js/guides.js';

import { renderHashes } from '../docs/guides/render-hashes.mjs';

let pass = 0;
let fail = 0;
const check = (name, ok, detail = '') => {
  if (ok) pass++;
  else fail++;
  console.log(`  ${ok ? 'ok   ' : 'FAIL '} ${name}${ok || !detail ? '' : `  (${detail})`}`);
};
const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const v3sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const v3unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const v3mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];

// Built-in exercise slugs, straight from the catalog.
const slugs = [...read('web/private/src/Catalog.php').matchAll(/^\s*\['([a-z0-9-]+)', (?:'(?:[^'\\]|\\.)+'|"(?:[^"\\]|\\.)+"), '(?:barbell|dumbbell|kettlebell|cable|machine|band|bodyweight|cardio|stretch)'/gm)].map((m) => m[1]);
check(`the catalog has built-in exercises to map guides to (${slugs.length})`, slugs.length > 100 && slugs.includes('dumbbell-curl') && slugs.includes('captain-s-chair-knee-raise') && slugs.includes('worlds-greatest-stretch'));

const index = JSON.parse(read('web/guides/index.json'));
check('the index has the expected format', index.format === 'thoenefit-movement-guides-index' && index.version === 1 && typeof index.guides === 'object');

const manifest = JSON.parse(read('web/guides/renders.json'));
check('render fingerprints match every indexed guide', JSON.stringify(manifest.renders) === JSON.stringify(renderHashes(root, index.guides)), 'Run node docs/guides/render-previews.mjs');
check('legacy render fingerprints are valid', manifest.legacy && Object.values(manifest.legacy).every((hash) => /^[0-9a-f]{64}$/.test(hash)));

// Agent validations (#305): agent-only records against current-format revisions, for indexed guides.
{
  const v = JSON.parse(read('web/guides/validations.json'));
  const recs = Object.entries(v.guides || {});
  check('agent validations have the expected format', v.format === 'thoenefit-guide-validations' && v.version === 1 && typeof v.guides === 'object');
  check('every agent validation is for an indexed guide', recs.every(([slug]) => Object.hasOwn(index.guides, slug)), recs.filter(([slug]) => !Object.hasOwn(index.guides, slug)).map(([s]) => s).join(', '));
  check('every agent validation names the agent, a date, its checks and a revision, never a person\'s decision', recs.every(([, r]) => /^[0-9a-f]{12}$/.test(r.revision) && /^\d{4}-\d{2}-\d{2}$/.test(r.validated) && /\(agent\)$/.test(r.by) && typeof r.checks === 'string' && r.checks.length > 20 && !('decision' in r)));
  const { status } = await import('../docs/guides/validate.mjs');
  const st = status();
  console.log(`  info  agent-validated at the current version: ${st.validated.length} of ${Object.keys(index.guides).length}${st.stale.length ? `; changed since validation: ${st.stale.join(', ')}` : ''}${st.missing.length ? `; never validated: ${st.missing.join(', ')}` : ''}`);
}

for (const [slug, file] of Object.entries(index.guides)) {
  console.log(`Guide ${slug}`);
  const g = JSON.parse(read(`web/guides/${file}`));
  const errs = problems(g, { slugs });
  check('passes the format checks', errs.length === 0, errs.join('; '));
  check('is listed under its own exercise slug', g.exercise === slug);
  const rig = rigOf(g);
  // Every limb keeps its length in every pose and part way between poses
  // (shared-figure rigs are checked in 3D below).
  let worst = 0;
  for (let k = 0; k < (RIGS3D[g.rig] ? 0 : g.poses.length); k++) {
    const a = g.poses[k].joints;
    const b = g.poses[(k + 1) % g.poses.length].joints;
    for (let t = 0; t <= 1.0001; t += 0.1) {
      const J = joints(rig, between(rig, a, b, ease(t)));
      const L = rig.len;
      worst = Math.max(worst,
        Math.abs(dist(J.shoulder, J.elbow) - L.upperArm), Math.abs(dist(J.elbow, J.hand) - L.forearm),
        Math.abs(dist(J.hip, J.knee) - L.thigh), Math.abs(dist(J.knee, J.ankle) - L.shin), Math.abs(dist(J.hip, J.shoulder) - L.torso));
    }
  }
  if (!RIGS3D[g.rig]) check('limbs keep their length through the whole loop', worst < 1e-6, String(worst));
  const svg = render(g, g.poses[0].joints, { id: 't', arrowDir: g.poses[0].arrow, label: g.poses[0].label });
  check('draws as SVG with no inline style (the site blocks those)', svg.startsWith('<svg') && !/style=/.test(svg) && !/<script/i.test(svg));
  check('each pose has a picture and a description for screen readers', g.poses.every((p) => render(g, p.joints, { label: p.description }).includes('aria-label=')));
}

console.log('Dumbbell curl pilot (#259)');
{
  const g = JSON.parse(read('web/guides/dumbbell-curl.json'));
  const rig = rigOf(g);
  const by = Object.fromEntries(g.poses.map((p) => [p.id, { ...rig.defaults, ...p.joints }]));
  check('four poses: Setup, Lift, Top, Lower', g.poses.map((p) => p.label).join() === 'Setup,Lift,Top,Lower');
  check('the upper arm stays at the side (no more than 10 degrees forward)', Object.values(by).every((j) => Math.abs(j.shoulder) <= 10));
  check('no swinging: the torso stays upright in every pose', Object.values(by).every((j) => j.torso === 0));
  check('the wrist stays straight', Object.values(by).every((j) => j.wrist === 0));
  check('a long arm at the bottom and a full curl short of the shoulder at the top', by.setup.elbow <= 10 && by.top.elbow >= 120 && by.top.elbow <= 145);
  check('the palm faces the thigh at the bottom and turns up as it rises, as the written cue says', by.setup.supination === 0 && by.top.supination === 1 && by.lift.supination > 0);
  check('the hand at the top is in front of the shoulder, not behind it', joints(rig, by.top).hand[0] > joints(rig, by.top).shoulder[0]);
  check('arrows show the way up on Lift and down on Lower', g.poses.find((p) => p.id === 'lift').arrow === 'up' && g.poses.find((p) => p.id === 'lower').arrow === 'down');
  check('the review record lists its checks, references and limitations', g.review.checks.length >= 4 && g.review.references.length >= 2 && g.review.limitations.length >= 1);
}

console.log('The curl is unchanged by the shared-figure rigs (#261)');
{
  const g = JSON.parse(read('web/guides/dumbbell-curl.json'));
  const same = g.poses.every((p) => `${render(g, p.joints, { id: `dumbbell-curl-${p.id}`, arrowDir: p.arrow, label: `${g.title}, ${p.label}: ${p.description}` })}\n` === read(`docs/guides/dumbbell-curl/${p.id}.svg`));
  check('every curl pose renders exactly as its committed preview', same);
}

// Rig samples (#261): a few poses per new setup, proving the rig before final poses.
const sampleDir = new URL('docs/guides/samples/', root);
const samples = readdirSync(sampleDir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(read(`docs/guides/samples/${f}`)));
check('there is a rig sample for every setup, barbells and machines included', ['goblet-squat', 'dumbbell-bench-press', 'one-arm-dumbbell-row', 'barbell-curl', 'deadlift', 'back-squat', 'overhead-press', 'dumbbell-rdl', 'barbell-bench-press', 'lat-pulldown', 'seated-cable-row'].every((x) => samples.some((g) => g.exercise === x)));
const shipped = Object.values(index.guides).map((f) => JSON.parse(read(`web/guides/${f}`))).filter((g) => RIGS3D[g.rig]);
for (const g of [...samples, ...shipped]) {
  console.log(`${samples.includes(g) ? 'Sample' : 'Guide'} ${g.exercise} (${g.rig})`);
  const errs = problems(g, { slugs });
  check('passes the format checks, including contacts and fit', errs.length === 0, errs.join('; '));
  const c = checkLoop(g);
  check(`contacts hold at every pose and between them (${c.frames} frames, worst ${c.contact.toExponential(1)})`, c.frames >= (g.play === 'hold' ? 11 : g.poses.length === 1 ? 10 : 20) && c.contact < 0.05);
  check('the weights stay with the hands that hold them', c.handGap < 1e-9, String(c.handGap));
  check('the figure and equipment stay inside the picture', c.outside === 0, `${c.outside} at ${c.where2}`);
  // Limbs keep their length in 3D at every frame.
  const rig = RIGS3D[g.rig];
  let worst = 0;
  for (let k = 0; k < g.poses.length; k++) {
    for (let t = 0; t <= 1.0001; t += 0.1) {
      const pose = between(rig, g.poses[k].joints, g.poses[(k + 1) % g.poses.length].joints, ease(t));
      const { P } = pose3d(rig, pose, g);
      for (const side of ['near', 'far']) {
        worst = Math.max(worst,
          Math.abs(dist3(P[`${side}Hip`], P[`${side}Knee`]) - 44), Math.abs(dist3(P[`${side}Knee`], P[`${side}Ankle`]) - 44),
          Math.abs(dist3(P[`${side}Shoulder`], P[`${side}Elbow`]) - 34), Math.abs(dist3(P[`${side}Elbow`], P[`${side}Wrist`] || P[`${side}Hand`]) - 30),
          // With a wrist (#322), the hand stays a hand's length past it.
          P[`${side}Wrist`] ? Math.abs(dist3(P[`${side}Wrist`], P[`${side}Hand`]) - 8) : 0);
      }
      // A crunch (#327) rounds the spine in two halves: measure along it.
      worst = Math.max(worst, Math.abs((P.waistTop ? dist3(P.hip, P.waistTop) + dist3(P.waistTop, P.shoulderC) : dist3(P.hip, P.shoulderC)) - 54));
    }
  }
  check('arms, legs and torso keep their length through the loop', worst < 1e-6, String(worst));
  const svg = render(g, g.poses[0].joints, { id: 's', arrowDir: g.poses[0].arrow, label: g.poses[0].label });
  check('draws as SVG with no inline style', svg.startsWith('<svg') && !/style=/.test(svg) && !/NaN/.test(svg));
}

console.log('What each new setup has to show');
{
  const bySlug = Object.fromEntries(samples.map((g) => [g.exercise, g]));
  const sq = bySlug['goblet-squat'];
  const sqRig = RIGS3D[sq.rig];
  const feet = sq.poses.map((p) => pose3d(sqRig, p.joints, sq).P.nearAnkle.join());
  const hips = sq.poses.map((p) => pose3d(sqRig, p.joints, sq).P.hip);
  check('goblet squat: feet stay planted while the hips move back and down', new Set(feet).size === 1 && hips.some((h) => h[0] < hips[0][0] - 10 && h[1] < hips[0][1] - 25));
  const gob = sq.poses.map((p) => pose3d(sqRig, p.joints, sq));
  check('goblet squat: one dumbbell, upright, held at the chest by both hands', gob.every(({ P, held }) => held.length === 1 && held[0].id === 'dumbbell-goblet-v1' && held[0].axis.join() === '0,1,0' && dist3(P.nearHand, P.farHand) < 8 && dist3(held[0].hand, P.shoulderC) < 30));
  const bp = bySlug['dumbbell-bench-press'];
  const bpRig = RIGS3D[bp.rig];
  const one = { ...bp.poses[0].joints, near_shoulder: 70, near_elbow: 70 };
  const a = pose3d(bpRig, bp.poses[0].joints, bp);
  const b = pose3d(bpRig, one, bp);
  check('bench press: two dumbbells, each moving only with its own arm', a.held.length === 2 && dist3(a.held[0].center, b.held[0].center) > 10 && dist3(a.held[1].center, b.held[1].center) === 0);
  check('bench press: back and hips stay on the bench and both feet on the floor', ['back on the bench', 'hips on the bench', 'near foot on the floor', 'far foot on the floor'].every((n) => b.contacts.some((c) => c.name === n && dist3(c.at, c.target) < 1e-9)));
  check('bench press: the three-quarter view shows both arms apart', Math.abs(render(bp, one, { id: 'q' }).length) > 0 && dist3(b.P.nearHand, b.P.farHand) > 20);
  const row = bySlug['one-arm-dumbbell-row'];
  const rowRig = RIGS3D[row.rig];
  const pulled = pose3d(rowRig, row.poses[1].joints, row);
  check('row: far hand and knee on the bench, near foot on the floor, dumbbell in the working hand', ['far hand on the bench', 'far knee on the bench', 'near foot on the floor'].every((n) => pulled.contacts.some((c) => c.name === n && dist3(c.at, c.target) < 0.05)) && pulled.held[0].hand === pulled.P.nearHand);
  check('row: the torso is hinged forward', row.poses.every((p) => p.joints.torso >= 60));
  const upright = structuredClone(row);
  upright.poses[0].joints.torso = 62;
  check('row: a torso too upright for the far hand to reach the bench is reported', problems(upright, { slugs }).some((e) => /far hand on the bench drifts/.test(e)), problems(upright, { slugs }).join('; '));
  const wrongCam = structuredClone(sq);
  wrongCam.camera = 'side-three-quarter';
  wrongCam.equipment = ['preacher-bench-v1'];
  const errs = problems(wrongCam, { slugs });
  check('the wrong camera or equipment for a rig is reported', errs.some((e) => /camera must be "side"/.test(e)) && errs.some((e) => /not available on the grounded-side-v1 rig/.test(e)), errs.join('; '));
}

console.log('Hammer curl (#261)');
{
  const g = JSON.parse(read('web/guides/hammer-curl.json'));
  const rig = rigOf(g);
  const by = Object.fromEntries(g.poses.map((p) => [p.id, { ...rig.defaults, ...p.joints }]));
  check('hammer curl: the palm faces in the whole way (no turn, unlike the curl)', Object.values(by).every((j) => j.supination === 0));
  check('hammer curl: upper arm still, torso upright, wrist straight', Object.values(by).every((j) => j.shoulder === 0 && j.torso === 0 && j.wrist === 0));
  check('hammer curl: a long arm at the bottom and the dumbbell near the front of the shoulder at the top', by.setup.elbow <= 10 && by.top.elbow >= 120 && by.top.elbow <= 145 && joints(rig, by.top).hand[0] > joints(rig, by.top).shoulder[0]);
}

console.log('Squat, bench press and row guides (#261)');
{
  const load = (slug) => { const g = JSON.parse(read(`web/guides/${slug}.json`)); return { g, rig: RIGS3D[g.rig], at: (id) => pose3d(RIGS3D[g.rig], g.poses.find((p) => p.id === id).joints, g) }; };
  const sq = load('goblet-squat');
  const bottom = sq.at('bottom').P;
  check('goblet squat: the bottom reaches about parallel (hips no more than 6 units above the knees)', bottom.hip[1] - bottom.nearKnee[1] <= 6, `${bottom.hip[1] - bottom.nearKnee[1]}`);
  check('goblet squat: the torso stays fairly upright (no more than 35 degrees of lean)', sq.g.poses.every((p) => p.joints.torso <= 35));
  check('goblet squat: the dumbbell stays at the chest the whole way', sq.g.poses.every((p) => { const { P, held } = sq.at(p.id); return dist3(held[0].hand, P.shoulderC) < 30; }));
  const bp = load('dumbbell-bench-press');
  check('bench press: each fist wraps over its handle and behind its front plate', bp.g.poses.every((p) => {
    const svg = render(bp.g, p.joints);
    const grips = [...svg.matchAll(/<g class="g-dumbbell">([^]*?)<\/g>(?=<path class="g-metal")/g)];
    return grips.length === 2 && grips.every(([, grip]) => /class="g-metal"[^]*class="g-handle"[^]*class="g-grip"/.test(grip));
  }));
  const bpBottom = bp.g.poses.find((p) => p.id === 'bottom').joints;
  check('bench press: wrists over elbows at the bottom (forearms vertical)', ['near', 'far'].every((s) => bpBottom[`${s}_shoulder`] === bpBottom[`${s}_elbow`]));
  check('bench press: upper arms angled away from the ribs at the bottom, not flared or pinned', ['near', 'far'].every((s) => bpBottom[`${s}_tuck`] >= 25 && bpBottom[`${s}_tuck`] <= 55));
  check('bench press: both arms move together', bp.g.poses.every((p) => ['shoulder', 'elbow', 'tuck'].every((k) => p.joints[`near_${k}`] === p.joints[`far_${k}`])));
  check('bench press: arms close to straight at the top', bp.g.poses[0].joints.near_shoulder <= 10);
  const row = load('one-arm-dumbbell-row');
  const top = row.at('top').P;
  check('row: at the top the dumbbell is by the hip, closer to it than to the shoulder', Math.abs(top.nearHand[0] - top.hip[0]) < Math.abs(top.nearHand[0] - top.nearShoulder[0]));
  check('row: at the top the forearm hangs straight down (within 10 degrees)', Math.abs(Math.atan2(top.nearHand[0] - top.nearElbow[0], top.nearElbow[1] - top.nearHand[1]) * 180 / Math.PI) <= 10);
  check('row: the torso stays still (no twisting or heaving)', new Set(row.g.poses.map((p) => p.joints.torso)).size === 1);
  check('row: the arm straightens at the bottom', row.g.poses[0].joints.elbow <= 10);
}

console.log('Barbells, a dumbbell in each hand, and seated machines (#261)');
{
  const bySlug = Object.fromEntries(samples.map((g) => [g.exercise, g]));
  const at = (g, id) => pose3d(RIGS3D[g.rig], g.poses.find((p) => p.id === id).joints, g);
  const loop = (g, fn) => {
    const rig = RIGS3D[g.rig];
    let ok = true;
    for (let k = 0; k < g.poses.length; k++) for (let t = 0; t <= 1.0001; t += 0.1) ok = ok && fn(pose3d(rig, between(rig, g.poses[k].joints, g.poses[(k + 1) % g.poses.length].joints, ease(t)), g));
    return ok;
  };
  const curl = bySlug['barbell-curl'];
  check('barbell: one level bar through both hands, shoulder width apart, the whole loop', loop(curl, ({ P, held }) => held.length === 1 && held[0].id === 'barbell-v1' && held[0].axis.join() === '0,0,1'
    && dist3(held[0].center, v3mid(P.nearHand, P.farHand)) < 1e-9 && Math.abs(dist3(P.nearHand, P.farHand) - 26) < 1e-9));
  const dl = bySlug['deadlift'];
  const setup = at(dl, 'setup');
  check('deadlift: the setup has the plates on the floor and the bar over the feet, in front of the shins', Math.abs(setup.held[0].center[1] - 20) < 1.5 && setup.held[0].center[0] > setup.P.nearAnkle[0] && setup.held[0].center[0] < setup.P.nearAnkle[0] + 14);
  const sunk = structuredClone(dl);
  Object.assign(sunk.poses[0].joints, { knee: 100, shin: 14 });
  check('deadlift: plates pushed into the floor are reported', problems(sunk, { slugs }).some((e) => /sink .* into the floor/.test(e)), problems(sunk, { slugs }).join('; '));
  const sq = bySlug['back-squat'];
  check('back squat: the bar stays on the upper back and both hands stay on it', loop(sq, ({ P, held, contacts }) => dist3(held[0].center, P.shoulderC) < 9 && held[0].center[0] < P.shoulderC[0] + 1
    && ['near hand on the bar', 'far hand on the bar'].every((n) => contacts.some((c) => c.name === n && dist3(c.at, c.target) < 0.05))));
  const ohp = bySlug['overhead-press'];
  const vb = viewBoxOf(RIGS3D[ohp.rig], ohp);
  check('overhead press: the picture grows to fit the bar overhead, and stays the same while it plays', vb[1] < 0 && viewBoxOf(RIGS3D[ohp.rig], ohp) === vb && checkLoop(ohp).outside === 0);
  check('overhead press: the bar finishes over the shoulders with straight arms', (() => { const { P, held } = at(ohp, 'overhead'); return Math.abs(held[0].center[0] - P.shoulderC[0]) < 8 && held[0].center[1] > P.shoulderC[1] + 55; })());
  const rdl = bySlug['dumbbell-rdl'];
  check('dumbbell RDL: a dumbbell in each hand, handles across the body', loop(rdl, ({ P, held }) => held.length === 2 && held.every((h) => h.id === 'dumbbell-pair-v1' && h.axis.join() === '0,0,1') && held[0].hand === P.nearHand && held[1].hand === P.farHand));
  const bb = bySlug['barbell-bench-press'];
  check('barbell bench: the grip stays the same width and both hands stay on the bar', loop(bb, ({ P, held, contacts }) => Math.abs(dist3(P.nearHand, P.farHand) - 52) < 0.1
    && dist3(held[0].center, v3mid(P.nearHand, P.farHand)) < 0.1 && contacts.filter((c) => /hand on the bar|on the bench|on the floor/.test(c.name)).length === 6));
  check('barbell bench: the bar comes down to the chest and goes up to straight arms', (() => { const top = at(bb, 'top'); const chest = at(bb, 'chest'); return chest.held[0].center[1] < 70 && top.held[0].center[1] - top.P.shoulderC[1] > 55; })());
  for (const [slug, feet] of [['lat-pulldown', 'floor'], ['seated-cable-row', 'footplate']]) {
    const g = bySlug[slug];
    check(`${slug}: hips on the seat, feet on the ${feet} and both hands on the handle the whole way`, loop(g, ({ contacts }) => [`hips on the seat`, `near foot on the ${feet}`, `far foot on the ${feet}`, 'near hand on the handle', 'far hand on the handle'].every((n) => contacts.some((c) => c.name === n && dist3(c.at, c.target) < 0.05))));
  }
  check('lat pulldown: the bar comes from overhead down to the upper chest', (() => { const a = at(bySlug['lat-pulldown'], 'reach'); const b = at(bySlug['lat-pulldown'], 'pull'); return a.held[0].center[1] > a.P.neck[1] + 30 && b.held[0].center[1] < b.P.neck[1] && b.held[0].center[1] > b.P.hip[1] + 30; })());
  check('seated cable row: the handle comes from arms long to the stomach', (() => { const a = at(bySlug['seated-cable-row'], 'reach'); const b = at(bySlug['seated-cable-row'], 'pull'); return a.held[0].center[0] > a.P.shoulderC[0] + 40 && b.held[0].center[0] < b.P.shoulderC[0] + 30 && b.held[0].center[1] < b.P.shoulderC[1] - 20; })());
  const far = structuredClone(bySlug['lat-pulldown']);
  far.poses[0].joints.torso = -25;
  check('a handle out of reach is reported', problems(far, { slugs }).some((e) => /hand on the handle drifts/.test(e)), problems(far, { slugs }).join('; '));
}

console.log('Straight-bar grips (#262)');
{
  const load = (f) => JSON.parse(read(f));
  const base = load('web/guides/barbell-curl.json');
  const benchBase = load('web/guides/barbell-bench-press.json');
  const rev = load('docs/guides/samples/reverse-grip-barbell-curl.json');
  const wide = load('docs/guides/samples/wide-grip-barbell-curl.json');
  const close = load('docs/guides/samples/close-grip-bench-press.json');
  // Every pose and nine frames between each pair.
  const frames = (g) => {
    const rig = RIGS3D[g.rig];
    const out = [];
    for (let k = 0; k < g.poses.length; k++) for (let i = 0; i < 10; i++) out.push(between(rig, g.poses[k].joints, g.poses[(k + 1) % g.poses.length].joints, ease(i / 10)));
    return out;
  };
  const spacing = (g, pose) => { const { P } = pose3d(RIGS3D[g.rig], pose, g); return dist3(P.nearHand, P.farHand); };
  for (const [g, half] of [[rev, 13], [wide, 24], [close, 15]]) {
    const rig = RIGS3D[g.rig];
    let worst = 0;
    let level = 0;
    for (const pose of frames(g)) {
      const { P, held, contacts } = pose3d(rig, pose, g);
      const bar = held.find((h) => h.id === 'barbell-v1');
      // Each hand projected onto the bar's axis sits at its own grip point, either side of the middle.
      for (const [side, s] of [['near', 1], ['far', -1]]) {
        const hand = P[`${side}Hand`];
        const along = (hand[2] - bar.center[2]) * s;
        const off = Math.hypot(hand[0] - bar.center[0], hand[1] - bar.center[1]);
        worst = Math.max(worst, Math.abs(along - half), off);
        const c = contacts.find((x) => x.name === `${side} hand on the bar`);
        worst = Math.max(worst, c ? dist3(c.at, c.target) : Infinity);
      }
      level = Math.max(level, Math.abs(P.nearHand[1] - P.farHand[1]), Math.abs(P.nearHand[0] - P.farHand[0]));
    }
    check(`${g.exercise}: both hands stay on their grip points, ${half} either side of the middle, level, through ${frames(g).length} frames`, worst < 1e-9 && level < 1e-9, `${worst} ${level}`);
  }
  check('reverse grip: the same shoulder-width spacing as the barbell curl', Math.abs(spacing(rev, rev.poses[0].joints) - spacing(base, base.poses[0].joints)) < 1e-9);
  check('wide grip: the hands sit well outside the barbell curl grip (48 apart against 26)', spacing(wide, wide.poses[0].joints) - spacing(base, base.poses[0].joints) > 20);
  check('close grip: narrower than the standard bench press grip (30 apart against 52)', Math.abs(spacing(close, close.poses[0].joints) - 30) < 1e-6 && spacing(benchBase, benchBase.poses[0].joints) - spacing(close, close.poses[0].joints) > 20);
  check('close grip: elbows close to the ribs and the bar down to the lower chest', close.poses.every((p) => p.joints.tuck <= 30) && close.poses.some((p) => p.joints.press === 0));
  // The usual grip is the same as no grip, and a grip draws no extra hand marks.
  const curlTop = render(base, base.poses[2].joints, { id: 'p' });
  check('setting the barbell curl\'s usual grip draws it exactly the same', render({ ...base, grip: { width: 'shoulder', palms: 'up' } }, base.poses[2].joints, { id: 'p' }) === curlTop);
  check('setting the bench press\'s usual grip draws it exactly the same', render({ ...benchBase, grip: { width: 'standard', palms: 'down' } }, benchBase.poses[2].joints, { id: 'p' }) === render(benchBase, benchBase.poses[2].joints, { id: 'p' }));
  check('palms are described, not drawn: reverse and palms-up curls look the same', render(rev, rev.poses[2].joints, { id: 'p' }) === curlTop);
  // Layering: the near plates are closer to the camera than the near hand, so they are
  // drawn after it; the bar runs through the hand.
  const layered = (g) => g.poses.every((p) => { const svg = render(g, p.joints, { id: 'l' }); const fist = svg.indexOf('class="g-fist"'); return fist > 0 && svg.indexOf('class="g-barbell"', fist) > fist && svg.lastIndexOf('class="g-metal"') > fist; });
  check('every barbell guide draws the near plates in front of the near hand', ['barbell-curl', 'deadlift', 'back-squat', 'overhead-press', 'barbell-bench-press'].every((slug) => layered(load(`web/guides/${slug}.json`))) && [rev, wide, close].every(layered));
  const bad = (grip, g = base) => problems({ ...g, grip }, { slugs });
  check('a grip width the rig has not got, odd palms, extra keys, or a grip without a barbell are reported',
    bad({ width: 'close', palms: 'up' }).some((e) => /grip width must be "shoulder" or "wide"/.test(e))
    && bad({ width: 'shoulder', palms: 'sideways' }).some((e) => /palms must be/.test(e))
    && bad({ width: 'shoulder', palms: 'up', thumbs: 'out' }).some((e) => /only width and palms/.test(e))
    && bad({ width: 'shoulder', palms: 'up' }, JSON.parse(read('web/guides/hammer-curl.json'))).some((e) => /only for a barbell/.test(e)));
  check('the grip table covers the standing, seated and bench barbell rigs', Object.keys(GRIPS).join() === 'grounded-side-v1,seated-bench-v1,supine-barbell-v1');
}

console.log('Dumbbell plate in front of the hand as the palm turns (#355)');
{
  const curl = JSON.parse(read('web/guides/dumbbell-curl.json'));
  const turned = curl.poses.filter((p) => (p.joints.supination ?? 0) > 0);
  const fistBeforePlate = (svg) => { const plate = svg.indexOf('class="g-dumbbell-near"'); return plate > 0 && svg.lastIndexOf('class="g-body"', plate) > svg.indexOf('class="g-dumbbell"'); };
  check(`curl: once the palm turns, the near plate is drawn over the fist (${turned.length} poses)`, turned.length >= 2 && turned.every((p) => fistBeforePlate(render(curl, p.joints, { id: 'd' }))));
  check('curl: with the palm facing the thigh the dumbbell is drawn whole, behind the fist, as before', curl.poses.filter((p) => !(p.joints.supination > 0)).every((p) => !render(curl, p.joints, { id: 'd' }).includes('g-dumbbell-near')));
  const hammer = JSON.parse(read('web/guides/hammer-curl.json'));
  check('the hammer curl (palm never turns) renders exactly as its committed previews', hammer.poses.every((p) => `${render(hammer, p.joints, { id: `hammer-curl-${p.id}`, arrowDir: p.arrow, label: `${hammer.title}, ${p.label}: ${p.description}` })}\n` === read(`docs/guides/hammer-curl/${p.id}.svg`)));
}

console.log('Bench and floor presses (#315)');
{
  const sample = (slug) => JSON.parse(read(`docs/guides/samples/${slug}.json`));
  const frames = (g) => {
    const rig = RIGS3D[g.rig];
    const out = [];
    for (let k = 0; k < g.poses.length; k++) for (let i = 0; i < 10; i++) out.push(pose3d(rig, between(rig, g.poses[k].joints, g.poses[(k + 1) % g.poses.length].joints, ease(i / 10)), g));
    return out;
  };
  const at = (g, id) => pose3d(RIGS3D[g.rig], g.poses.find((p) => p.id === id).joints, g);
  const deg = (v) => (Math.atan2(v[1], -v[0]) * 180) / Math.PI;
  const floor = sample('dumbbell-floor-press');
  check('floor press: back and hips on the floor, feet planted, knees up', frames(floor).every(({ P, contacts }) => ['back on the floor', 'hips on the floor', 'near foot on the floor', 'far foot on the floor'].every((n) => contacts.some((c) => c.name === n && dist3(c.at, c.target) < 1e-9)) && P.nearKnee[1] > 40));
  check('floor press: at the bottom the upper arms rest on the floor, not in it', (() => { const { P } = at(floor, 'bottom'); return [P.nearElbow, P.farElbow].every((e) => e[1] >= 4 && e[1] < 6); })() && checkLoop(floor).sink === 0);
  const sunk = structuredClone(floor);
  Object.assign(sunk.poses[1].joints, { near_shoulder: 110, near_tuck: 20 });
  check('floor press: an elbow pushed into the floor is reported', problems(sunk, { slugs }).some((e) => /near elbow goes .* into the floor/.test(e)), problems(sunk, { slugs }).join('; '));
  const one = sample('one-arm-dumbbell-floor-press');
  check('one dumbbell: only the near hand holds it, and the far arm rests on the floor', frames(one).every(({ P, held }) => held.length === 1 && held[0].id === 'dumbbell-v1' && held[0].hand === P.nearHand && P.farHand[1] >= 4 && P.farHand[1] < 10));
  const inc = sample('incline-dumbbell-press');
  check('incline: the back lies along a 30-degree bench, hips on the seat, feet planted, the bench drawn', frames(inc).every(({ P, contacts }) => Math.abs(deg(v3sub(P.shoulderC, P.hip)) - 30) < 1e-9 && contacts.filter((c) => /on the bench|on the floor/.test(c.name)).every((c) => dist3(c.at, c.target) < 1e-9)) && render(inc, inc.poses[0].joints, { id: 'i' }).includes('g-bench'));
  const incBar = sample('incline-barbell-press');
  check('incline barbell: both hands on the bar from the upper chest to lockout over the shoulders', frames(incBar).every(({ contacts }) => contacts.filter((c) => /hand on the bar/.test(c.name)).length === 2 && contacts.every((c) => dist3(c.at, c.target) < 0.05)) && (() => { const top = at(incBar, 'top'); return top.held[0].center[1] - top.P.shoulderC[1] > 45; })());
  const squeeze = sample('dumbbell-squeeze-press');
  check('squeeze press: palms facing, handles along the body, dumbbells pressed together the whole way', frames(squeeze).every(({ P, held }) => held.length === 2 && held.every((h) => Math.abs(h.axis[0]) > 0.99) && Math.abs(Math.abs(P.nearHand[2] - P.farHand[2]) - 17) < 2));
  const alt = sample('alternating-dumbbell-bench-press');
  check('alternating press: each arm lowers on its own while the other stays up', (() => { const a = at(alt, 'top'); const b = at(alt, 'near'); const c = at(alt, 'far'); return dist3(a.P.farHand, b.P.farHand) < 1e-9 && dist3(a.P.nearHand, c.P.nearHand) < 1e-9 && a.P.nearHand[1] - b.P.nearHand[1] > 20 && a.P.farHand[1] - c.P.farHand[1] > 20; })());
  const tate = sample('tate-press');
  check('Tate press: elbows flared out wider than the dumbbells, which come down to the chest', (() => { const { P } = at(tate, 'chest'); return Math.abs(P.nearElbow[2]) > Math.abs(P.nearHand[2]) + 15 && P.nearHand[1] - P.nearShoulder[1] < 20; })());
  const rev = sample('reverse-grip-bench-press');
  check('reverse-grip bench: palms up, a little wider than shoulder width (38 apart)', rev.grip.palms === 'up' && Math.abs(dist3(at(rev, 'top').P.nearHand, at(rev, 'top').P.farHand) - 38) < 1e-6);
  const sap = sample('single-arm-dumbbell-press');
  check('single-arm standing press: one dumbbell, pressed overhead, the free arm hanging still at the side', (() => { const fr = frames(sap); const r = at(sap, 'rack'); const o = at(sap, 'overhead'); return fr.every(({ held, P }) => held.length === 1 && dist3(P.farHand, fr[0].P.farHand) < 1e-9 && P.farHand[1] < P.hip[1] + 5) && o.P.nearHand[1] > o.P.shoulderC[1] + 55 && Math.abs(r.P.nearHand[1] - r.P.shoulderC[1]) < 15; })());
  const twoSupports = { ...inc, equipment: ['incline-bench-v1', 'flat-bench-v1', 'dumbbell-pair-v1'] };
  check('a lying guide needs exactly one support, and one dumbbell or a pair', problems(twoSupports, { slugs }).some((e) => /exactly one support/.test(e)) && problems({ ...one, equipment: ['floor-v1', 'dumbbell-v1', 'dumbbell-pair-v1'] }, { slugs }).some((e) => /not both/.test(e)));
  check('a dumbbell grip takes only palms "across" or "neutral"', problems({ ...squeeze, grip: { palms: 'up' } }, { slugs }).some((e) => /dumbbell grip palms/.test(e)) && problems({ ...squeeze, grip: { palms: 'neutral', width: 'wide' } }, { slugs }).some((e) => /only palms/.test(e)));
}

console.log('Seated, incline and preacher curls, and the EZ bar (#320)');
{
  const sample = (slug) => JSON.parse(read(`docs/guides/samples/${slug}.json`));
  const frames = (g) => {
    const rig = RIGS3D[g.rig];
    const out = [];
    for (let k = 0; k < g.poses.length; k++) for (let i = 0; i < 10; i++) out.push(pose3d(rig, between(rig, g.poses[k].joints, g.poses[(k + 1) % g.poses.length].joints, ease(i / 10)), g));
    return out;
  };
  const at = (g, id) => pose3d(RIGS3D[g.rig], g.poses.find((p) => p.id === id).joints, g);
  const holds = (g, names) => frames(g).every(({ contacts }) => names.every((n) => contacts.some((c) => c.name === n && dist3(c.at, c.target) < 1e-9)));
  const seated = sample('seated-dumbbell-curl');
  check('seated curl: hips on the bench, feet planted, a dumbbell in each hand, torso upright', holds(seated, ['hips on the bench', 'near foot on the floor', 'far foot on the floor']) && frames(seated).every(({ held }) => held.length === 2) && seated.poses.every((p) => (p.joints.torso ?? 0) === 0));
  const inc = sample('incline-dumbbell-curl');
  check('incline curl: the back stays on the 45-degree pad, the arm hangs straight down behind the torso line at the start', holds(inc, ['back on the pad', 'hips on the bench']) && (() => { const { P } = at(inc, 'setup'); return Math.abs(P.nearElbow[0] - P.nearShoulder[0]) < 1e-9 && P.nearShoulder[0] < P.hip[0] - 30; })());
  const leaves = structuredClone(inc);
  leaves.poses[1].joints.torso = -30;
  check('incline: sitting up off the pad is reported', problems(leaves, { slugs }).some((e) => /back on the pad drifts/.test(e)), problems(leaves, { slugs }).join('; '));
  const hammer = sample('incline-hammer-curl');
  check('incline hammer: the neutral grip stays neutral (handle front to back) the whole way; the incline curl turns palm up', frames(hammer).every(({ held }) => Math.abs(held[0].axis[2]) < 0.01) && frames(inc).every(({ held }) => held[0].axis[2] > 0.99));
  const preacher = sample('ez-bar-preacher-curl');
  check('preacher: both upper arms stay on the pad while the elbows bend', holds(preacher, ['near elbow on the preacher pad', 'near upper arm on the preacher pad', 'far elbow on the preacher pad', 'far upper arm on the preacher pad']) && at(preacher, 'top').P.nearHand[1] > at(preacher, 'bottom').P.nearHand[1] + 30);
  const lifted = structuredClone(preacher);
  lifted.poses[1].joints.shoulder = 60;
  check('preacher: lifting the upper arms off the pad is reported', problems(lifted, { slugs }).some((e) => /on the preacher pad drifts/.test(e)), problems(lifted, { slugs }).join('; '));
  check('preacher: the pad is drawn', render(preacher, preacher.poses[0].joints, { id: 'p' }).includes('g-bench'));
  const conc = sample('concentration-curl');
  const toThigh = (P) => { const a = P.nearHip; const b = P.nearKnee; const ab = [b[0] - a[0], b[1] - a[1]]; const t = Math.max(0, Math.min(1, ((P.nearElbow[0] - a[0]) * ab[0] + (P.nearElbow[1] - a[1]) * ab[1]) / (ab[0] ** 2 + ab[1] ** 2))); return Math.hypot(P.nearElbow[0] - (a[0] + ab[0] * t), P.nearElbow[1] - (a[1] + ab[1] * t)); };
  check('concentration curl: leaning forward with the elbow braced at the thigh (arm and thigh touching in the side view) and the upper arm still', conc.poses.every((p) => p.joints.torso >= 25) && frames(conc).every(({ P }) => toThigh(P) < 13) && dist3(at(conc, 'bottom').P.nearElbow, at(conc, 'top').P.nearElbow) < 1e-9);
  const ez = sample('ez-bar-curl');
  const ezClose = sample('close-grip-ez-bar-curl');
  const gap = (g) => dist3(at(g, 'setup').P.nearHand, at(g, 'setup').P.farHand);
  check('EZ bar: hands on the outer bends (30 apart) or the inner bends (18 apart), both on the bar the whole way', Math.abs(gap(ez) - 30) < 1e-6 && Math.abs(gap(ezClose) - 18) < 1e-6 && holds(ez, ['near hand on the bar', 'far hand on the bar']) && holds(ezClose, ['near hand on the bar', 'far hand on the bar']));
  check('EZ bar: drawn bent, with the plates in front of the near hand', (() => { const svg = render(ez, ez.poses[0].joints, { id: 'e' }); return svg.includes('g-ez') && svg.includes('<polyline') && svg.lastIndexOf('g-metal') > svg.indexOf('g-fist'); })());
  check('EZ bar on the seated rig needs one support and one load', problems({ ...preacher, equipment: ['preacher-bench-v1', 'flat-bench-v1', 'ez-bar-v1'] }, { slugs }).some((e) => /exactly one support/.test(e)) && problems({ ...preacher, equipment: ['preacher-bench-v1', 'ez-bar-v1', 'barbell-v1'] }, { slugs }).some((e) => /exactly one load/.test(e)));
  check('an EZ bar grip is "standard" or "close"', problems({ ...ez, grip: { width: 'wide', palms: 'up' } }, { slugs }).some((e) => /EZ bar grip width/.test(e)));
  const waiter = sample('waiter-curl');
  check('waiter curl: one dumbbell held upright under both palms, curled from the thighs toward the chin', frames(waiter).every(({ P, held }) => held.length === 1 && held[0].axis.join() === '0,1,0' && dist3(P.nearHand, P.farHand) < 8 && held[0].center[1] < held[0].hand[1]) && at(waiter, 'top').P.nearHand[1] > at(waiter, 'setup').P.nearHand[1] + 40);
  const neutralPair = { ...seated, grip: { palms: 'neutral' } };
  check('a neutral grip turns paired dumbbells front to back, square to the forearm, on the seated and standing rigs', frames(neutralPair).every(({ held }) => held.every((h) => Math.abs(h.axis[2]) < 1e-9)) && frames({ ...neutralPair, rig: 'grounded-side-v1', equipment: ['dumbbell-pair-v1'] }).every(({ held }) => held.every((h) => Math.abs(h.axis[2]) < 1e-9)));
}

console.log('Overhead presses, raises and the kettlebell (#316)');
{
  const sample = (slug) => JSON.parse(read(`docs/guides/samples/${slug}.json`));
  const frames = (g) => {
    const rig = RIGS3D[g.rig];
    const out = [];
    for (let k = 0; k < g.poses.length; k++) for (let i = 0; i < 10; i++) out.push(pose3d(rig, between(rig, g.poses[k].joints, g.poses[(k + 1) % g.poses.length].joints, ease(i / 10)), g));
    return out;
  };
  const at = (g, id) => pose3d(RIGS3D[g.rig], g.poses.find((p) => p.id === id).joints, g);
  const kb = sample('kettlebell-press');
  check('kettlebell: one bell, its handle in the near hand and the bell resting behind the forearm, the free arm still', frames(kb).every(({ P, held }) => {
    const h = held[0];
    const f = v3unit(v3sub(P.nearHand, P.nearElbow));
    const back = [-f[1], f[0], 0];
    const rel = v3sub(h.center, P.nearHand);
    return held.length === 1 && h.id === 'kettlebell-v1' && h.hand === P.nearHand && rel[0] * back[0] + rel[1] * back[1] > 8 && Math.abs(dist3(h.center, h.hand) - Math.hypot(9, 5)) < 1e-9;
  }) && (() => { const fr = frames(kb); return fr.every(({ P }) => dist3(P.farHand, fr[0].P.farHand) < 1e-9); })());
  check('kettlebell: drawn as a bell with a handle, not as a dumbbell, and pressed from the shoulder to overhead', (() => { const svg = render(kb, kb.poses[0].joints, { id: 'k' }); return svg.includes('g-kettlebell') && !svg.includes('g-dumbbell'); })() && at(kb, 'overhead').P.nearHand[1] > at(kb, 'overhead').P.shoulderC[1] + 55 && Math.abs(at(kb, 'rack').P.nearHand[1] - at(kb, 'rack').P.shoulderC[1]) < 15);
  for (const slug of ['seated-dumbbell-press', 'seated-barbell-shoulder-press']) {
    const g = sample(slug);
    check(`${slug}: back on a nearly upright pad and feet planted the whole way, pressing from the shoulders to overhead`, frames(g).every(({ contacts }) => ['back on the pad', 'hips on the bench', 'near foot on the floor', 'far foot on the floor'].every((n) => contacts.some((c) => c.name === n && dist3(c.at, c.target) < 1e-9))) && g.poses.every((p) => p.joints.torso >= -15 && p.joints.torso < 0) && at(g, 'overhead').P.nearHand[1] > at(g, 'overhead').P.shoulderC[1] + 55);
  }
  for (const slug of ['barbell-front-raise', 'dumbbell-front-raise']) {
    const g = sample(slug);
    const top = at(g, 'raise').P;
    check(`${slug}: nearly straight arms raised forward to shoulder height`, g.poses.every((p) => p.joints.elbow <= 15) && Math.abs(top.nearHand[1] - top.nearShoulder[1]) < 8 && top.nearHand[0] > top.nearShoulder[0] + 55);
  }
  const ctp = sample('biceps-curl-to-shoulder-press');
  check('curl to press: from the sides, curled to the shoulders, then pressed overhead', at(ctp, 'sides').P.nearHand[1] < at(ctp, 'sides').P.hip[1] + 10 && Math.abs(at(ctp, 'curl').P.nearHand[1] - at(ctp, 'curl').P.shoulderC[1]) < 15 && at(ctp, 'press').P.nearHand[1] > at(ctp, 'press').P.shoulderC[1] + 55);
  const stp = sample('dumbbell-squat-to-shoulder-press');
  check('squat to press: feet planted, dumbbells at the shoulders in the squat, overhead at the top', frames(stp).every(({ contacts }) => contacts.every((c) => dist3(c.at, c.target) < 1e-9)) && at(stp, 'squat').P.hip[1] < at(stp, 'rack').P.hip[1] - 25 && Math.abs(at(stp, 'squat').P.nearHand[1] - at(stp, 'squat').P.shoulderC[1]) < 15 && at(stp, 'press').P.nearHand[1] > at(stp, 'press').P.shoulderC[1] + 55);
  const atw = sample('around-the-world');
  check('around the world: lying on the bench, nearly straight arms sweep from the hips to over the head and back', (() => { const h = at(atw, 'hips').P; const o = at(atw, 'overhead').P; return h.nearHand[0] > h.hip[0] - 15 && o.nearHand[0] < o.shoulderC[0] - 25 && atw.poses.every((p) => p.joints.near_elbow <= 15 && p.joints.near_elbow === p.joints.far_elbow); })() && frames(atw).every(({ contacts }) => contacts.every((c) => dist3(c.at, c.target) < 1e-9)));
}

console.log('Standing front rig: arms out of the side plane (#362)');
{
  const sample = (slug) => JSON.parse(read(`docs/guides/samples/${slug}.json`));
  const frames = (g) => {
    const rig = RIGS3D[g.rig];
    const out = [];
    for (let k = 0; k < g.poses.length; k++) for (let i = 0; i < 10; i++) out.push(pose3d(rig, between(rig, g.poses[k].joints, g.poses[(k + 1) % g.poses.length].joints, ease(i / 10)), g));
    return out;
  };
  const at = (g, id) => pose3d(RIGS3D[g.rig], g.poses.find((p) => p.id === id).joints, g).P;
  const lr = sample('dumbbell-lateral-raise');
  check('lateral raise: the dumbbell goes out to the side to shoulder height, the free arm stays down', (() => { const t = at(lr, 'raise'); return Math.abs(t.nearHand[1] - t.nearShoulder[1]) < 10 && t.nearShoulder[0] - t.nearHand[0] > 55 && Math.abs(t.nearHand[2]) < 15; })() && (() => { const fr = frames(lr); return fr.every(({ P, held }) => held.length === 1 && held[0].hand === P.nearHand && dist3(P.farHand, fr[0].P.farHand) < 1e-9); })());
  const ltf = sample('lateral-to-front-raise');
  check('lateral to front: out to the sides, then around to the front at shoulder height', (() => { const l = at(ltf, 'lateral'); const a = at(ltf, 'across'); const f = at(ltf, 'front'); return l.nearShoulder[0] - l.nearHand[0] > 55 && f.nearHand[2] > 55 && Math.abs(f.nearHand[0] - f.nearShoulder[0]) < 12 && [l, a, f].every((p) => Math.abs(p.nearHand[1] - p.nearShoulder[1]) < 10); })());
  const ur = sample('barbell-upright-row');
  check('upright row: a level bar across both hands, pulled to mid-chest with the elbows above the hands', frames(ur).every(({ held, P }) => Math.abs(held[0].axis[0]) > 0.999 && dist3(held[0].center, v3mid(P.nearHand, P.farHand)) < 1e-9) && (() => { const t = at(ur, 'top'); return t.nearElbow[1] > t.nearHand[1] + 4 && Math.abs(t.nearHand[1] - (t.shoulderC[1] - 16)) < 4 && Math.abs(t.nearHand[0] + 13) < 2; })());
  const cuban = sample('cuban-rotation');
  check('Cuban rotation: upper arms held out at shoulder height while the forearms turn from down to up', (() => { const d = at(cuban, 'down'); const u2 = at(cuban, 'up'); return dist3(d.nearElbow, u2.nearElbow) < 1e-9 && Math.abs(d.nearElbow[1] - d.nearShoulder[1]) < 3 && d.nearHand[1] < d.nearElbow[1] - 25 && u2.nearHand[1] > u2.nearElbow[1] + 25; })());
  const arnold = sample('arnold-press');
  check('Arnold press: elbows start in front, move out to the sides, and finish overhead', (() => { const st = at(arnold, 'start'); const tu = at(arnold, 'turn'); const ov = at(arnold, 'overhead'); return st.nearElbow[2] > 20 && Math.abs(tu.nearElbow[0] - tu.shoulderC[0]) > 30 && ov.nearHand[1] > ov.shoulderC[1] + 55; })());
  const cross = sample('cross-body-hammer-curl');
  check('cross-body hammer curl: the upper arm stays at the side while the dumbbell curls across toward the opposite shoulder', (() => { const s0 = at(cross, 'setup'); const t = at(cross, 'top'); return dist3(s0.nearElbow, t.nearElbow) < 1e-9 && t.nearHand[0] > -6 && t.nearHand[1] > t.nearElbow[1] + 15; })() && frames(cross).every(({ held }) => held[0].id === 'dumbbell-v1'));
  const nm = sample('no-money-curl');
  check('no-money curl: elbows bent at the sides, the forearms rotate outward without curling', (() => { const i = at(nm, 'in'); const o = at(nm, 'out'); return dist3(i.nearElbow, o.nearElbow) < 1e-9 && i.nearHand[0] - o.nearHand[0] > 20 && Math.abs(i.nearHand[1] - o.nearHand[1]) < 1e-6 && o.farHand[0] - i.farHand[0] > 20; })());
  check('the front figure is drawn facing the camera, with its own body and no side-view parts', (() => { const svg = render(cuban, cuban.poses[0].joints, { id: 'f' }); return svg.startsWith('<svg') && !/style=|NaN/.test(svg) && (svg.match(/class="g-body"/g) || []).length >= 10; })());
  check('the front rig holds at most one load', problems({ ...lr, equipment: ['dumbbell-v1', 'barbell-v1'] }, { slugs }).some((e) => /at most one load/.test(e)));
}

console.log('Rows, pullovers and shrugs (#319)');
{
  const sample = (slug) => JSON.parse(read(`docs/guides/samples/${slug}.json`));
  const frames = (g) => {
    const rig = RIGS3D[g.rig];
    const out = [];
    for (let k = 0; k < g.poses.length; k++) for (let i = 0; i < 10; i++) out.push(pose3d(rig, between(rig, g.poses[k].joints, g.poses[(k + 1) % g.poses.length].joints, ease(i / 10)), g));
    return out;
  };
  const at = (g, id) => pose3d(RIGS3D[g.rig], g.poses.find((p) => p.id === id).joints, g);
  const holdAll = (g) => frames(g).every(({ contacts }) => contacts.every((c) => dist3(c.at, c.target) < 0.05));
  const row = sample('barbell-row');
  check('barbell row: hinged near parallel, the bar hangs then comes up toward the lower ribs', row.poses.every((p) => p.joints.torso >= 75) && at(row, 'pull').held[0].center[1] - at(row, 'reach').held[0].center[1] > 20);
  const pendlay = sample('pendlay-row');
  check('Pendlay row: the bar starts on the floor (plates resting, not sunk)', Math.abs(at(pendlay, 'floor').held[0].center[1] - 20) < 1.5 && checkLoop(pendlay).floor <= 0.5);
  const unsup = sample('one-arm-unsupported-dumbbell-row');
  check('unsupported one-arm row: staggered feet, the free hand braced on the front thigh, one dumbbell rowed', holdAll(unsup) && frames(unsup).every(({ contacts, P }) => contacts.some((c) => c.name === 'free hand on the thigh') && P.farAnkle[0] > P.nearAnkle[0] + 10) && at(unsup, 'pull').P.nearHand[1] - at(unsup, 'reach').P.nearHand[1] > 15);
  const kbRow = sample('kettlebell-row');
  check('kettlebell row: the bell hangs from the hand while rowing, never on the floor', frames(kbRow).every(({ P, held }) => held[0].id === 'kettlebell-v1' && held[0].center[1] < P.nearHand[1] && Math.abs(dist3(held[0].center, held[0].hand) - 12) < 1e-6));
  const kbPress = JSON.parse(read('web/guides/kettlebell-press.json'));
  check('kettlebell press: the bell still rests on the back of the forearm, as shipped', frames(kbPress).every(({ held }) => Math.abs(dist3(held[0].center, held[0].hand) - Math.hypot(9, 5)) < 1e-9));
  const chest = sample('chest-supported-row');
  check('chest-supported row: chest and stomach stay on the pad while both dumbbells row', holdAll(chest) && frames(chest).every(({ contacts }) => ['chest on the pad', 'stomach on the pad'].every((n) => contacts.some((c) => c.name === n))) && render(chest, chest.poses[0].joints, { id: 'c' }).includes('g-bench'));
  const lift = structuredClone(chest);
  lift.poses[1].joints.torso = 30;
  check('chest-supported row: lifting the chest off the pad is reported', problems(lift, { slugs }).some((e) => /on the pad drifts/.test(e)));
  const shrug = sample('barbell-shrug');
  check('shrugs: the shoulders rise straight up and the bar with them, arms straight', (() => { const a = at(shrug, 'hold'); const b = at(shrug, 'shrug'); return Math.abs(b.P.nearShoulder[1] - a.P.nearShoulder[1] - 6) < 1e-9 && Math.abs(b.held[0].center[1] - a.held[0].center[1] - 6) < 1e-6 && dist3(a.P.shoulderC, b.P.shoulderC) < 1e-9; })());
  for (const slug of ['smith-machine-bent-over-row', 'smith-machine-behind-the-back-shrug']) {
    const g = sample(slug);
    const fr = frames(g);
    check(`${slug}: the bar stays on the Smith rails (straight up and down) with both hands on it`, holdAll(g) && fr.every(({ held }) => Math.abs(held[0].center[0] - fr[0].held[0].center[0]) < 1e-9) && render(g, g.poses[0].joints, { id: 's' }).includes('g-bench'));
  }
  check('behind-the-back shrug: the bar is behind the thighs', (() => { const { P, held } = at(sample('smith-machine-behind-the-back-shrug'), 'hold'); return held[0].center[0] < P.nearKnee[0] - 5; })());
  const pull = sample('dumbbell-pullover');
  check('dumbbell pullover: one dumbbell in both hands, from over the chest to behind the head in an arc', frames(pull).every(({ held }) => held.length === 1 && held[0].id === 'dumbbell-goblet-v1') && (() => { const o = at(pull, 'over').P; const s2 = at(pull, 'stretch').P; return o.nearHand[1] > o.shoulderC[1] + 50 && s2.nearHand[0] < s2.shoulderC[0] - 40 && Math.abs(dist3(s2.nearHand, s2.nearShoulder) - dist3(o.nearHand, o.nearShoulder)) < 1e-6; })());
  for (const [slug, half] of [['ez-bar-pullover', 15], ['ez-bar-pjr-pullover', 9]]) {
    const g = sample(slug);
    check(`${slug}: hands on the EZ bar's ${half === 15 ? 'outer' : 'inner'} bends the whole way`, holdAll(g) && frames(g).every(({ P }) => Math.abs(P.nearHand[2] - half) < 0.05));
  }
  check('PJR pullover: elbows bend and the upper arms move back, the bar going behind the head', (() => { const b = at(sample('ez-bar-pjr-pullover'), 'behind').P; return b.nearElbow[1] > b.nearHand[1] && b.nearHand[0] < b.shoulderC[0] - 10; })());
  check('the brace, rails and loads are validated', problems({ ...unsup, equipment: ['dumbbell-pair-v1', 'thigh-brace-v1'] }, { slugs }).some((e) => /thigh-brace-v1/.test(e)) && problems({ ...shrug, equipment: ['dumbbell-pair-v1', 'smith-v1'] }, { slugs }).some((e) => /smith-v1 needs barbell-v1/.test(e)) && problems({ ...pull, equipment: ['flat-bench-v1', 'dumbbell-goblet-v1', 'ez-bar-v1'] }, { slugs }).some((e) => /exactly one load/.test(e)));
}

console.log('Hinges, swings, thrusts and bridges (#326)');
{
  const sample = (slug) => JSON.parse(read(`docs/guides/samples/${slug}.json`));
  const frames = (g) => {
    const rig = RIGS3D[g.rig];
    const out = [];
    for (let k = 0; k < g.poses.length; k++) for (let i = 0; i < 10; i++) out.push(pose3d(rig, between(rig, g.poses[k].joints, g.poses[(k + 1) % g.poses.length].joints, ease(i / 10)), g));
    return out;
  };
  const at = (g, id) => pose3d(RIGS3D[g.rig], g.poses.find((p) => p.id === id).joints, g);
  const holdAll = (g) => frames(g).every(({ contacts }) => contacts.every((c) => dist3(c.at, c.target) < 0.05));
  const all = ['kettlebell-swing', 'kettlebell-suitcase-deadlift', 'cable-pull-through', 'smith-machine-stiff-legged-deadlift', 'barbell-hip-thrust', 'hip-thrust', 'dumbbell-hip-thrust', 'barbell-glute-bridge', 'seated-back-extension-machine'];
  check('every #326 rig sample passes the guide checks', all.every((slug) => problems(sample(slug), { slugs }).length === 0), all.map((slug) => problems(sample(slug), { slugs }).join('; ')).filter(Boolean).join(' | '));

  const swing = sample('kettlebell-swing');
  check('kettlebell swing: one bell in both hands, hanging on along the line of the arms, never in the floor', frames(swing).every(({ P, held }) => held.length === 1 && held[0].id === 'kettlebell-two-hand-v1' && Math.abs(P.nearHand[2] - P.farHand[2]) < 7
    && (() => { const mid = v3mid(P.nearHand, P.farHand); const arm = v3unit(v3sub(mid, v3mid(P.nearElbow, P.farElbow))); const f = v3unit(v3sub(held[0].center, mid)); return Math.abs(dist3(held[0].center, mid) - 12) < 1e-6 && f[0] * arm[0] + f[1] * arm[1] + f[2] * arm[2] > 0.999; })()) && checkLoop(swing).floor <= 0.5);
  check('kettlebell swing: the bell goes back between the thighs, then floats to about chest height', (() => { const b = at(swing, 'back'); const f = at(swing, 'float'); return b.held[0].center[0] < b.P.nearKnee[0] + 4 && Math.abs(b.held[0].center[2]) < 1 && Math.abs(f.held[0].center[1] - f.P.shoulderC[1]) < 12; })());
  const suitcase = sample('kettlebell-suitcase-deadlift');
  check('suitcase deadlift: the bell hangs at the side and rests on the floor at the bottom, not in it', (() => { const b = at(suitcase, 'bottom'); return b.held[0].id === 'kettlebell-v1' && Math.abs(b.held[0].center[1] - 9) < 1.5 && b.held[0].center[2] > 8 && checkLoop(suitcase).floor <= 0.5; })());
  const pull = sample('cable-pull-through');
  check('cable pull-through: both hands on one rope between the legs, the cable running back to a low pulley', frames(pull).every(({ P, held }) => held.length === 1 && held[0].id === 'cable-low-v1' && Math.abs(held[0].center[2]) < 1 && held[0].center[0] > -60) && render(pull, pull.poses[0].joints, { id: 'p' }).includes('g-cable') && at(pull, 'hinge').held[0].center[0] < at(pull, 'hinge').P.nearKnee[0]);
  const sldl = sample('smith-machine-stiff-legged-deadlift');
  check('Smith stiff-legged deadlift: hinged with soft knees, the bar straight up and down on the rails with both hands on it', holdAll(sldl) && (() => { const fr = frames(sldl); return fr.every(({ held }) => Math.abs(held[0].center[0] - fr[0].held[0].center[0]) < 1e-9); })() && sldl.poses.every((p) => p.joints.knee <= 20) && at(sldl, 'hinge').P.shoulderC[1] < at(sldl, 'top').P.shoulderC[1] - 20);

  for (const slug of ['barbell-hip-thrust', 'hip-thrust', 'dumbbell-hip-thrust']) {
    const g = sample(slug);
    check(`${slug}: upper back on the bench, feet planted, hands on the load, hips rising to level with the shoulders`, holdAll(g) && frames(g).every(({ contacts }) => contacts.some((c) => c.name === 'upper back on the bench')) && (() => { const b = at(g, 'bottom'); const t = at(g, 'top'); return Math.abs(t.P.hip[1] - t.P.nearShoulder[1]) < 2 && t.P.hip[1] - b.P.hip[1] > 20 && render(g, g.poses[0].joints, { id: 'h' }).includes('g-bench'); })());
  }
  check('dumbbell hip thrust: one dumbbell across the hips', frames(sample('dumbbell-hip-thrust')).every(({ held, P }) => held.length === 1 && held[0].id === 'dumbbell-v1' && held[0].center[1] > P.hip[1]));
  const bridge = sample('barbell-glute-bridge');
  check('glute bridge: shoulders on the floor, the bar resting on the hips, plates on (not in) the floor at the bottom', holdAll(bridge) && frames(bridge).every(({ contacts }) => contacts.some((c) => c.name === 'upper back on the floor')) && at(bridge, 'top').P.hip[1] - at(bridge, 'bottom').P.hip[1] > 15 && checkLoop(bridge).floor <= 0.5);
  const thrustOnly = sample('barbell-hip-thrust');
  check('the thrust rig wants one support and one load', problems({ ...thrustOnly, equipment: ['flat-bench-v1', 'floor-v1', 'barbell-v1'] }, { slugs }).some((e) => /exactly one support/.test(e)) && problems({ ...thrustOnly, equipment: ['flat-bench-v1'] }, { slugs }).some((e) => /exactly one load/.test(e)));

  const backExt = sample('seated-back-extension-machine');
  check('seated back extension: the pad stays on the upper back from forward to upright, no load', holdAll(backExt) && frames(backExt).every(({ contacts, held }) => held.length === 0 && contacts.some((c) => c.name === 'upper back on the pad')) && backExt.poses[0].joints.torso > backExt.poses[1].joints.torso + 30 && render(backExt, backExt.poses[0].joints, { id: 'b' }).includes('g-machine'));
  check('the back extension machine refuses a load', problems({ ...backExt, equipment: ['back-extension-v1', 'dumbbell-v1'] }, { slugs }).some((e) => /takes no load/.test(e)));
}

console.log('Leg machines and calf raises (#325)');
{
  const load = (slug) => JSON.parse(read(`web/guides/${slug}.json`));
  const rig = RIGS3D['legs-side-v1'];
  const at = (g, joints) => pose3d(rig, joints, g);
  const ang = (a, b, c) => { const u = v3sub(a, b); const v = v3sub(c, b); return (Math.acos((u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) / (Math.hypot(...u) * Math.hypot(...v))) * 180) / Math.PI; };
  // Presses: the hips stay put, the knee bend is what was asked, and the plate follows the feet.
  for (const slug of ['leg-press', 'plate-loaded-leg-press']) {
    const g = load(slug);
    const a = at(g, { knee: 14 });
    const b = at(g, { knee: 96 });
    check(`${slug}: the hips stay on the seat and the knees bend as posed`, dist3(a.P.hip, b.P.hip) < 1e-9 && Math.abs(180 - ang(b.P.nearHip, b.P.nearKnee, b.P.nearAnkle) - 96) < 0.01);
    check(`${slug}: the footplate comes toward the hips as the knees bend`, b.legs.plate.s < a.legs.plate.s - 20 && [a, b].every((r) => r.contacts.every((c) => dist3(c.at, c.target) < 0.05)));
  }
  // The calf raise on the leg press: only the ankles move; the sled goes with the balls of the feet.
  const lpc = load('leg-press-calf-raise');
  const lo = at(lpc, { knee: 10, heel: -14 });
  const hi = at(lpc, { knee: 10, heel: 30 });
  check('leg press calf raise: hips, knees and ankles stay still and the plate moves away as the heels rise', dist3(lo.P.nearKnee, hi.P.nearKnee) < 1e-9 && dist3(lo.P.nearAnkle, hi.P.nearAnkle) < 1e-9 && hi.legs.plate.s > lo.legs.plate.s + 3);
  // Hack squat: the feet stay on the platform and the hips slide along the rail.
  const hack = load('hack-squat');
  const h0 = at(hack, { knee: 8 });
  const h1 = at(hack, { knee: 100 });
  const along = v3sub(h1.P.hip, h0.P.hip);
  const rail = h1.legs.rail;
  check('hack squat: feet fixed, hips lower on the rail, back parallel to it', dist3(h0.P.nearAnkle, h1.P.nearAnkle) < 1e-9 && h1.P.hip[1] < h0.P.hip[1] - 20 && Math.abs(along[0] * rail[1] - along[1] * rail[0]) < 1e-6 && Math.abs(180 - ang(h1.P.nearHip, h1.P.nearKnee, h1.P.nearAnkle) - 100) < 0.01);
  // Curls and extensions: the knee stays at the pivot and the roller rides on the shins.
  for (const slug of ['leg-curl', 'lying-leg-curl', 'leg-extension', 'home-gym-leg-extension']) {
    const g = load(slug);
    const fr = g.poses.map((p) => at(g, p.joints));
    check(`${slug}: the knee stays at the pivot and the roller stays on the shins`, fr.every((r) => dist3(r.P.nearKnee, fr[0].P.nearKnee) < 1e-9 && r.contacts.every((c) => dist3(c.at, c.target) < 0.05)) && fr.some((r) => dist3(r.legs.roller.centre, fr[0].legs.roller.centre) > 20));
  }
  const curl = at(load('leg-curl'), { knee: 90 });
  const ext = at(load('leg-extension'), { knee: 90 });
  check('a curl roller sits behind the heels, an extension roller in front of the shins', curl.legs.roller.centre[0] < curl.P.nearAnkle[0] && ext.legs.roller.centre[0] > ext.P.nearAnkle[0]);
  const band = load('band-leg-curl');
  check('band leg curl: knees, forearms and pointed toes stay on or off the floor as drawn', checkLoop(band).sink <= 0.5 && checkLoop(band).contact <= 0.05);
  // Calf raises: the ball of the foot stays on the edge; standing, the body rises with the heels.
  for (const slug of ['machine-calf-raise', 'calf-raise', 'dumbbell-calf-raise', 'seated-calf-raise', 'seated-dumbbell-calf-raise', 'seated-single-leg-calf-raise']) {
    const g = load(slug);
    const down = at(g, { heel: -14 });
    const up = at(g, { heel: 30 });
    const moved = slug.startsWith('seated') ? up.P.nearKnee[1] - down.P.nearKnee[1] : up.P.shoulderC[1] - down.P.shoulderC[1];
    check(`${slug}: the balls of the feet hold the edge while the heels rise and ${slug.startsWith('seated') ? 'the knees rise' : 'the body rises'}`, [down, up].every((r) => r.contacts.every((c) => dist3(c.at, c.target) < 0.05)) && moved > 5);
  }
  const single = at(load('seated-single-leg-calf-raise'), { heel: 30 });
  const single0 = at(load('seated-single-leg-calf-raise'), { heel: -14 });
  check('seated single-leg calf raise: only the near leg works; the far foot stays flat with one dumbbell', dist3(single.P.farKnee, single0.P.farKnee) < 1e-9 && single.held.length === 1 && single.held[0].id === 'dumbbell-v1');
  // Format rules for the rig.
  const lp = load('leg-press');
  check('legs rig: one machine only, no heel on a curl, no knee on a calf raise, no dumbbells on a machine', problems({ ...lp, equipment: ['leg-press-v1', 'hack-squat-v1'] }, { slugs }).some((e) => /exactly one leg machine/.test(e))
    && problems({ ...load('leg-curl'), poses: [{ ...load('leg-curl').poses[0], joints: { heel: 10 } }] }, { slugs }).some((e) => /heel is for calf raises/.test(e))
    && problems({ ...load('calf-raise'), poses: [{ ...load('calf-raise').poses[0], joints: { knee: 10 } }] }, { slugs }).some((e) => /knee is not used/.test(e))
    && problems({ ...lp, equipment: ['leg-press-v1', 'dumbbell-pair-v1'] }, { slugs }).some((e) => /takes no dumbbells/.test(e)));
}

console.log('Torso twists, hip machines, band walks, kickbacks and crunches (#327)');
{
  const load = (slug) => JSON.parse(read(`web/guides/${slug}.json`));
  const at = (g, joints) => pose3d(RIGS3D[g.rig], between(RIGS3D[g.rig], joints, joints, 0), g);
  const touch = (r) => r.contacts.every((c) => dist3(c.at, c.target) < 0.05);
  // Twist and bend turn and lean the chest; the hips stay square and the feet stay down.
  const twist = load('cable-standing-twist');
  const t0 = at(twist, { twist: 0, near_flex: 88 });
  const t1 = at(twist, { twist: 38, near_flex: 88 });
  check('standing twist: the shoulders turn toward the far side, the hips stay square, both hands stay on the one handle', t1.P.farShoulder[2] < t0.P.farShoulder[2] - 5 && dist3(t0.P.nearHip, t1.P.nearHip) < 1e-9 && [t0, t1].every((r) => touch(r) && dist3(r.P.nearHand, r.P.farHand) < 6));
  const chop = load('cable-wood-chop');
  const hi = at(chop, chop.poses[0].joints);
  const lo = at(chop, chop.poses[2].joints);
  check('wood chop: the handle starts above the head toward the machine and finishes low across the body', hi.held[0].center[1] > hi.P.shoulderC[1] && lo.held[0].center[1] < lo.P.shoulderC[1] - 25 && hi.held[0].center[0] > lo.held[0].center[0]);
  const bend = load('dumbbell-side-bend');
  const b0 = at(bend, { bend: 0 });
  const b1 = at(bend, { bend: -26, near_abduct: 26 });
  check('side bend: the chest leans toward the dumbbell side and the hand slides down the leg', b1.P.shoulderC[0] < b0.P.shoulderC[0] - 10 && b1.held[0].center[1] < b0.held[0].center[1] - 5 && dist3(b0.P.hip, b1.P.hip) < 1e-9);
  // Band walks: a foot only moves while it is lifted; the planted foot stays put.
  const walk = load('mini-band-lateral-walk');
  const rig = RIGS3D[walk.rig];
  const [w0, w1] = [walk.poses[0].joints, walk.poses[1].joints];
  const mid = pose3d(rig, between(rig, w0, w1, 0.5), walk).P;
  const ends = [pose3d(rig, between(rig, w0, w1, 0), walk).P, pose3d(rig, between(rig, w0, w1, 1), walk).P];
  check('lateral walk: the stepping foot lifts mid-step and lands, the other foot stays planted', mid.nearAnkle[1] > ends[0].nearAnkle[1] + 4 && Math.abs(ends[1].nearAnkle[1] - ends[0].nearAnkle[1]) < 1e-9 && dist3(mid.farAnkle, ends[0].farAnkle) < 1e-9 && ends[1].nearAnkle[0] < ends[0].nearAnkle[0] - 10);
  check('band walks: the band sits above the knees on one and at the ankles on the other', load('mini-band-lateral-walk').band === 'knees' && load('band-side-step').band === 'ankles' && checkLoop(load('band-side-step')).contact <= 0.05);
  // Hip machines: only the thighs swing on the levers, the knees on the pads.
  const abd = load('hip-abductor-machine');
  const closed = at(abd, { torso: -10, spread: 3 });
  const open = at(abd, { torso: -10, spread: 32 });
  check('hip abductor: the knees move apart with the pads, the hips and hands stay put', dist3(open.P.nearKnee, open.P.farKnee) > dist3(closed.P.nearKnee, closed.P.farKnee) + 20 && dist3(open.P.hip, closed.P.hip) < 1e-9 && dist3(open.P.nearHand, closed.P.nearHand) < 1e-9 && [open, closed].every(touch));
  // Kickback: the thigh swings about the hip at a fixed knee bend, the plate on its circle.
  const kick = load('glute-kickback-machine');
  const k0 = at(kick, kick.poses[0].joints);
  const k2 = at(kick, kick.poses[2].joints);
  const r = (k) => dist3(k.legs.kick.pivot, k.legs.kick.sole);
  check('glute kickback: the hip stays put, the foot plate stays on its lever circle, the knee rises behind', dist3(k0.P.hip, k2.P.hip) < 1e-9 && Math.abs(r(k0) - r(k2)) < 1e-6 && k2.P.nearKnee[0] < k0.P.nearKnee[0] - 20);
  // Crunches: the upper back rounds forward over a still pelvis.
  for (const slug of ['cable-crunch', 'ab-crunch-machine']) {
    const g = load(slug);
    const a = at(g, g.poses[0].joints);
    const c = at(g, g.poses[2].joints);
    check(`${slug}: the chest curls down toward the hips while the hips stay put`, dist3(a.P.hip, c.P.hip) < 1e-9 && c.P.shoulderC[1] < a.P.shoulderC[1] - 8 && touch(c));
  }
  // Format rules.
  const walkG = load('band-side-step');
  check('new rules: no knee in a side-step, a band needs a place, both hands means no far arm joints, spread needs the hip machine, hip needs the kickback machine',
    problems({ ...walkG, poses: [{ ...walkG.poses[0], joints: { knee: 10 } }] }, { slugs }).some((e) => /knee is not used/.test(e))
    && problems({ ...walkG, band: undefined }, { slugs }).some((e) => /band-loop-v1 needs/.test(e))
    && problems({ ...twist, poses: [{ ...twist.poses[0], joints: { far_flex: 30 } }] }, { slugs }).some((e) => /far arm joints are not used/.test(e))
    && problems({ ...twist, poses: [{ ...twist.poses[0], joints: { spread: 10 } }] }, { slugs }).some((e) => /spread is for hip-machine-v1/.test(e))
    && problems({ ...load('leg-press'), poses: [{ ...load('leg-press').poses[0], joints: { hip: 10 } }] }, { slugs }).some((e) => /hip is for glute-kickback-v1/.test(e))
    && problems({ ...twist, pulley: { side: 'front', height: 120 } }, { slugs }).some((e) => /low floor pulley/.test(e)));
}

console.log('Format checks catch mistakes');
// The whole body from the side (#346).
{
  const load = (slug) => JSON.parse(read(`web/guides/${slug}.json`));
  const rig = RIGS3D['body-side-v1'];
  const at = (g, joints) => pose3d(rig, joints, g);
  const touch = (r) => r.contacts.every((c) => dist3(c.at, c.target) < 0.05);
  const bridge = load('glute-bridge');
  const b0 = at(bridge, bridge.poses[0].joints);
  const b1 = at(bridge, bridge.poses[1].joints);
  const mid = at(bridge, between(rig, bridge.poses[0].joints, bridge.poses[1].joints, 0.5));
  check('glute bridge: the hips rise while the feet, hands and shoulders stay put, every frame', b1.P.hip[1] > b0.P.hip[1] + 20 && [b0, mid, b1].every(touch) && dist3(b0.P.nearAnkle, b1.P.nearAnkle) < 0.05);
  check('glute bridge: at the top the knees, hips and shoulders are nearly in one line', (() => { const u = [b1.P.hip[0] - b1.P.shoulderC[0], b1.P.hip[1] - b1.P.shoulderC[1]]; const v = [b1.P.nearKnee[0] - b1.P.hip[0], b1.P.nearKnee[1] - b1.P.hip[1]]; return Math.abs(Math.atan2(u[1], u[0]) - Math.atan2(v[1], v[0])) < 0.3; })());
  const calf = load('standing-bodyweight-calf-raise');
  const c0 = at(calf, calf.poses[0].joints);
  const c1 = at(calf, calf.poses[1].joints);
  check('calf raise: the ball of the foot stays put and the whole body rises with the heel', touch(c0) && touch(c1) && c1.P.hip[1] > c0.P.hip[1] + 5 && c1.P.nearAnkle[1] > c0.P.nearAnkle[1] + 5);
  const back = load('back-extension');
  const e0 = at(back, back.poses[0].joints);
  const e2 = at(back, back.poses[2].joints);
  check('back extension: the legs stay on the pad while the torso lowers toward the floor', touch(e0) && touch(e2) && e2.P.head[1] < e0.P.head[1] - 60 && dist3(e0.P.nearKnee, e2.P.nearKnee) < 0.05);
  const rdl = load('single-leg-rdl');
  const r2 = at(rdl, rdl.poses[2].joints);
  check('single-leg RDL: at the bottom the free leg reaches back in line with the torso', r2.P.farAnkle[0] < r2.P.hip[0] - 60 && Math.abs(r2.P.farAnkle[1] - r2.P.hip[1]) < 25);
  // Pinned targets lift on the way when they move (a step), and are required in every pose.
  const step = between(rig, { near_foot_x: 0, near_foot_y: 0 }, { near_foot_x: 40, near_foot_y: 0 }, 0.5);
  check('a pinned foot that moves between poses lifts mid-way', step.near_foot_lift > 5);
  const noTarget = structuredClone(bridge);
  delete noTarget.poses[1].joints.near_foot_x;
  check('a pinned foot without its target in a pose is reported', problems(noTarget, { slugs }).some((e) => /near_foot_x/.test(e)));
  check('anchor and pins are validated', problems({ ...bridge, anchor: 'elbow' }, { slugs }).some((e) => /anchor/.test(e)) && problems({ ...bridge, pins: { near_hand: 'toe' } }, { slugs }).some((e) => /pins/.test(e)) && problems({ ...load('dumbbell-curl'), anchor: 'hip' }, { slugs }).some((e) => /body-side-v1/.test(e)));
  const side = load('side-lunge');
  const front = RIGS3D['standing-front-v1'];
  const s0 = pose3d(front, side.poses[0].joints, side);
  const s2 = pose3d(front, side.poses[2].joints, side);
  check('side lunge: the hips shift over the stepping foot and lower, both feet planted', Math.abs(s2.P.hip[0] - s2.P.nearAnkle[0]) < 6 && s2.P.hip[1] < s0.P.hip[1] - 15 && s2.contacts.every((c) => dist3(c.at, c.target) < 0.05));

  // Floor core (#347).
  const crunch = load('crunch');
  const k0 = at(crunch, crunch.poses[0].joints);
  const k1 = at(crunch, crunch.poses[1].joints);
  check('crunch: the shoulders curl up while the hips and feet stay down and the hands stay by the head', k1.P.shoulderC[1] > k0.P.shoulderC[1] + 12 && Math.abs(k1.P.hip[1] - k0.P.hip[1]) < 0.05 && touch(k0) && touch(k1) && dist3(k1.P.nearHand, k1.P.head) < 20);
  const bug = load('dead-bug');
  const d1 = at(bug, bug.poses[1].joints);
  check('dead bug: the near arm reaches overhead while the opposite (far) leg straightens', d1.P.nearHand[0] < d1.P.head[0] && d1.P.farAnkle[0] > d1.P.farKnee[0] + 30 && d1.P.nearKnee[1] > d1.P.hip[1] + 30);
  const obl = load('oblique-crunch');
  const o0 = at(obl, obl.poses[0].joints);
  const o0flat = at(obl, { ...obl.poses[0].joints, roll: 0 });
  check('oblique crunch: roll drops the bent knees toward the viewer', o0.P.nearKnee[2] > o0flat.P.nearKnee[2] + 20 && o0.P.nearKnee[1] < o0flat.P.nearKnee[1] - 10);
  const tw = load('russian-twist');
  const ta = at(tw, tw.poses[0].joints);
  const tb = at(tw, tw.poses[2].joints);
  check('russian twist: the hands swing side to side while the seat and heels stay put', ta.P.nearHand[2] * tb.P.nearHand[2] < 0 && touch(ta) && touch(tb) && dist3(ta.P.hip, tb.P.hip) < 0.05);
  const pike = load('stability-ball-pike');
  const p0 = pike.poses[0].joints;
  const p1 = pike.poses[1].joints;
  const pm = between(rig, p0, p1, 0.5);
  const pr = at(pike, pm);
  check('ball pike: the hips rise as the ball rolls toward the hands, the feet riding it without a step', at(pike, p1).P.hip[1] > at(pike, p0).P.hip[1] + 30 && p1.near_foot_x > p0.near_foot_x + 30 && touch(pr) && Math.abs(pr.P.nearAnkle[1] - p0.near_foot_y) < 0.5);
  // Push-ups and dips (#345).
  const pu = load('push-up');
  const u0 = at(pu, pu.poses[0].joints);
  const u1 = at(pu, pu.poses[1].joints);
  const line = (r) => { const a = Math.atan2(r.P.hip[1] - r.P.nearAnkle[1], r.P.hip[0] - r.P.nearAnkle[0]); const b = Math.atan2(r.P.shoulderC[1] - r.P.hip[1], r.P.shoulderC[0] - r.P.hip[0]); return Math.abs(a - b) < 0.12; };
  check('push-up: toes and hands stay put, the body stays in one line and the chest lowers', touch(u0) && touch(u1) && line(u0) && line(u1) && u1.P.shoulderC[1] < u0.P.shoulderC[1] - 30 && dist3(u0.P.nearToe, u1.P.nearToe) < 0.05);
  const dip = load('chest-dip');
  const c0d = at(dip, dip.poses[0].joints);
  const c1d = at(dip, dip.poses[1].joints);
  check('chest dip: hands stay on the bars while the shoulders lower to elbow height with a forward lean', touch(c0d) && touch(c1d) && Math.abs(c1d.P.shoulderC[1] - c1d.P.nearElbow[1]) < 6 && c1d.P.shoulderC[0] > c1d.P.hip[0] + 15 && Math.abs(c0d.P.nearHand[1] - 108) < 0.05);
  const bd = load('bench-dip');
  const bd1 = at(bd, bd.poses[1].joints);
  check('bench dip: at the bottom the hips are below the bench top and in front of its edge, heels down', touch(bd1) && bd1.P.hip[1] < 44 && bd1.P.hip[0] > -20);
  // Bars and the captain's chair (#344).
  const pl = load('pull-up');
  const pl0 = at(pl, pl.poses[0].joints);
  const pl1 = at(pl, pl.poses[1].joints);
  check('pull-up: hands stay on the bar while the chin rises to it from a full hang', touch(pl0) && touch(pl1) && Math.abs(pl0.P.nearHand[1] - 228) < 0.05 && pl1.P.head[1] > pl0.P.head[1] + 40 && pl1.P.head[1] > 200);
  const hl = load('hanging-leg-raise');
  const hl1 = at(hl, hl.poses[1].joints);
  check('hanging leg raise: straight legs rise to about hip height with the hands on the bar', touch(hl1) && hl1.P.nearAnkle[1] > hl1.P.hip[1] - 25 && dist3(hl1.P.hip, hl1.P.nearAnkle) > 0.95 * (dist3(hl1.P.hip, hl1.P.nearKnee) + dist3(hl1.P.nearKnee, hl1.P.nearAnkle)));
  const cc = load('captain-s-chair-knee-raise');
  const cc0 = at(cc, cc.poses[0].joints);
  const cc1 = at(cc, cc.poses[1].joints);
  check('captain\'s chair: elbows stay on the pads while the knees rise above the hips', touch(cc0) && touch(cc1) && Math.abs(cc1.P.nearElbow[1] - 142) < 0.5 && cc1.P.nearKnee[1] > cc1.P.hip[1]);
  const ir = load('inverted-row');
  const ir0 = at(ir, ir.poses[0].joints);
  const ir1 = at(ir, ir.poses[1].joints);
  check('inverted row: heels stay down and hands on the bar while the chest rises toward it', touch(ir0) && touch(ir1) && Math.abs(ir0.P.nearHand[1] - 90) < 0.05 && ir1.P.shoulderC[1] > ir0.P.shoulderC[1] + 15 && ir0.contacts.some((c) => /heel/.test(c.name)));
  // Mobility and floor transitions (#349).
  const cc2 = load('cat-cow');
  const [ct, cca, ccw] = cc2.poses.map((p) => at(cc2, p.joints));
  const backMid = (r) => (r.P.hip[1] + r.P.shoulderC[1]) / 2;
  check('cat-cow: hands and knees stay put while the back rounds up (cat) and sags (cow)', [ct, cca, ccw].every(touch) && dist3(ct.P.nearKnee, cca.P.nearKnee) < 0.05 && dist3(ct.P.nearKnee, ccw.P.nearKnee) < 0.05
    && Math.abs(cca.P.shoulderC[1] - ct.P.shoulderC[1]) < 3 && Math.abs(ccw.P.shoulderC[1] - ct.P.shoulderC[1]) < 3);
  const kb = load('single-leg-kickback');
  const kb1 = at(kb, kb.poses[1].joints);
  check('single-leg kickback: the kicking thigh ends level with the hip, the other knee still down', touch(kb1) && Math.abs(kb1.P.nearKnee[1] - kb1.P.hip[1]) < 4 && kb1.P.farKnee[1] < 8);
  const mc = load('mountain-climber');
  const mcs = mc.poses.map((p) => at(mc, p.joints));
  check('mountain climber: hands stay planted while each knee in turn drives up under the chest', mcs.every(touch) && mcs[1].P.nearKnee[0] > mcs[0].P.nearKnee[0] + 50 && mcs[3].P.farKnee[0] > mcs[0].P.farKnee[0] + 50);
  const ic = load('iron-cross');
  const ic1 = at(ic, ic.poses[1].joints);
  const ic3 = at(ic, ic.poses[3].joints);
  check('iron cross: the raised legs drop toward one side then the other', ic1.P.nearAnkle[2] > 20 && ic3.P.nearAnkle[2] < -20);
  const bt = load('stability-ball-knee-tuck');
  const bt0 = at(bt, bt.poses[0].joints);
  const bt1 = at(bt, bt.poses[1].joints);
  check('ball knee tuck: the hips rise and the knees come in as the ball rolls toward the hands', touch(bt0) && touch(bt1) && bt1.P.hip[1] > bt0.P.hip[1] + 25 && bt.poses[1].joints.near_foot_x > bt.poses[0].joints.near_foot_x + 30);
  check('roll and leg out are refused with a pinned foot; ball needs the ball and a pinned near foot', problems({ ...bridge, poses: bridge.poses.map((p) => ({ ...p, joints: { ...p.joints, roll: 20 } })) }, { slugs }).some((e) => /roll/.test(e))
    && problems({ ...bridge, poses: bridge.poses.map((p) => ({ ...p, joints: { ...p.joints, near_leg_out: 20 } })) }, { slugs }).some((e) => /leg_out/.test(e))
    && problems({ ...bridge, ball: 'feet' }, { slugs }).some((e) => /ball/.test(e)));
  // Held stretches (#348).
  const pz = (slug, k) => { const g = load(slug); return pose3d(RIGS3D[g.rig], g.poses[k].joints, g); };
  const held = ['doorway-chest-stretch', 'cross-body-shoulder-stretch', 'overhead-triceps-stretch', 'wall-biceps-stretch', 'childs-pose', 'standing-quad-stretch', 'kneeling-hip-flexor-stretch', 'seated-hamstring-stretch', 'wall-calf-stretch', 'cobra-stretch'];
  check('stretches open on their held pose: every #348 guide plays into a hold of at least 3 seconds', held.every((slug) => { const g = load(slug); return g.play === 'hold' && g.poses.length >= 2 && g.poses[g.poses.length - 1].hold_ms >= 3000; }));
  const hc = load('childs-pose');
  check('a held stretch skips the way back: the loop check stops at the held pose', checkLoop(hc).frames === (hc.poses.length - 1) * 10 + 1 && checkLoop({ ...hc, play: undefined }).frames === hc.poses.length * 10);
  const xb = pz('cross-body-shoulder-stretch', 1);
  check('cross-body: the straight arm crosses the chest past the other shoulder, and the other forearm holds it in front', xb.P.nearHand[0] > xb.P.farShoulder[0] + 20 && Math.abs(xb.P.nearHand[1] - xb.P.nearShoulder[1]) < 10
    && (xb.P.farElbow[2] + xb.P.farHand[2]) / 2 > (xb.P.nearElbow[2] + xb.P.nearHand[2]) / 2);
  const ot = pz('overhead-triceps-stretch', 1);
  check('overhead triceps: the bent arm\'s hand drops behind the head and the other hand holds its elbow', ot.P.nearElbow[1] > ot.P.shoulderC[1] + 30 && ot.P.nearHand[2] < -10 && dist3(ot.P.farHand, ot.P.nearElbow) < 6);
  const [wc0, wc1] = [0, 1].map((k) => pz('wall-calf-stretch', k));
  check('wall calf: hands on the wall, back heel down and back knee straight while the front knee bends', [wc0, wc1].every(touch) && wc1.P.nearHand[0] === load('wall-calf-stretch').place['wall-v1']
    && dist3(wc1.P.farKnee, wc1.P.farAnkle) + dist3(wc1.P.farHip || wc1.P.hip, wc1.P.farKnee) - dist3(wc1.P.farHip || wc1.P.hip, wc1.P.farAnkle) < 2
    && wc1.P.nearKnee[0] > wc0.P.nearKnee[0] + 5);
  const [dc0, dc1] = [0, 1].map((k) => pz('doorway-chest-stretch', k));
  check('doorway chest: the palm stays on the far door jamb while the body steps through', Math.abs(dc0.P.farHand[0] - dc1.P.farHand[0]) < 1.5 && Math.abs(dc0.P.farHand[1] - dc1.P.farHand[1]) < 1.5 && dc0.P.farHand[2] < -73 + 3 && dc1.P.shoulderC[0] > dc0.P.shoulderC[0] + 12);
  const [wb0, wb1] = [0, 1].map((k) => pz('wall-biceps-stretch', k));
  check('wall biceps: the palm stays on the side wall while the chest turns away', Math.abs(wb0.P.farHand[0] - wb1.P.farHand[0]) < 1 && Math.abs(wb0.P.farHand[2] - wb1.P.farHand[2]) < 10 && load('wall-biceps-stretch').poses[1].joints.twist >= 40);
  const sq = pz('standing-quad-stretch', 1);
  check('standing quad: the hand holds the ankle with the heel up by the glute, the other hand on the wall', touch(sq) && dist3(sq.P.nearHand, sq.P.nearAnkle) < 8 && sq.P.nearAnkle[1] > sq.P.hip[1] - 10);
  check('play and wall are checked: only "hold", and only "door" or "side" with wall-v1', problems({ ...hc, play: 'loop' }, { slugs }).some((e) => /play/.test(e))
    && problems({ ...hc, play: 'hold', poses: hc.poses.slice(0, 1) }, { slugs }).some((e) => /play/.test(e))
    && problems({ ...load('wall-calf-stretch'), wall: 'floor' }, { slugs }).some((e) => /wall/.test(e))
    && problems({ ...hc, wall: 'door' }, { slugs }).some((e) => /wall/.test(e)));
  // Cardio machines (#350).
  const bike = pz('stationary-bike', 0);
  const bj = load('stationary-bike').poses[0].joints;
  const crank = (x, y) => Math.hypot(x - 20, y - 30);
  const legSlack = (r, side) => dist3(r.P.hip, r.P[`${side}Knee`]) + dist3(r.P[`${side}Knee`], r.P[`${side}Ankle`]) - dist3(r.P.hip, r.P[`${side}Ankle`]);
  check('stationary bike: both feet on pedals 17 from the hub, hands on the bars, the bottom knee still slightly bent', touch(bike) && Math.abs(crank(bj.near_foot_x, bj.near_foot_y) - 17) < 0.01 && Math.abs(crank(bj.far_foot_x, bj.far_foot_y) - 17) < 0.01
    && bj.near_foot_y < 20 && legSlack(bike, 'near') > 1 && legSlack(bike, 'near') < 15, String(legSlack(bike, 'near')));
  const sc = pz('stair-climber', 0);
  const sj = load('stair-climber').poses[0].joints;
  check('stair climber: each foot flat on a tread, one stair apart, hands off the rails', touch(sc) && sj.near_foot_y - sj.far_foot_y === 20 && !load('stair-climber').pins.near_hand);
  check('treadmill and elliptical: feet on the belt or pedals; the treadmill hands swing free', touch(pz('treadmill', 0)) && touch(pz('elliptical', 0)) && !load('treadmill').pins.near_hand && load('elliptical').pins.near_hand === 'hand');
  const rows = load('rowing-machine').poses.map((p, k) => pz('rowing-machine', k));
  const [rc, rd, rf, rr] = rows;
  check('rowing machine: feet stay strapped and hands on the handle at every pose', rows.every(touch) && rows.every((r) => dist3(r.P.nearAnkle, rows[0].P.nearAnkle) < 0.05));
  check('rowing machine: arms straight at the catch, drive and recovery; legs drive first; handle to the lower ribs at the finish, leaning back', [rc, rd, rr].every((r) => dist3(r.P.nearShoulder || r.P.shoulderC, r.P.nearHand) > 55)
    && rd.P.hip[0] < rc.P.hip[0] - 25 && rf.P.shoulderC[0] < rf.P.hip[0] && rf.P.nearHand[1] > rf.P.hip[1] + 15 && rf.P.nearHand[1] < rf.P.shoulderC[1] && rr.P.shoulderC[0] > rr.P.hip[0]);
  check('a single-pose guide passes the checks as a still picture', ['stationary-bike', 'elliptical', 'treadmill', 'stair-climber'].every((slug) => load(slug).poses.length === 1 && problems(load(slug), { slugs }).length === 0));
}

// Turned views, side planks, rotations and one-hand loads on body-side-v1 (#305).
{
  const load = (slug) => JSON.parse(read(`web/guides/${slug}.json`));
  const pz = (slug, k) => { const g = load(slug); return pose3d(RIGS3D[g.rig], g.poses[k].joints, g); };
  const touch = (r) => r.contacts.every((c) => dist3(c.at, c.target) < 0.05);
  const all = (slug) => load(slug).poses.map((p, k) => pz(slug, k));
  const svg = (slug) => render(load(slug), load(slug).poses[0]);
  const turned = ['side-plank-leg-lift', 'rotation-push-up', 'alternating-medicine-ball-push-up', 'prone-pulldown', 'archer-pull-up', 'figure-four-glute-stretch', 'alternating-single-arm-kettlebell-swing'];
  check('turned views and lie draw every part as a solid, with no inline styles', turned.every((slug) => { const s = svg(slug); return /<svg/.test(s) && !/style=/.test(s); }));
  const base = load('push-up');
  const cam = (c) => problems({ ...base, camera: c }, { slugs });
  check('body-side-v1 takes the side, front-three-quarter, front and above cameras and nothing else', ['side', 'front-three-quarter', 'front', 'above'].every((c) => !cam(c).some((e) => /camera/.test(e))) && cam('behind').some((e) => /camera/.test(e)));
  check('feet_depth is reported off body-side-v1', problems({ ...load('dumbbell-curl'), feet_depth: true }, { slugs }).some((e) => /feet_depth/.test(e)));

  // lie: a side plank stacks the shoulders and hips on their sides.
  const [sp0, sp1] = all('side-plank-leg-lift');
  check('side plank: lie 90 stacks the shoulders, the forearm on the floor under the shoulder, hips lifted', sp0.P.nearShoulder[1] - sp0.P.farShoulder[1] > 20 && sp0.P.farHand[1] < 6 && sp0.P.hip[1] > 25 && touch(sp0) && touch(sp1));
  check('side plank leg lift: the top leg rises while the hips and the bottom foot stay put', sp1.P.nearAnkle[1] > sp0.P.nearAnkle[1] + 40 && dist3(sp1.P.hip, sp0.P.hip) < 0.5 && dist3(sp1.P.farAnkle, sp0.P.farAnkle) < 0.5);

  // Grip pins with depth, feet_depth and a hand that lifts off (hand_pin).
  const rp = all('rotation-push-up');
  const rg = load('rotation-push-up');
  check('rotation push-up: hands gripped at their depth and toes held at theirs in every pose', rp.every(touch) && rg.pins.near_hand === 'grip' && rg.feet_depth === true && Math.abs(rp[0].P.nearHand[2] - rg.poses[0].joints.near_hand_z) < 0.05);
  check('rotation push-up: lowers, then turns to each side with the free hand to the ceiling and the other planted', rp[1].P.shoulderC[1] < rp[0].P.shoulderC[1] - 25
    && rp[2].P.nearHand[1] > 120 && Math.abs(rp[2].P.farHand[1] - 4) < 0.1 && rp[5].P.farHand[1] > 120 && Math.abs(rp[5].P.nearHand[1] - 4) < 0.1);
  const mb = all('alternating-medicine-ball-push-up');
  check('medicine ball push-up: one hand on top of the ball (y 26), the other on the floor, swapping sides', mb.every(touch) && Math.abs(mb[0].P.nearHand[1] - 26) < 0.5 && Math.abs(mb[0].P.farHand[1] - 4) < 0.5 && Math.abs(mb[3].P.farHand[1] - 26) < 0.5 && Math.abs(mb[3].P.nearHand[1] - 4) < 0.5 && mb[1].P.shoulderC[1] < mb[0].P.shoulderC[1] - 20);

  // arm_turn and the above camera: hands stay just off the floor as the elbows draw in.
  const [pr, pp] = all('prone-pulldown');
  check('prone pulldown: arms reach past the head, then elbows draw toward the ribs, hands just off the floor', pr.P.nearHand[0] > pr.P.shoulderC[0] + 50 && pp.P.nearHand[0] < pr.P.nearHand[0] - 40 && [pr, pp].every((r) => r.P.nearHand[1] > 4 && r.P.nearHand[1] < 20) && load('prone-pulldown').camera === 'above');

  // A wide grip on the bar seen from the front.
  const ap = all('archer-pull-up');
  check('archer pull-up: both hands stay on the bar; the body pulls toward one hand, then the other', ap.every(touch) && ap.every((r) => Math.abs(r.P.nearHand[1] - 228) < 0.1 && Math.abs(r.P.farHand[1] - 228) < 0.1)
    && ap[1].P.shoulderC[2] > 15 && ap[3].P.shoulderC[2] < -15 && ap[1].P.shoulderC[1] > ap[0].P.shoulderC[1] + 15 && load('archer-pull-up').camera === 'front');

  // leg_turn and leg_open: an ankle crossed over the other knee.
  const ff = all('figure-four-glute-stretch');
  check('figure four: the crossed ankle rests on the other knee, the knee open, and the thigh draws in', ff.every((r) => dist3(r.P.nearAnkle, r.P.farKnee) < 25) && ff.every((r) => r.P.nearKnee[2] > 20) && ff[1].P.farKnee[0] < ff[0].P.farKnee[0] - 20 && ff.every(touch));

  // dumbbell-v1 in the near hand.
  const bd = all('bird-dog-row');
  check('bird dog row: the dumbbell rests on the floor, the opposite leg reaches back level with the hips, the row reaches the hip', bd.every(touch) && bd[0].held[0].id === 'dumbbell-v1' && bd[0].rests.find((q) => q.name === 'dumbbell').at[1] > 3.5
    && Math.abs(bd[1].P.farAnkle[1] - bd[1].P.hip[1]) < 8 && Math.abs(bd[2].P.nearHand[0] - bd[2].P.hip[0]) < 20 && bd[2].P.nearHand[1] > bd[0].P.nearHand[1] + 30);

  // kettlebell-v1: bell passes between the hands at the top of the swing.
  const kg = load('alternating-single-arm-kettlebell-swing');
  const ks = all('alternating-single-arm-kettlebell-swing');
  const mid = pose3d(RIGS3D['body-side-v1'], { ...kg.poses[1].joints, bell: 0.5 }, kg);
  check('kettlebell swing: the bell hangs between the thighs in the backswing and floats to chest height', ks[0].held[0].center[1] < ks[0].P.hip[1] && ks[1].held[0].hand[1] > ks[1].P.hip[1] + 35 && ks[0].held[0].owner === 'near' && ks[3].held[0].owner === 'far');
  check('kettlebell swing: the handle changes hands only at the float, where the hands meet', touch(mid) && mid.contacts.some((c) => c.name === 'both hands on the handle') && kg.poses.every((p) => p.joints.bell === 0 || p.joints.bell === 1));
  check('every #305 guide passes the checks through a full loop', [...turned, 'bird-dog-row'].every((slug) => problems(load(slug), { slugs }).length === 0));
}

{
  const tpl = JSON.parse(read('docs/guides/template.json'));
  check('the template lists every rig, camera and equipment id the renderer supports', Object.keys(tpl._help.rigs).sort().join() === [...Object.keys(RIGS), ...Object.keys(RIGS3D)].sort().join()
    && Object.entries(RIGS3D).every(([id, r]) => tpl._help.rigs[id].camera === r.camera && tpl._help.rigs[id].equipment.join() === r.equipment.join() && JSON.stringify(tpl._help.rigs[id].joints) === JSON.stringify(r.limits)));
  check('a guide still carrying the template\'s _help notes is reported', problems(tpl).some((e) => /_help/.test(e)));

  const g = JSON.parse(read('web/guides/dumbbell-curl.json'));
  const bad = structuredClone(g);
  bad.exercise = 'not-a-real-lift';
  bad.poses[0].joints.elbow = 200;
  bad.poses[1].label = '';
  bad.review.references = [];
  const errs = problems(bad, { slugs });
  check('an unknown slug, an impossible elbow, a missing label and no references are all reported', errs.some((e) => /no built-in exercise/.test(e)) && errs.some((e) => /elbow 200/.test(e)) && errs.some((e) => /label/.test(e)) && errs.some((e) => /reference/.test(e)), errs.join('; '));
  check('the rig defines every joint a pose may use', Object.keys(RIGS['standing-side-v1'].limits).join() === Object.keys(RIGS['standing-side-v1'].defaults).join());
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
