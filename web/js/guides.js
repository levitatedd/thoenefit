/**
 * Movement guides (#256, pilot #259): an articulated mint figure drawn from one
 * shared rig, posed by joint angles, so every guide uses the same body,
 * proportions and camera, and an animation can never stretch a limb.
 *
 * A guide is a JSON file in web/guides/ (format documented in
 * docs/movement-guides.md). It names a rig and lists poses as joint angles;
 * this module turns a pose into SVG markup. Nothing here touches the DOM, so the
 * same code renders in the app, in the checks and in the preview script.
 *
 * Angles are in degrees. Limbs are measured from straight down, positive
 * towards the way the figure faces (to the right); the torso is measured from
 * straight up, positive leaning forward. Elbow and knee are bend angles.
 */

/** Standing figure seen from its right side, facing right. Lengths in viewBox units. */
export const RIGS = {
  'standing-side-v1': {
    viewBox: [44, 30, 168, 202],
    ground: 224,
    hip: [118, 132],
    len: { torso: 54, neck: 9, upperArm: 34, forearm: 30, thigh: 44, shin: 44, foot: 20 },
    limits: {
      torso: [-15, 45], shoulder: [-40, 100], elbow: [0, 150], wrist: [-30, 30],
      hip: [-30, 100], knee: [0, 140], supination: [-1, 1],
    },
    defaults: { torso: 0, shoulder: 0, elbow: 0, wrist: 0, hip: 0, knee: 0, supination: 0 },
  },
};

/**
 * Equipment a guide can list. Each draws itself from the pose: held weights at
 * their hands, benches under the body. Which rigs support each is in RIGS3D.
 */
export const EQUIPMENT = ['dumbbell-v1', 'dumbbell-goblet-v1', 'dumbbell-pair-v1', 'flat-bench-v1', 'barbell-v1', 'barbell-back-v1', 'lat-pulldown-v1', 'seated-row-v1', 'incline-bench-v1', 'floor-v1', 'preacher-bench-v1', 'ez-bar-v1', 'kettlebell-v1', 'thigh-brace-v1', 'smith-v1', 'kettlebell-two-hand-v1', 'cable-low-v1', 'back-extension-v1', 'step-box-v1', 'kettlebell-goblet-v1', 'cable-high-v1', 'band-high-v1', 'cable-side-v1', 'cable-low-front-v1', 'band-floor-v1', 'single-handle-v1', 'cable-crossover-v1', 'curl-machine-v1', 'cable-crossover-low-v1', 'cable-side-low-v1', 'band-behind-v1', 'band-hands-v1', 'pec-deck-v1', 'pec-deck-reverse-v1', 'cable-face-v1', 'decline-bench-v1', 'chest-press-v1', 'lever-chest-press-v1', 'lever-incline-press-v1', 'lever-decline-press-v1', 'shoulder-press-v1', 'lever-shoulder-press-v1', 'dip-machine-v1', 'triceps-machine-v1', 'assisted-dip-v1', 'row-machine-v1', 'lever-row-v1', 'cable-mid-v1', 'band-mid-v1', 'assisted-pullup-v1', 'cable-crossover-high-v1', 'leg-press-v1', 'leg-press-45-v1', 'hack-squat-v1', 'leg-curl-v1', 'lying-leg-curl-v1', 'band-leg-curl-v1', 'leg-extension-v1', 'bench-leg-extension-v1', 'calf-machine-v1', 'seated-calf-v1', 'calf-block-v1', 'cable-column-v1', 'band-loop-v1', 'hip-machine-v1', 'glute-kickback-v1', 'ab-crunch-v1', 'hyperextension-v1', 'stability-ball-v1', 'dip-bars-v1', 'pullup-bar-v1', 'rack-bar-v1', 'captains-chair-v1', 'wall-v1', 'stationary-bike-v1', 'elliptical-v1', 'treadmill-v1', 'stair-climber-v1', 'rower-v1', 'medicine-ball-v1'];

const rad = (d) => (d * Math.PI) / 180;
const down = (a, l) => [Math.sin(rad(a)) * l, Math.cos(rad(a)) * l];
const up = (a, l) => [Math.sin(rad(a)) * l, -Math.cos(rad(a)) * l];
const add = (p, d) => [p[0] + d[0], p[1] + d[1]];
const r1 = (n) => Math.round(n * 10) / 10;
const pt = (p) => `${r1(p[0])} ${r1(p[1])}`;

export function rigOf(guide) {
  const rig = RIGS[guide.rig] || RIGS3D[guide.rig];
  if (!rig) throw new Error(`Unknown rig ${guide.rig}`);
  return rig;
}

/** Joint positions for a pose (forward kinematics from the hip). */
export function joints(rig, pose) {
  const j = { ...rig.defaults, ...pose };
  const L = rig.len;
  const hip = rig.hip;
  const shoulder = add(hip, up(j.torso, L.torso));
  const neck = add(shoulder, up(j.torso, L.neck));
  const upperArm = j.shoulder;
  const elbow = add(shoulder, down(upperArm, L.upperArm));
  const forearm = upperArm + j.elbow;
  const hand = add(elbow, down(forearm, L.forearm)); // the wrist only tilts what is held
  const thigh = j.hip;
  const knee = add(hip, down(thigh, L.thigh));
  const shin = thigh - j.knee;
  const ankle = add(knee, down(shin, L.shin));
  const toe = add(ankle, [L.foot, 0]);
  return { hip, shoulder, neck, elbow, hand, knee, ankle, toe, forearm, upperArm, j };
}

/** Pose halfway (t = 0..1) between two poses: each joint angle moves evenly. */
export function between(rig, a, b, t) {
  const out = {};
  for (const k of Object.keys(rig.defaults)) {
    const x = a[k] ?? rig.defaults[k];
    const y = b[k] ?? rig.defaults[k];
    out[k] = x + (y - x) * t;
  }
  return rig.steps ? stepLift(rig, a, b, t, out) : out;
}

export const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

// Colours live on the shapes, so a guide's SVG looks the same in the app and on its own.
const C = {
  edge: '#14724a', metal: '#b9c1ca', metalDark: '#6c757f', metalEdge: '#4d555e',
  handle: '#8a939d', ground: '#2b333d', arrow: '#3af29c', shine: '#d6fff0', band: '#e0875a',
};

/** Unit normal (to the left of travel) and length from a to b. */
const normal = (a, b) => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L = Math.hypot(dx, dy) || 1;
  return [[-dy / L, dx / L], L];
};
const off = (p, n, r) => [p[0] + n[0] * r, p[1] + n[1] * r];
const along = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/**
 * A limb: rounded at both ends, `ra` wide at a and `rb` at b, with each side
 * bowing out by `bulgeL` / `bulgeR` at `at` (0..1) along it, like a muscle.
 * Left and right are relative to the direction from a to b.
 */
function limbPath(a, b, ra, rb, { bulgeL = 0, bulgeR = 0, at = 0.4 } = {}) {
  const [n] = normal(a, b);
  const m = along(a, b, at);
  const rm = ra + (rb - ra) * at;
  const pa1 = off(a, n, ra);
  const pb1 = off(b, n, rb);
  const pb2 = off(b, n, -rb);
  const pa2 = off(a, n, -ra);
  const c1 = off(m, n, (rm + bulgeL) * 2 - (ra + rb) / 2);
  const c2 = off(m, n, -((rm + bulgeR) * 2 - (ra + rb) / 2));
  return `M${pt(pa1)} Q${pt(c1)} ${pt(pb1)} A${r1(rb)} ${r1(rb)} 0 0 0 ${pt(pb2)} Q${pt(c2)} ${pt(pa2)} A${r1(ra)} ${r1(ra)} 0 0 0 ${pt(pa1)} Z`;
}

/** A smooth closed outline through points (Catmull-Rom turned into curves). */
function smooth(points) {
  const P = points;
  const n = P.length;
  let d = `M${pt(P[0])}`;
  for (let k = 0; k < n; k++) {
    const p0 = P[(k - 1 + n) % n];
    const p1 = P[k];
    const p2 = P[(k + 1) % n];
    const p3 = P[(k + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${pt(c1)} ${pt(c2)} ${pt(p2)}`;
  }
  return `${d} Z`;
}

/** Points given across (u, forward) and up (v) from an origin, turned by `lean` degrees. */
const frame = (origin, lean) => {
  const f = [Math.cos(rad(lean)), Math.sin(rad(lean))];
  const u = up(lean, 1);
  return ([x, y]) => [origin[0] + f[0] * x + u[0] * y, origin[1] + f[1] * x + u[1] * y];
};

const shape = (d, fill, cls = 'g-body', edge = C.edge) => `<path class="${cls}" d="${d}" fill="${fill}" stroke="${edge}" stroke-width="1.3" stroke-linejoin="round"/>`;
const ball = (p, r, fill) => `<circle class="g-joint" cx="${r1(p[0])}" cy="${r1(p[1])}" r="${r}" fill="${fill}" stroke="${C.edge}" stroke-width="1.1"/>`;

/**
 * A dumbbell in the hand. The handle runs across the palm, square to the
 * forearm. Palm facing the thigh (supination 0) shows the handle side on, with
 * a plate at each end; palm up (1) turns it end on, so the plates meet in one
 * circle. In between it turns smoothly.
 */
function dumbbell(at, forearm, s) {
  const plate = 9;
  const thick = 3.5;
  const half = 11 * (1 - s);
  // Square to the forearm, in the plane of the picture.
  const ax = Math.cos(rad(forearm));
  const ay = -Math.sin(rad(forearm));
  const a = [at[0] + ax * half, at[1] + ay * half];
  const b = [at[0] - ax * half, at[1] - ay * half];
  const rx = r1(thick + (plate - thick) * s);
  const rot = r1(-forearm);
  const disc = (c) => `<ellipse class="g-metal" cx="${r1(c[0])}" cy="${r1(c[1])}" rx="${rx}" ry="${plate}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1.2" transform="rotate(${rot} ${r1(c[0])} ${r1(c[1])})"/><ellipse cx="${r1(c[0])}" cy="${r1(c[1])}" rx="${r1(Math.max(1, rx - 2.4))}" ry="${plate - 2.4}" fill="none" stroke="${C.metalDark}" stroke-width="0.8" transform="rotate(${rot} ${r1(c[0])} ${r1(c[1])})"/>`;
  const bar = half > 0.5 ? `<line class="g-handle" x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(b[0])}" y2="${r1(b[1])}" stroke="${C.handle}" stroke-width="3.5" stroke-linecap="round"/>` : '';
  const hub = s > 0.6 ? `<circle class="g-hub" cx="${r1(at[0])}" cy="${r1(at[1])}" r="${r1(2.2 * s)}" fill="${C.metalDark}"/>` : '';
  // As the palm turns up, the thumb-side plate (a) swings toward the camera, in front
  // of the hand, so it is drawn after the fist (#355). With the palm facing the thigh
  // nothing overlaps the fist and the dumbbell is drawn in one piece, as before.
  if (s <= 0) return { back: `<g class="g-dumbbell">${bar}${disc(b)}${disc(a)}${hub}</g>`, front: '' };
  return { back: `<g class="g-dumbbell">${bar}${disc(b)}</g>`, front: `<g class="g-dumbbell-near">${disc(a)}${hub}</g>` };
}

/** Curved arrow around the elbow, showing which way the forearm is about to move. */
function arrow(J, dir, rig) {
  const r = rig.len.forearm + 9;
  const from = J.forearm + (dir === 'up' ? 18 : -18);
  const to = J.forearm + (dir === 'up' ? 48 : -48);
  const p = (a) => add(J.elbow, down(a, r));
  const s = p(from);
  const e = p(to);
  const sweep = dir === 'up' ? 0 : 1;
  // Arrowhead along the direction of travel.
  const tangent = dir === 'up' ? to + 90 : to - 90;
  const h1 = add(e, down(tangent + 150, 7));
  const h2 = add(e, down(tangent - 150, 7));
  return `<g class="g-arrow" stroke="${C.arrow}"><path d="M${pt(s)} A${r} ${r} 0 0 ${sweep} ${pt(e)}" fill="none" stroke-width="3" stroke-linecap="round"/><path d="M${pt(h1)} L${pt(e)} L${pt(h2)}" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}

/**
 * SVG markup for one pose. `id` keeps gradient ids unique when several
 * figures share a page; `arrow` is 'up', 'down' or null.
 */
export function render(guide, pose, { id = 'g', arrowDir = null, label = '' } = {}) {
  if (RIGS3D[guide.rig]) return render3d(guide, pose, { id, arrowDir, label });
  const rig = rigOf(guide);
  const J = joints(rig, pose);
  const [vx, vy, vw, vh] = rig.viewBox;
  const mint = `url(#${id}-mint)`;
  const far = `url(#${id}-far)`;
  const lean = J.j.torso;
  // Torso, pelvis and head are drawn in the body's own frame (x forward, y up from
  // the hip), then turned with the torso, so they lean as one piece.
  const T = frame(J.hip, lean);
  const torso = smooth([[-10, 50], [-12.5, 40], [-10.5, 28], [-8, 17], [7, 17], [13, 26], [16.5, 38], [13.5, 50], [5, 58], [-6, 57]].map(T));
  const belly = smooth([[-8, 20], [-9.5, 9], [-8, 3], [8, 3], [10, 10], [8, 20]].map(T));
  const pelvis = smooth([[-12, 4], [-12.5, -3], [-8, -9], [4, -10], [11, -4], [11.5, 3], [5, 6], [-6, 6]].map(T));
  // Head: an egg tilted a little forward, chin towards the front, on a short neck.
  const H = frame(J.neck, lean);
  const head = smooth([[-8, 5], [-10, 13], [-6, 21], [2, 23.5], [9, 19], [11, 11], [9.5, 4], [4, 0], [-3, 0]].map(H));
  const neck = limbPath(H([0, -6]), H([1.5, 3]), 4.6, 4);
  // Far leg, set a little behind and darker.
  const shift = (p) => [p[0] - 5, p[1]];
  const fHip = shift(J.hip);
  const fKnee = shift(J.knee);
  const fAnkle = shift(J.ankle);
  const foot = (ankle, fill) => shape(smooth([[ankle[0] - 5, ankle[1] - 3], [ankle[0] + 3, ankle[1] - 4], [ankle[0] + rig.len.foot - 2, ankle[1] - 1.5], [ankle[0] + rig.len.foot, ankle[1] + 2.5], [ankle[0] + 2, ankle[1] + 3], [ankle[0] - 6, ankle[1] + 2.5]]), fill);
  // Hand: a closed fist round the handle.
  const [nF] = normal(J.elbow, J.hand);
  const fist = smooth([off(J.hand, nF, 4.6), off(along(J.elbow, J.hand, 1.12), nF, 2.6), off(along(J.elbow, J.hand, 1.12), nF, -2.6), off(J.hand, nF, -4.6), off(along(J.elbow, J.hand, 0.9), nF, -3.4), off(along(J.elbow, J.hand, 0.9), nF, 3.4)]);
  // Palm down (-1) looks like palm up from the side; turning between them passes
  // through side on, which is how a Zottman curl shows its turn (#368).
  const db = dumbbell(J.hand, J.forearm, Math.abs(J.j.supination));
  const parts = [
    // Gradients span the whole picture (userSpaceOnUse): one sized to a straight
    // vertical shape would have no width and paint nothing.
    `<defs><linearGradient id="${id}-mint" gradientUnits="userSpaceOnUse" x1="${vx}" y1="${vy}" x2="${vx + vw * 0.8}" y2="${vy + vh}"><stop offset="0" stop-color="#b4ffdc"/><stop offset="0.45" stop-color="#6ef3b4"/><stop offset="1" stop-color="#2fd98a"/></linearGradient><linearGradient id="${id}-far" gradientUnits="userSpaceOnUse" x1="${vx}" y1="${vy}" x2="${vx + vw * 0.8}" y2="${vy + vh}"><stop offset="0" stop-color="#5fd6a0"/><stop offset="1" stop-color="#1e9a62"/></linearGradient></defs>`,
    `<ellipse class="g-ground" cx="${r1(J.hip[0] + 4)}" cy="${rig.ground + 1}" rx="40" ry="3" fill="${C.ground}"/>`,
    // Far leg.
    shape(limbPath(fHip, fKnee, 7, 5.2, { bulgeL: 0.8, bulgeR: 1.1 }), far),
    shape(limbPath(fKnee, fAnkle, 5, 3.2, { bulgeR: 1.3, at: 0.3 }), far),
    foot(fAnkle, far),
    // Near leg: thigh, calf, foot, with ball joints at the knee and ankle.
    shape(limbPath(J.hip, J.knee, 7.5, 5.4, { bulgeL: 0.9, bulgeR: 1.2 }), mint),
    shape(limbPath(J.knee, J.ankle, 5.3, 3.4, { bulgeL: 0.5, bulgeR: 1.6, at: 0.3 }), mint),
    foot(J.ankle, mint),
    ball(J.ankle, 3, mint),
    ball(J.knee, 4.6, mint),
    // Body: pelvis, abdomen and chest, with mannequin seams between them.
    shape(pelvis, mint),
    shape(belly, mint),
    shape(torso, mint),
    shape(neck, mint),
    shape(head, mint),
    // Near arm, in front of the body: upper arm, forearm, fist, ball joints.
    shape(limbPath(J.shoulder, J.elbow, 5.6, 4.4, { bulgeL: 0.4, bulgeR: 1.3, at: 0.45 }), mint),
    ball(J.shoulder, 5.4, mint),
    shape(limbPath(J.elbow, J.hand, 4.6, 3.1, { bulgeL: 0.9, bulgeR: 0.4, at: 0.3 }), mint),
    ball(J.elbow, 3.8, mint),
    db.back,
    shape(fist, mint),
    db.front,
    arrowDir ? arrow(J, arrowDir, rig) : '',
  ];
  const title = label ? `<title>${label.replace(/[<&]/g, '')}</title>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="guide-figure" viewBox="${vx} ${vy} ${vw} ${vh}" role="img"${label ? ` aria-label="${label.replace(/"/g, '&quot;')}"` : ''}>${title}${parts.join('')}</svg>`;
}

/**
 * Problems with a guide file, as plain sentences (empty when it is fine).
 * Used by the checks and by anyone adding a guide (see docs/movement-guides.md).
 */
export function problems(guide, { slugs = null } = {}) {
  const out = [];
  if (guide.format !== 'thoenefit-movement-guide') out.push('format must be "thoenefit-movement-guide"');
  if (guide.version !== 1) out.push('version must be 1');
  if (!guide.exercise || !/^[a-z0-9-]+$/.test(guide.exercise)) out.push('exercise must be a built-in exercise slug');
  if (slugs && !slugs.includes(guide.exercise)) out.push(`no built-in exercise has the slug "${guide.exercise}"`);
  const rig = RIGS[guide.rig] || RIGS3D[guide.rig];
  if (!rig) out.push(`unknown rig "${guide.rig}"`);
  for (const e of guide.equipment || []) {
    if (!EQUIPMENT.includes(e)) out.push(`unknown equipment "${e}"`);
    else if (rig && !(rig.equipment || ['dumbbell-v1']).includes(e)) out.push(`equipment "${e}" is not available on the ${guide.rig} rig`);
  }
  // A held stretch (#348) opens on its last pose and plays into it once instead of looping.
  if (guide.play !== undefined && !(guide.play === 'hold' && (guide.poses || []).length >= 2)) out.push('"play": "hold" opens a held stretch on its last pose; it needs at least two poses');
  if (RIGS3D[guide.rig] && guide.camera !== rig.camera && !(guide.rig === 'standing-front-v1' && TURNED[guide.camera]) && !(guide.rig === 'body-side-v1' && BODY_TURNED[guide.camera])) out.push(`camera must be "${rig.camera}" on the ${guide.rig} rig${guide.rig === 'standing-front-v1' ? ' (or "side-front-three-quarter" or "front")' : guide.rig === 'body-side-v1' ? ' (or "front-three-quarter", "front" or "above")' : ''}`);
  if (guide.rig === 'hip-thrust-side-v1') {
    if ((guide.equipment || []).filter((e) => ['flat-bench-v1', 'floor-v1'].includes(e)).length !== 1) out.push('rest on exactly one support: flat-bench-v1 or floor-v1');
    if ((guide.equipment || []).filter((e) => ['barbell-v1', 'dumbbell-v1'].includes(e)).length !== 1) out.push('hold exactly one load on the hips: barbell-v1 or dumbbell-v1');
  }
  if (guide.rig === 'body-side-v1') {
    // The whole body from the side (#346).
    if (!BODY_ANCHORS.includes(guide.anchor)) out.push(`anchor must be one of ${BODY_ANCHORS.join(', ')}`);
    const pins = guide.pins === undefined ? {} : guide.pins;
    if (!pins || typeof pins !== 'object' || Object.entries(pins).some(([k, v]) => !BODY_PINS[k] || !BODY_PINS[k].includes(v))) out.push(`pins maps ${Object.keys(BODY_PINS).join(', ')} to what they hold: a hand "hand"; a foot ${BODY_PINS.near_foot.map((v) => `"${v}"`).join(', ')}`);
    else {
      for (const k of Object.keys(pins)) {
        const miss = (guide.poses || []).findIndex((p) => !p.joints || !(`${k}_x` in p.joints) || !(`${k}_y` in p.joints));
        if (miss >= 0) out.push(`pose ${miss + 1}: a pinned ${k.replace('_', ' ')} needs ${k}_x and ${k}_y in every pose`);
      }
      const unpinned = Object.keys(BODY_PINS).filter((k) => !pins[k]);
      for (const k of unpinned) if ((guide.poses || []).some((p) => p.joints && (`${k}_x` in p.joints || `${k}_y` in p.joints))) out.push(`${k}_x and ${k}_y are for a pinned ${k.replace('_', ' ')}`);
    }
    if (guide.place !== undefined && (!guide.place || typeof guide.place !== 'object' || Object.entries(guide.place).some(([k, v]) => !(guide.equipment || []).includes(k) || !BODY_PROP_IDS.includes(k) || typeof v !== 'number' || Math.abs(v) > 200))) out.push('place moves a listed prop along x: { "<prop>": -200 to 200 }');
    const eqb = guide.equipment || [];
    if (guide.ball !== undefined && !(guide.ball === 'feet' && eqb.includes('stability-ball-v1') && pins && pins.near_foot)) out.push('"ball": "feet" rolls stability-ball-v1 with a pinned near foot');
    if (guide.wall !== undefined && !(['door', 'side'].includes(guide.wall) && eqb.includes('wall-v1'))) out.push('"wall": "door" draws wall-v1 as a door frame, "side" as a wall beside the body');
    if (guide.feet_depth !== undefined && !(guide.feet_depth === true && pins && (pins.near_foot || pins.far_foot))) out.push('"feet_depth": true holds pinned feet at *_foot_z; it needs a pinned foot');
    for (const side of ['near', 'far']) if (pins && pins[`${side}_foot`] && (guide.poses || []).some((p) => p.joints && p.joints[`${side}_leg_out`])) out.push(`${side}_leg_out is for a free leg: the ${side} foot is pinned`);
    if (pins && (pins.near_foot || pins.far_foot) && (guide.poses || []).some((p) => p.joints && p.joints.roll)) out.push('roll is for free legs: a foot is pinned');
    const arrowAts = ['hip', 'shoulderC', 'neck', 'nearHand', 'nearElbow', 'nearKnee', 'nearAnkle', 'farHand', 'farKnee', 'farAnkle'];
    if (guide.arrow_at !== undefined && !arrowAts.includes(guide.arrow_at)) out.push(`arrow_at must be one of ${arrowAts.join(', ')}`);
    if (guide.arrow_dx !== undefined && !(typeof guide.arrow_dx === 'number' && Math.abs(guide.arrow_dx) <= 60)) out.push('arrow_dx is -60 to 60');
  } else if (['anchor', 'pins', 'place', 'arrow_at', 'arrow_dx', 'ball', 'wall', 'feet_depth'].some((k) => guide[k] !== undefined)) out.push('anchor, pins, place, ball, wall, feet_depth, arrow_at and arrow_dx are for the body-side-v1 rig');
  if (guide.rig === 'standing-front-v1') {
    const loads = (guide.equipment || []).filter((e) => FRONT_LOADS.includes(e));
    // Bodyweight guides (#346) hold nothing; otherwise exactly one load.
    if (loads.length > 1) out.push(`hold at most one load: ${FRONT_LOADS.join(', ')}`);
    const has = (k) => (guide.poses || []).some((p) => p.joints && k in p.joints);
    const stanceJoints = { width: ['wide'], turnout: ['wide'], drop: ['wide', 'split', 'side-step'], stride: ['split'], near_foot: ['side-step'], far_foot: ['side-step'], shift: ['side-step'] };
    for (const [k, ok] of Object.entries(stanceJoints)) if (has(k) && !ok.includes(guide.stance)) out.push(`${k} needs "stance": ${ok.map((x) => `"${x}"`).join(' or ')}`);
    if (['wide', 'split', 'seated', 'kneel', 'side-step'].includes(guide.stance) && has('knee')) out.push(`a ${guide.stance} stance places the legs itself: knee is not used`);
    const seats = (guide.equipment || []).filter((e) => ['flat-bench-v1', 'pec-deck-v1', 'pec-deck-reverse-v1', 'hip-machine-v1'].includes(e));
    if (seats.some((e) => e !== 'flat-bench-v1' && e !== 'hip-machine-v1') && Array.isArray(guide.poses) && guide.poses.length) {
      const first = guide.poses[0].joints || {};
      guide.poses.forEach((p, i) => {
        for (const k of ['near_abduct', 'far_abduct', 'near_rotate', 'far_rotate', 'near_elbow', 'far_elbow']) if ((p.joints?.[k] ?? 0) !== (first[k] ?? 0)) { out.push(`pose ${i + 1}: on a pec deck only flex changes; ${k} must match the first pose`); break; }
      });
    }
    if (guide.stance === 'seated' ? seats.length !== 1 : seats.length !== 0) out.push(guide.stance === 'seated' ? 'a seated stance sits on exactly one of flat-bench-v1, pec-deck-v1, pec-deck-reverse-v1 or hip-machine-v1' : 'flat-bench-v1, the pec decks and hip-machine-v1 need "stance": "seated"');
    // #327: the cable column, loop band and hip machine.
    const eq = guide.equipment || [];
    const hipM = eq.includes('hip-machine-v1');
    if (has('spread') && !hipM) out.push('spread is for hip-machine-v1');
    if (hipM && !['outside', 'inside'].includes(guide.pads)) out.push('hip-machine-v1 needs "pads": "outside" (abductor) or "inside" (adductor)');
    if (!hipM && guide.pads !== undefined) out.push('pads is for hip-machine-v1');
    if (hipM && ['flex', 'abduct', 'rotate', 'elbow', 'palm'].some((k) => has(`near_${k}`) || has(`far_${k}`))) out.push('on hip-machine-v1 the hands hold the handles: arm joints are not used');
    if (eq.includes('band-loop-v1') !== (guide.band !== undefined) || (guide.band !== undefined && !['knees', 'ankles'].includes(guide.band))) out.push('band-loop-v1 needs "band": "knees" or "ankles" (and band is only for it)');
    if (eq.includes('cable-column-v1')) {
      const c = guide.pulley;
      if (!c || typeof c !== 'object' || !['near', 'far', 'behind', 'front'].includes(c.side) || !(c.height >= 10 && c.height <= 190) || Object.keys(c).some((k) => !['side', 'height', 'across'].includes(k)) || (c.across !== undefined && (c.side !== 'behind' || !(Math.abs(c.across) <= 60)))) out.push('cable-column-v1 needs "pulley": { "side": "near", "far", "behind" or "front", "height": 10 to 190 } ("across" -60 to 60 moves a column behind sideways)');
      else if (c.side === 'front' && c.height > 30) out.push('a pulley in front is a low floor pulley: height at most 30');
      if (guide.handle !== undefined && !['single', 'both', 'bar'].includes(guide.handle)) out.push('handle must be "single", "both" or "bar"');
      if (guide.handle === 'both' && ['flex', 'abduct', 'rotate', 'elbow', 'palm'].some((k) => has(`far_${k}`))) out.push('with both hands on one handle the far hand is solved to it: far arm joints are not used');
    } else if (guide.pulley !== undefined || guide.handle !== undefined) out.push('pulley and handle are for cable-column-v1');
    if (guide.cables !== undefined && !(guide.cables === 'crossed' && (guide.equipment || []).some((e) => e.startsWith('cable-crossover')))) out.push('cables can only be "crossed", on a cable crossover');
  }
  if (guide.rig === 'seated-bench-v1') {
    const seatSup = (guide.equipment || []).filter((e) => ['flat-bench-v1', 'incline-bench-v1', 'preacher-bench-v1', 'back-extension-v1', 'ab-crunch-v1', ...ARM_MACHINES].includes(e));
    if (seatSup.length !== 1) out.push('sit on exactly one support: flat-bench-v1, incline-bench-v1, preacher-bench-v1, back-extension-v1, ab-crunch-v1, curl-machine-v1 or triceps-machine-v1');
    if (guide.rest !== undefined && !(guide.rest === 'thighs' && (guide.equipment || []).includes('flat-bench-v1') && (guide.equipment || []).includes('dumbbell-v1'))) out.push('rest can only be "thighs", on flat-bench-v1 with dumbbell-v1');
    if (guide.rest === 'thighs' && (guide.poses || []).some((p) => p.joints && ['torso', 'shoulder', 'elbow', 'supination'].some((k) => k in p.joints))) out.push('with the forearms resting on the thighs only the wrist moves: torso, shoulder, elbow and supination are not used');
    if (guide.rest !== 'thighs' && (guide.poses || []).some((p) => p.joints && 'wrist' in p.joints)) out.push('wrist needs "rest": "thighs"');
    const loads = (guide.equipment || []).filter((e) => ['dumbbell-v1', 'dumbbell-pair-v1', 'barbell-v1', 'ez-bar-v1'].includes(e));
    const machineOnly = ['back-extension-v1', 'ab-crunch-v1', ...ARM_MACHINES].find((e) => (guide.equipment || []).includes(e));
    if (machineOnly ? loads.length !== 0 : loads.length !== 1) out.push(machineOnly ? `the ${{ 'curl-machine-v1': 'curl', 'triceps-machine-v1': 'triceps', 'ab-crunch-v1': 'ab crunch' }[machineOnly] || 'back extension'} machine takes no load` : 'hold exactly one load: dumbbell-v1, dumbbell-pair-v1, barbell-v1 or ez-bar-v1');
  }
  if (guide.rig === 'legs-side-v1') {
    // Leg machines and calf raises (#325).
    const eq = guide.equipment || [];
    const ms = eq.filter((e) => LEG_IDS.includes(e));
    if (ms.length !== 1) out.push(`use exactly one leg machine or block: ${LEG_IDS.join(', ')}`);
    else {
      const id = ms[0];
      const kind = LEGS[id].kind;
      const has = (k) => (guide.poses || []).some((p) => p.joints && k in p.joints);
      const loads = eq.filter((e) => ['dumbbell-pair-v1', 'dumbbell-v1'].includes(e));
      const bench = eq.includes('flat-bench-v1');
      if (bench && id !== 'calf-block-v1') out.push('flat-bench-v1 is only for a seated calf raise on calf-block-v1');
      if (id === 'calf-block-v1' ? loads.length > 1 || (bench ? loads.length !== 1 : eq.includes('dumbbell-v1')) : loads.length) out.push(id === 'calf-block-v1' ? 'on calf-block-v1: standing, dumbbell-pair-v1 or nothing; seated on flat-bench-v1, dumbbell-pair-v1 or dumbbell-v1 (single leg)' : `${id} takes no dumbbells`);
      if (kind === 'calf' && has('knee')) out.push('a calf raise moves the heel: knee is not used');
      if (has('hip') !== (kind === 'kick') && has('hip')) out.push('hip is for glute-kickback-v1');
      if (kind === 'kick' && has('heel')) out.push('on glute-kickback-v1 the hip and knee move: heel is not used');
      if ((kind === 'knee' || kind === 'hack') && has('heel')) out.push(`heel is for calf raises and the leg press calf raise; on ${id} only the knee moves`);
    }
  }
  if (['supine-bench-v1', 'supine-barbell-v1'].includes(guide.rig)) {
    const sup = (guide.equipment || []).filter((e) => SUPPORTS.includes(e));
    if (sup.length !== 1) out.push(`lie on exactly one support: ${SUPPORTS.filter((e) => rig.equipment.includes(e)).join(', ')}`);
  }
  if (guide.rig === 'supine-bench-v1' && ['dumbbell-v1', 'dumbbell-pair-v1'].every((e) => (guide.equipment || []).includes(e))) out.push('use one dumbbell (dumbbell-v1) or a pair (dumbbell-pair-v1), not both');
  if (guide.rig === 'supine-bench-v1' && (guide.equipment || []).filter((e) => ['dumbbell-v1', 'dumbbell-pair-v1', 'dumbbell-goblet-v1', 'ez-bar-v1'].includes(e)).length !== 1) out.push('hold exactly one load: dumbbell-v1, dumbbell-pair-v1, dumbbell-goblet-v1 or ez-bar-v1');
  if (guide.stance !== undefined && !((guide.rig === 'grounded-side-v1' && ['split', 'kneel'].includes(guide.stance)) || (guide.rig === 'standing-front-v1' && ['wide', 'split', 'seated', 'kneel', 'side-step'].includes(guide.stance)))) out.push('stance can be "split" or "kneel" on the grounded-side-v1 rig, or "wide", "split", "seated", "kneel" or "side-step" on the standing-front-v1 rig');
  const splitOnly = ['front', 'back', 'lift', 'rearLift', 'toes', 'laces', 'drop', 'hipx'];
  if (guide.rig === 'grounded-side-v1' && guide.stance === 'split' && (guide.poses || []).some((p) => p.joints && ['shin', 'knee', 'stagger'].some((k) => k in p.joints))) out.push('a split stance places the feet and hips (front, back, drop, hipx): shin, knee and stagger are not used');
  if (guide.rig === 'grounded-side-v1' && guide.stance === 'kneel' && (guide.poses || []).some((p) => p.joints && ['shin', 'knee', 'stagger', ...splitOnly.filter((k) => k !== 'hipx')].some((k) => k in p.joints))) out.push('a kneeling stance places the legs itself: only hipx moves the hips');
  if (guide.rig === 'grounded-side-v1' && !['split', 'kneel'].includes(guide.stance) && (guide.poses || []).some((p) => p.joints && splitOnly.some((k) => k in p.joints))) out.push(`${splitOnly.join(', ')} need "stance": "split"`);
  if (['step-box-v1', 'flat-bench-v1'].some((e) => (guide.equipment || []).includes(e)) && guide.rig === 'grounded-side-v1' && guide.stance !== 'split') out.push('the step box and rear-foot bench need "stance": "split"');
  if ((guide.equipment || []).includes('single-handle-v1') && ![...FRONT_CABLE_IDS, 'lat-pulldown-v1'].some((e) => (guide.equipment || []).includes(e))) out.push(`single-handle-v1 goes on a cable or band: ${FRONT_CABLE_IDS.join(', ')} or lat-pulldown-v1`);
  if (guide.rig === 'seated-side-v1' && guide.grip !== undefined) {
    // Lat pulldown grips (#321).
    if (!(guide.equipment || []).includes('lat-pulldown-v1') || !guide.grip || !PULLDOWN_GRIPS[guide.grip.width] || !['down', 'up', 'neutral'].includes(guide.grip.palms)) out.push(`grip on the seated-side-v1 rig is for lat-pulldown-v1: width ${Object.keys(PULLDOWN_GRIPS).join(', ')}; palms down, up or neutral`);
  }
  if ((guide.equipment || []).includes('smith-v1') && !(guide.equipment || []).some((e) => e === 'barbell-v1' || e === 'barbell-back-v1')) out.push('smith-v1 needs barbell-v1 or barbell-back-v1: the rails carry the bar');
  if ((guide.equipment || []).includes('thigh-brace-v1') && !['dumbbell-v1', 'kettlebell-v1'].some((e) => (guide.equipment || []).includes(e))) out.push('thigh-brace-v1 braces the free hand: use it with one dumbbell or kettlebell');
  const dumbbellGrip = DUMBBELL_GRIPS[guide.rig] && (guide.equipment || []).some((e) => e === 'dumbbell-pair-v1' || e === 'dumbbell-v1') && !(guide.equipment || []).includes('barbell-v1');
  if (guide.grip !== undefined && dumbbellGrip) {
    const g = guide.grip;
    if (!g || typeof g !== 'object' || Object.keys(g).some((k) => k !== 'palms')) out.push('a dumbbell grip has only palms');
    else if (!DUMBBELL_GRIPS[guide.rig].includes(g.palms)) out.push(`dumbbell grip palms must be ${DUMBBELL_GRIPS[guide.rig].map((p) => `"${p}"`).join(' or ')} on the ${guide.rig} rig`);
  } else if (guide.grip !== undefined && (guide.equipment || []).includes('ez-bar-v1')) {
    const g = guide.grip;
    if (!g || typeof g !== 'object' || Object.keys(g).some((k) => !['width', 'palms'].includes(k))) out.push('grip has only width and palms');
    else {
      if (!(g.width in EZ_GRIPS.widths)) out.push(`EZ bar grip width must be ${Object.keys(EZ_GRIPS.widths).map((w) => `"${w}"`).join(' or ')}`);
      if (!EZ_GRIPS.palms.includes(g.palms)) out.push('grip palms must be "up" or "down"');
    }
  } else if (guide.grip !== undefined && guide.rig !== 'seated-side-v1') {
    const table = GRIPS[guide.rig];
    const g = guide.grip;
    if (!table || !(guide.equipment || []).some((e) => ['barbell-v1', ...FRONT_CABLE_IDS].includes(e))) out.push(`grip is only for a barbell held in the hands (barbell-v1, or a bar on cable-high-v1 or band-high-v1, on ${Object.keys(GRIPS).join(' or ')}) or dumbbells (on ${Object.keys(DUMBBELL_GRIPS).join(' or ')})`);
    else if (!g || typeof g !== 'object' || Object.keys(g).some((k) => !['width', 'palms'].includes(k))) out.push('grip has only width and palms');
    else {
      if (!(g.width in table.widths)) out.push(`grip width must be ${Object.keys(table.widths).map((w) => `"${w}"`).join(' or ')} on the ${guide.rig} rig`);
      if (!table.palms.includes(g.palms)) out.push('grip palms must be "up" or "down"');
    }
  }
  if ('_help' in guide) out.push('remove the template\'s _help notes before saving the guide');
  if (!guide.title) out.push('title is missing');
  const poses = guide.poses || [];
  if (poses.length < 1 || poses.length > 6) out.push('a guide has 1 to 6 poses');
  const ids = new Set();
  for (const [i, p] of poses.entries()) {
    const at = `pose ${i + 1}`;
    if (!p.id || ids.has(p.id)) out.push(`${at}: id missing or repeated`);
    ids.add(p.id);
    if (!p.label || p.label.length > 12) out.push(`${at}: label missing or longer than 12 characters`);
    if (!p.description || p.description.length > 160) out.push(`${at}: description missing or longer than 160 characters`);
    if (p.arrow != null && !['up', 'down'].includes(p.arrow)) out.push(`${at}: arrow must be "up", "down" or null`);
    if (rig) {
      for (const [k, v] of Object.entries(p.joints || {})) {
        const lim = rig.limits[k];
        if (!lim) out.push(`${at}: unknown joint "${k}"`);
        else if (typeof v !== 'number' || v < lim[0] || v > lim[1]) out.push(`${at}: ${k} ${v} is outside ${lim[0]} to ${lim[1]}`);
      }
    }
  }
  const t = guide.timing || {};
  if (!(t.move_ms >= 300 && t.move_ms <= 3000) || !(t.hold_ms >= 200 && t.hold_ms <= 3000)) out.push('timing needs move_ms 300-3000 and hold_ms 200-3000');
  const r = guide.review || {};
  if (!r.status || !r.checked || !(r.references || []).length) out.push('review needs a status, the date it was checked and at least one reference');
  if (!guide.source || !guide.source.artwork) out.push('source.artwork must say where the drawing comes from');
  // Shared-figure rigs: contacts hold and everything stays in the picture, at every
  // pose and part way between them.
  if (RIGS3D[guide.rig] && out.length === 0) {
    const c = checkLoop(guide);
    if (c.contact > CONTACT_TOLERANCE) out.push(`${c.contactName} drifts ${r1(c.contact)} units from its contact (at ${c.where})`);
    if (c.outside > 0) out.push(`the figure or equipment leaves the picture by ${r1(c.outside)} units (at ${c.where2})`);
    if (c.floor > 0.5) out.push(`the ${c.floorWhat || "barbell's plates sink"} ${r1(c.floor)} units into the floor (at ${c.where3})`);
    if (c.sink > 0.5) out.push(`the ${c.sinkName} goes ${r1(c.sink)} units into the floor (at ${c.where4})`);
  }
  return out;
}

// ---------------------------------------------------------------- shared-figure rigs (#261)
//
// The same mint mannequin as the pilot, posed in 3D so the body can stand on the
// floor, lie on a bench or brace on one, and seen at an angle so both arms show.
// World units match the pilot's: x forward along the body's facing or lying
// direction, y up from the floor (y = 0), z towards the camera. A camera turns a
// point into the picture with an oblique projection:
//
//   picture x = origin x + x + z * kx      picture y = origin y - y + z * ky
//
// Planes facing the camera (x-y) keep their true shape, so the torso, head and
// pelvis are drawn with the pilot's outlines.
//
// Contacts (feet on the floor, back on the bench, a hand or knee braced on it) are
// fixed points of the rig, not results of the angles: legs and arms that touch them
// are solved to reach them, so they hold at every pose and every frame between.
// checkLoop() measures how far any contact drifts and whether anything leaves the
// picture, and problems() reports both.

export const CAMERAS = {
  side: { kx: 0.35, ky: 0.22 },
  'side-three-quarter': { kx: -0.32, ky: 0.38 },
  'front-three-quarter': { kx: 0.36, ky: 0.26 },
};

const BODY = { torso: 54, neck: 9, upperArm: 34, forearm: 30, thigh: 44, shin: 44, foot: 20, shoulderHalf: 13, hipHalf: 7 };
const CONTACT_TOLERANCE = 0.05;

export const RIGS3D = {
  // Standing on the floor, seen from the side, facing right. Built up from the
  // ankles, so the feet stay planted whatever the knees and hips do.
  'grounded-side-v1': {
    camera: 'side',
    viewBox: [44, 40, 168, 196],
    origin: [118, 224],
    // thigh-brace-v1: with one dumbbell or kettlebell, the free hand braces on the front
    // thigh. incline-bench-v1: a chest pad along the first pose's torso. smith-v1: the bar
    // runs on Smith machine rails (#319).
    // kettlebell-two-hand-v1: one bell swung in both hands; cable-low-v1: a rope from a
    // low pulley behind, between the legs (#326).
    // Split stance (#324): a guide with "stance": "split" places each foot instead of
    // building up from planted ankles. front/back: where the near and far feet are;
    // lift/rearLift: how high (a step box, a bench); toes: the rear heel lifted, the ball
    // of the foot staying put; laces: the rear foot laid top-down on a bench; drop and
    // hipx: where the hips are, below and ahead of standing. step-box-v1: a box under the
    // near foot; flat-bench-v1: a bench under the rear foot. kettlebell-goblet-v1: one
    // kettlebell held by the horns at the chest.
    // cable-high-v1 / band-high-v1 (#323): a high pulley or a band anchored high in front;
    // a rope with both hands together (spread parts the rope's ends), or with a grip, a
    // straight bar. cable-low-front-v1: the same from a low pulley ahead of the feet;
    // band-floor-v1: a band stood on, under the feet (#322). single-handle-v1: one handle
    // in the near hand instead, the far arm hanging relaxed.
    equipment: ['dumbbell-goblet-v1', 'dumbbell-v1', 'dumbbell-pair-v1', 'barbell-v1', 'barbell-back-v1', 'ez-bar-v1', 'kettlebell-v1', 'thigh-brace-v1', 'incline-bench-v1', 'smith-v1', 'kettlebell-two-hand-v1', 'cable-low-v1', 'step-box-v1', 'flat-bench-v1', 'kettlebell-goblet-v1', 'cable-high-v1', 'band-high-v1', 'cable-low-front-v1', 'band-floor-v1', 'single-handle-v1', 'cable-mid-v1', 'band-mid-v1'],
    // Barbells and a dumbbell in each hand reach much further (overhead, the plates):
    // those guides are framed to fit their own whole loop instead.
    views: { 'barbell-v1': 'fit', 'barbell-back-v1': 'fit', 'dumbbell-pair-v1': 'fit', 'dumbbell-v1': 'fit', 'ez-bar-v1': 'fit', 'kettlebell-v1': 'fit', 'kettlebell-two-hand-v1': 'fit', 'cable-low-v1': 'fit', 'cable-high-v1': 'fit', 'band-high-v1': 'fit', 'cable-low-front-v1': 'fit', 'band-floor-v1': 'fit', 'cable-mid-v1': 'fit', 'band-mid-v1': 'fit' },
    // torso to 90 for rows with the back parallel to the floor; shrug lifts the shoulders;
    // stagger puts the far foot forward (#319).
    limits: { shin: [-10, 45], knee: [0, 150], torso: [-10, 90], shoulder: [-180, 180], elbow: [0, 170], supination: [0, 1], shrug: [0, 6], stagger: [0, 30], front: [-20, 80], back: [-90, 40], lift: [0, 50], rearLift: [0, 50], toes: [0, 70], laces: [0, 1], drop: [-50, 50], hipx: [-50, 60], spread: [0, 1], crunch: [0, 60] },
    defaults: { shin: 0, knee: 0, torso: 0, shoulder: 0, elbow: 0, supination: 0, shrug: 0, stagger: 0, front: 0, back: 0, lift: 0, rearLift: 0, toes: 0, laces: 0, drop: 0, hipx: 0, spread: 0, crunch: 0 },
    fitWhen: ['front', 'back', 'lift', 'rearLift', 'hipx'],
    fitOver: ['shoulder', 120],
    arrowAt: 'hip',
    arrowDx: -24, // behind the hips, clear of the thighs
    shadow: 40,
  },
  // Lying face up on a flat bench, head to the left, feet planted on the floor,
  // seen from the front three-quarter so both arms show. Back, hips and feet are
  // fixed; each arm is posed on its own.
  'supine-bench-v1': {
    camera: 'front-three-quarter',
    viewBox: [18, 70, 240, 166],
    origin: [150, 222],
    // Support: a flat bench, the 30-degree incline bench or the floor (#315). One
    // dumbbell (dumbbell-v1) goes in the near hand only; the far arm is free.
    // Pullovers (#319): one dumbbell in both hands (dumbbell-goblet-v1) or an EZ bar.
    equipment: ['flat-bench-v1', 'dumbbell-pair-v1', 'incline-bench-v1', 'floor-v1', 'dumbbell-v1', 'dumbbell-goblet-v1', 'ez-bar-v1'],
    views: { 'incline-bench-v1': 'fit', 'floor-v1': 'fit' },
    // A guide that sweeps the arms (around the world) reaches past the usual picture.
    fitWhen: ['near_sweep', 'far_sweep', 'near_over', 'far_over', 'near_fold', 'far_fold'],
    // Shoulder below 0 brings the arms in across the chest (squeeze press); past 95 the
    // upper arms reach the floor in a floor press. Elbows fold to 160 for Tate presses.
    // Sweep turns the whole arm about the line out of the chest, toward the hips
    // (positive) or the head (negative): arm circles like around the world (#316).
    limits: {
      near_shoulder: [-25, 110], near_elbow: [0, 160], near_tuck: [0, 70], near_sweep: [-90, 90], near_over: [0, 160], near_fold: [0, 150],
      far_shoulder: [-25, 110], far_elbow: [0, 160], far_tuck: [0, 70], far_sweep: [-90, 90], far_over: [0, 160], far_fold: [0, 150],
    },
    defaults: { near_shoulder: 0, near_elbow: 0, near_tuck: 0, near_sweep: 0, near_over: 0, near_fold: 0, far_shoulder: 0, far_elbow: 0, far_tuck: 0, far_sweep: 0, far_over: 0, far_fold: 0 },
    arrowAt: 'nearHand',
    shadow: 70,
  },
  // Braced on a flat bench with the far knee and far hand, near foot on the floor,
  // torso hinged forward, facing right, seen from the near side three-quarter. The
  // three contacts are fixed; the near arm is posed.
  'hinge-bench-side-v1': {
    camera: 'side-three-quarter',
    viewBox: [14, 80, 184, 156],
    origin: [104, 222],
    equipment: ['flat-bench-v1', 'dumbbell-v1'],
    limits: { torso: [60, 88], shoulder: [-90, 60], elbow: [0, 150] }, // below about 68 the far hand can't reach the bench: the checks say so
    defaults: { torso: 75, shoulder: 0, elbow: 0 },
    arrowAt: 'nearHand',
    shadow: 70,
  },
  // Barbell bench press: lying face up as in supine-bench-v1, both hands on one bar
  // a fixed grip apart. `press` moves the bar along its path from the chest (0) to
  // straight arms over the shoulders (1); the arms bend to follow it, elbows angled
  // out from the body by `tuck`.
  'supine-barbell-v1': {
    camera: 'front-three-quarter',
    viewBox: [0, 30, 272, 206],
    origin: [150, 222],
    equipment: ['flat-bench-v1', 'barbell-v1', 'incline-bench-v1', 'decline-bench-v1', 'smith-v1'],
    views: { 'incline-bench-v1': 'fit', 'decline-bench-v1': 'fit', 'smith-v1': 'fit' },
    limits: { press: [0, 1], tuck: [20, 80] },
    defaults: { press: 1, tuck: 50 },
    arrowAt: 'nearHand',
    arrowDx: 28,
    shadow: 70,
  },
  // Standing, facing the camera, seen from the front three-quarter (#362). Feet planted.
  // Each arm moves out of the side view's plane: forward (flex), out to the side
  // (abduct) and turning about its own length (rotate), then the elbow bends. Guides
  // are framed to fit their loop.
  'standing-front-v1': {
    camera: 'front-three-quarter',
    viewBox: [40, 20, 170, 216],
    origin: [118, 224],
    // "stance": "wide" (#324): width spreads the feet, turnout turns the toes out, drop
    // lowers the hips. dumbbell-goblet-v1: one dumbbell hanging from both hands.
    // cable-side-v1 (#323): a single handle in the near hand from a high pulley on the far
    // side, so the cable crosses in front of the body; the far arm hangs relaxed.
    // cable-crossover-v1 (#322): a column on each side with its pulley just above the
    // shoulders, a handle in each hand.
    // Flies and rear delts (#317): "stance": "split" steps the near foot forward (stride);
    // "stance": "seated" sits on flat-bench-v1 or a pec deck, knees toward the camera.
    // cable-crossover-low-v1 has its pulleys near the floor; "cables": "crossed" runs each
    // hand's cable to the opposite column; cable-crossover-high-v1 has them at the top
    // (#321), and "stance": "kneel" kneels between the columns. cable-side-low-v1 is the side column with a low
    // pulley. band-floor-v1 runs a band from each foot to its hand, band-behind-v1 from an
    // anchor behind the chest, band-hands-v1 between the hands. pec-deck-v1 and
    // pec-deck-reverse-v1 (chest against the pad) swing handles about the shoulders.
    // cable-face-v1: a rope from a pulley at eye level straight ahead (face pulls).
    equipment: ['dumbbell-v1', 'dumbbell-pair-v1', 'barbell-v1', 'dumbbell-goblet-v1', 'cable-side-v1', 'cable-crossover-v1', 'cable-crossover-low-v1', 'cable-crossover-high-v1', 'cable-side-low-v1', 'band-floor-v1', 'band-behind-v1', 'band-hands-v1', 'pec-deck-v1', 'pec-deck-reverse-v1', 'flat-bench-v1', 'cable-face-v1', 'cable-column-v1', 'band-loop-v1', 'hip-machine-v1'],
    views: { 'dumbbell-v1': 'fit', 'dumbbell-pair-v1': 'fit', 'barbell-v1': 'fit', 'dumbbell-goblet-v1': 'fit', 'cable-side-v1': 'fit', 'cable-crossover-v1': 'fit', 'cable-crossover-low-v1': 'fit', 'cable-crossover-high-v1': 'fit', 'cable-side-low-v1': 'fit', 'band-floor-v1': 'fit', 'band-behind-v1': 'fit', 'band-hands-v1': 'fit', 'pec-deck-v1': 'fit', 'pec-deck-reverse-v1': 'fit', 'cable-face-v1': 'fit', 'cable-column-v1': 'fit', 'band-loop-v1': 'fit', 'hip-machine-v1': 'fit' },
    limits: {
      torso: [-10, 90], knee: [0, 30], width: [0, 30], turnout: [0, 45], drop: [0, 50], stride: [0, 40],
    near_flex: [-40, 180], near_abduct: [-30, 180], near_rotate: [-90, 90], near_elbow: [0, 150], near_palm: [0, 1], near_sweep: [-60, 120],
    far_flex: [-40, 180], far_abduct: [-30, 180], far_rotate: [-90, 90], far_elbow: [0, 150], far_palm: [0, 1], far_sweep: [-60, 120],
      // #327: the torso bent sideways and twisted about the spine (positive toward the far
      // side, +x); side steps place each foot (near_foot, far_foot); the hip machine spreads
      // the thighs.
      bend: [-40, 40], twist: [-70, 70], near_foot: [-60, 30], far_foot: [-30, 60], spread: [0, 45],
      // #346: the hips shifted across over one foot in a side-step stance (side lunge).
      shift: [-40, 40],
    },
    defaults: { torso: 0, bend: 0, twist: 0, near_foot: -9, far_foot: 9, shift: 0, spread: 0, knee: 0, width: 0, turnout: 0, drop: 0, stride: 0, near_flex: 0, near_abduct: 0, near_rotate: 0, near_elbow: 0, near_palm: 0, near_sweep: 0, far_flex: 0, far_abduct: 0, far_rotate: 0, far_elbow: 0, far_palm: 0, far_sweep: 0 },
    // A side lunge (#346) reaches past the usual picture.
    fitWhen: ['shift'],
    // Bodyweight moves with no load (#349: arm circles, torso twists) are framed to fit too.
    fitBare: true,
    arrowAt: 'nearHand',
    arrowDx: -22,
    arrowFit: true, // the framing makes room for the arrow beside the hand
    shadow: 34,
    steps: [['near_foot', 'near_lift'], ['far_foot', 'far_lift']],
  },
  // Hip thrusts and glute bridges (#326): upper back on the edge of a bench behind
  // (flat-bench-v1) or shoulders on the floor (floor-v1), knees bent, feet planted. `hips`
  // turns the torso about the shoulders: 0 level with them, negative hips lower, positive
  // higher. The hands are solved to the load resting on the hips.
  // Held up by the hands (#318), seen from the side, facing right. The body is posed from
  // the hips (torso lean, arm angles as on grounded-side-v1, thighs forward from straight
  // down by hip, shins back by knee) and then hung from the fixed handles.
  // assisted-dip-v1: dip handles on a tall frame and an assist pad under the knees.
  'support-side-v1': {
    camera: 'side',
    viewBox: [0, 0, 240, 236],
    origin: [118, 224],
    equipment: ['assisted-dip-v1', 'assisted-pullup-v1'],
    views: { 'assisted-dip-v1': 'fit', 'assisted-pullup-v1': 'fit' },
    limits: { torso: [-20, 60], shoulder: [-90, 180], elbow: [0, 150], hip: [-20, 120], knee: [0, 150] },
    defaults: { torso: 0, shoulder: 0, elbow: 0, hip: 0, knee: 0 },
    arrowAt: 'hip',
    arrowDx: 30,
    shadow: 50,
  },
  'hip-thrust-side-v1': {
    camera: 'side',
    viewBox: [0, 40, 240, 196],
    origin: [118, 224],
    equipment: ['flat-bench-v1', 'floor-v1', 'barbell-v1', 'dumbbell-v1'],
    views: { 'flat-bench-v1': 'fit', 'floor-v1': 'fit' },
    limits: { hips: [-45, 40] },
    defaults: { hips: 0 },
    arrowAt: 'nearKnee', // in front of the knee, clear of the plates over the hips
    arrowDx: 18,
    arrowFit: true,
    shadow: 60,
  },
  // Seated on a bench, facing right, seen from the side (#320). Hips on the seat, feet
  // planted. The support is flat-bench-v1 (no back), incline-bench-v1 (a back pad at the
  // angle of the torso in the first pose; the back must stay on it) or preacher-bench-v1
  // (a pad under the upper arms as they are in the first pose; they must stay on it).
  // Arms work as on grounded-side-v1. Framed to fit each guide's loop.
  'seated-bench-v1': {
    camera: 'side',
    viewBox: [20, 20, 200, 216],
    origin: [118, 224],
    // back-extension-v1 (#326): the back extension machine: a pad behind the upper back
    // on a lever that follows the torso, and a roller over the shins. No load.
    // curl-machine-v1 (#322): a biceps curl machine: the preacher pad under the upper arms
    // and a lever pivoting at the elbows, its handle in both hands. No other load.
    // triceps-machine-v1 (#318): the same pad and lever, pressed out by straightening the
    // elbows. smith-v1 (#318): the rails hold a barbell to a straight up-and-down path.
    equipment: ['flat-bench-v1', 'incline-bench-v1', 'preacher-bench-v1', 'dumbbell-v1', 'dumbbell-pair-v1', 'barbell-v1', 'ez-bar-v1', 'back-extension-v1', 'curl-machine-v1', 'triceps-machine-v1', 'smith-v1', 'ab-crunch-v1'],
    views: { 'flat-bench-v1': 'fit', 'incline-bench-v1': 'fit', 'preacher-bench-v1': 'fit', 'back-extension-v1': 'fit', 'ab-crunch-v1': 'fit', 'curl-machine-v1': 'fit', 'triceps-machine-v1': 'fit', 'smith-v1': 'fit' },
    limits: { torso: [-60, 45], shoulder: [-90, 180], elbow: [0, 160], supination: [0, 1], wrist: [-70, 70], crunch: [0, 60] },
    defaults: { torso: 0, shoulder: 0, elbow: 0, supination: 0, wrist: 0, crunch: 0 },
    arrowAt: 'nearHand',
    arrowDx: 22,
    shadow: 50,
  },
  // Seated at a cable machine, facing right, seen from the side. Hips stay on the
  // seat and feet on the floor or footplate; `pull` moves the handle along the
  // machine's path from arms long (0) to the end of the pull (1), and the arms
  // follow it. `torso` leans as in the other rigs (negative leans back).
  'seated-side-v1': {
    camera: 'side',
    viewBox: [16, 4, 220, 232],
    origin: [100, 224],
    equipment: ['lat-pulldown-v1', 'single-handle-v1', 'row-machine-v1', 'lever-row-v1', 'seated-row-v1', 'chest-press-v1', 'lever-chest-press-v1', 'lever-incline-press-v1', 'lever-decline-press-v1', 'shoulder-press-v1', 'lever-shoulder-press-v1', 'dip-machine-v1'],
    views: { 'row-machine-v1': 'fit', 'lever-row-v1': 'fit', 'lever-incline-press-v1': 'fit', 'shoulder-press-v1': 'fit', 'lever-shoulder-press-v1': 'fit', 'dip-machine-v1': 'fit', 'chest-press-v1': 'fit', 'lever-chest-press-v1': 'fit', 'lever-decline-press-v1': 'fit' },
    limits: { torso: [-25, 30], pull: [0, 1] },
    defaults: { torso: 0, pull: 0 },
    arrowAt: 'nearHand',
    shadow: 60,
  },
  // Leg machines and calf raises (#325), seen from the side: see LEGS. `knee` bends the
  // knee (0 straight); `heel` raises the heel about the ball of the foot (negative drops
  // it into a stretch). flat-bench-v1 with calf-block-v1 sits on a bench; dumbbell-pair-v1
  // or dumbbell-v1 add the load (one dumbbell: the single-leg version, near leg).
  'legs-side-v1': {
    camera: 'side',
    viewBox: [20, 20, 200, 216],
    origin: [118, 224],
    equipment: ['leg-press-v1', 'leg-press-45-v1', 'hack-squat-v1', 'leg-curl-v1', 'lying-leg-curl-v1', 'band-leg-curl-v1', 'leg-extension-v1', 'bench-leg-extension-v1', 'calf-machine-v1', 'seated-calf-v1', 'calf-block-v1', 'flat-bench-v1', 'dumbbell-pair-v1', 'dumbbell-v1', 'glute-kickback-v1'],
    views: { 'leg-press-v1': 'fit', 'leg-press-45-v1': 'fit', 'hack-squat-v1': 'fit', 'leg-curl-v1': 'fit', 'lying-leg-curl-v1': 'fit', 'band-leg-curl-v1': 'fit', 'leg-extension-v1': 'fit', 'bench-leg-extension-v1': 'fit', 'calf-machine-v1': 'fit', 'seated-calf-v1': 'fit', 'calf-block-v1': 'fit', 'glute-kickback-v1': 'fit' },
    // hip (#327): the glute kickback's working thigh, swung back (positive) from straight down.
    limits: { knee: [0, 130], heel: [-30, 45], hip: [-70, 70] },
    defaults: { knee: 0, heel: 0, hip: 0 },
    arrowAt: 'hip',
    shadow: 56,
  },
  // The whole body from the side (#346): standing, kneeling, lying, hanging or braced on
  // the hands, facing right. Every joint is posed (see BODY_JOINTS); one point of the body
  // (`anchor`) is held at x, y, and the hands and feet listed in `pins` are solved to reach
  // their targets, so they stay put while the rest moves. Framed to fit each guide's loop.
  'body-side-v1': {
    camera: 'side',
    viewBox: [20, 20, 200, 216],
    origin: [118, 224],
    fit: 'always',
    equipment: ['step-box-v1', 'flat-bench-v1', 'hyperextension-v1', 'decline-bench-v1', 'stability-ball-v1', 'dip-bars-v1', 'pullup-bar-v1', 'rack-bar-v1', 'captains-chair-v1', 'wall-v1', 'stationary-bike-v1', 'elliptical-v1', 'treadmill-v1', 'stair-climber-v1', 'rower-v1', 'dumbbell-v1', 'kettlebell-v1', 'medicine-ball-v1'],
    limits: {
      trunk: [-180, 180], crunch: [-45, 80], head: [-60, 60], twist: [-60, 60], roll: [-60, 60], x: [-200, 200], y: [-20, 260],
      lie: [-180, 180], z: [-120, 120], near_leg_turn: [-90, 90], far_leg_turn: [-90, 90], bell: [0, 1],
      near_hand_z: [-120, 120], far_hand_z: [-120, 120], ball_x: [-200, 200], ball_z: [-120, 120], near_hand_pin: [0, 1], far_hand_pin: [0, 1], near_foot_z: [-120, 120], far_foot_z: [-120, 120], near_arm_turn: [-120, 120], far_arm_turn: [-120, 120], near_leg_open: [-30, 90], far_leg_open: [-30, 90],
      near_leg_out: [-40, 70], far_leg_out: [-40, 70], near_arm_out: [-40, 180], far_arm_out: [-40, 180],
      near_hip: [-60, 170], far_hip: [-60, 170], near_knee: [0, 165], far_knee: [0, 165], near_ankle: [-40, 90], far_ankle: [-40, 90],
      near_shoulder: [-120, 230], far_shoulder: [-120, 230], near_elbow: [0, 160], far_elbow: [0, 160],
      near_hand_x: [-250, 250], near_hand_y: [-20, 260], far_hand_x: [-250, 250], far_hand_y: [-20, 260],
      near_foot_x: [-250, 250], near_foot_y: [-20, 260], far_foot_x: [-250, 250], far_foot_y: [-20, 260],
    },
    defaults: {
      trunk: 0, crunch: 0, head: 0, twist: 0, roll: 0, x: 0, y: 0,
      lie: 0, z: 0, near_leg_turn: 0, far_leg_turn: 0, bell: 0, near_hand_z: 0, far_hand_z: 0, ball_x: 0, ball_z: 0, near_hand_pin: 1, far_hand_pin: 1, near_foot_z: 0, far_foot_z: 0, near_arm_turn: 0, far_arm_turn: 0, near_leg_open: 0, far_leg_open: 0,
      near_leg_out: 0, far_leg_out: 0, near_arm_out: 0, far_arm_out: 0,
      near_hip: 0, far_hip: 0, near_knee: 0, far_knee: 0, near_ankle: 0, far_ankle: 0,
      near_shoulder: 0, far_shoulder: 0, near_elbow: 0, far_elbow: 0,
      near_hand_x: 0, near_hand_y: 0, far_hand_x: 0, far_hand_y: 0,
      near_foot_x: 0, near_foot_y: 0, far_foot_x: 0, far_foot_y: 0,
    },
    // A pinned hand or foot that moves between two poses lifts as it goes, so it steps.
    steps: [['near_foot_x', 'near_foot_lift'], ['far_foot_x', 'far_foot_lift'], ['near_hand_x', 'near_hand_lift'], ['far_hand_x', 'far_hand_lift'], ['near_hand_z', 'near_hand_lift'], ['far_hand_z', 'far_hand_lift']],
    arrowAt: 'hip',
    arrowDx: 26,
    arrowFit: true,
    shadow: 56,
  },
};

const fitted = new WeakMap();
/**
 * The picture for a guide. Most rigs have one fixed picture; equipment marked 'fit'
 * frames the guide's whole loop (every pose and the frames between) with a margin,
 * so it never moves while playing and nothing is cut off.
 */
export function viewBoxOf(rig, guide) {
  const fit = rig.fit === 'always' || ((guide && guide.equipment) || []).some((e) => rig.views && rig.views[e] === 'fit')
    || !!(rig.fitWhen && guide && (guide.poses || []).some((p) => rig.fitWhen.some((k) => p.joints && p.joints[k])))
    // Arms overhead reach above the usual picture (#323).
    || !!(rig.fitOver && guide && (guide.poses || []).some((p) => p.joints && (p.joints[rig.fitOver[0]] || 0) > rig.fitOver[1]));
  const bare = !!(rig.fitBare && guide && !((guide.equipment || []).length));
  if ((!fit && !bare) || !guide.poses || !guide.poses.length) return rig.viewBox;
  if (fitted.has(guide)) return fitted.get(guide);
  const [x0, y0, x1, y1] = checkLoop(guide, 10, true).box;
  const pad = 6;
  let w = x1 - x0 + pad * 2;
  const hgt = y1 - y0 + pad * 2;
  // Never narrower than three quarters of the height, so the player keeps its shape.
  const extra = Math.max(0, hgt * 0.75 - w);
  w += extra;
  const vb = [Math.round(x0 - pad - extra / 2), Math.round(y0 - pad), Math.ceil(w), Math.ceil(hgt)];
  fitted.set(guide, vb);
  return vb;
}

// Barbells: a 20 kg bar, plates the size of bumper plates. Units are about a centimetre.
// A kettlebell in the rack or press (#316): the bell sits behind the forearm and a little
// below the hand. Radius about a 16 kg bell.
const KETTLEBELL = { radius: 8.5, behind: 9, below: 5, hang: 12 };
const BAR = { half: 64, plateIn: 34, plateOut: 44, plate: 20, grip: 13, wideGrip: 26 };
/**
 * Straight-bar grips (#262). A guide may set `grip: { width, palms }`; without it the
 * rig uses its usual grip. Widths are half the distance between the hands, per rig;
 * the first listed is the rig's usual grip. `palms` records which way the palms face
 * for the review; it is not drawn (the written cue says it).
 */
export const GRIPS = {
  'grounded-side-v1': { widths: { shoulder: 13, wide: 24 }, palms: ['up', 'down'] },
  'seated-bench-v1': { widths: { shoulder: 13, wide: 24 }, palms: ['up', 'down'] },
  'supine-barbell-v1': { widths: { standard: 26, medium: 19, shoulder: 15 }, palms: ['down', 'up'] },
};
/** Dumbbell grips (#315): "across" is the rig's usual handle angle; "neutral" turns the palms to face each other. */
export const DUMBBELL_GRIPS = {
  'supine-bench-v1': ['across', 'neutral'],
  'grounded-side-v1': ['across', 'neutral'],
  'seated-bench-v1': ['across', 'neutral'],
};
/** The EZ bar (#320): hands on the outer angled parts (standard) or the inner bends (close). */
export const EZ_GRIPS = { widths: { standard: 15, close: 9 }, palms: ['up', 'down'] };
const gripOf = (rigId, guide) => {
  const g = guide && guide.grip;
  if (g && (guide.equipment || []).includes('ez-bar-v1')) return { half: EZ_GRIPS.widths[g.width] ?? EZ_GRIPS.widths.standard, palms: g.palms };
  if ((guide && (guide.equipment || []).includes('ez-bar-v1'))) return { half: EZ_GRIPS.widths.standard, palms: 'up' };
  const table = GRIPS[rigId];
  if (!g || !table || !(guide.equipment || []).some((e) => ['barbell-v1', ...FRONT_CABLE_IDS].includes(e))) return null;
  return { half: table.widths[g.width] ?? Object.values(table.widths)[0], palms: g.palms };
};
// Seated machines: seat, feet and the handle's path, fixed by the machine.
// Lat pulldown grips (#321): half the distance between the hands.
export const PULLDOWN_GRIPS = { standard: 32, wide: 40, shoulder: 15, close: 4 };
const FLOOR_FEET = { near: [42, 4, 10], far: [42, 4, -10] };
// How far in front of the torso's centre line a chest pad sits (#321).
const PAD_OUT = 20;
const SEATED = {
  hip: [0, 52, 0],
  seat: { x: [-20, 22], z: [-16, 16], top: 46, pad: 7 },
  'lat-pulldown-v1': { feet: { near: [42, 4, 10], far: [42, 4, -10] }, from: [8, 160], to: [16, 98], grip: 32, pole: [0, -1, 1.2], pulley: [10, 200] },
  'seated-row-v1': { feet: { near: [64, 22, 10], far: [64, 22, -10] }, from: [64, 82], to: [18, 72], grip: 4, pole: [-1, -0.3, 0.6], pulley: [104, 66] }, // cable close to level (#302)
  // Pressing machines (#318): each handle rides a lever about `pivot`, so it moves on an
  // arc from `from` toward `to` (the radius is set by `from`). `press` is how the lever is
  // loaded: a weight stack or plates on the lever.
  'chest-press-v1': { press: 'stack', feet: FLOOR_FEET, pivot: [-6, 196], from: [22, 100], to: [54.2, 116.1], grip: 19, pole: [-1, -0.7, 1.2] },
  'lever-chest-press-v1': { press: 'plates', feet: FLOOR_FEET, pivot: [-6, 196], from: [22, 100], to: [54.2, 116.1], grip: 19, pole: [-1, -0.7, 1.2] },
  'lever-incline-press-v1': { press: 'plates', feet: FLOOR_FEET, pivot: [-40, 186], from: [8, 108], to: [34.5, 132.7], grip: 19, pole: [-1, -0.4, 1.2] },
  'lever-decline-press-v1': { press: 'plates', feet: FLOOR_FEET, pivot: [90, 170], from: [18, 98], to: [45.2, 78.6], grip: 19, pole: [-1, -0.9, 1.2] },
  'shoulder-press-v1': { press: 'stack', feet: FLOOR_FEET, pivot: [-56, 130], from: [4, 120], to: [-6.9, 165.9], grip: 22, pole: [0.2, -1, 1.3] },
  'lever-shoulder-press-v1': { press: 'plates', feet: FLOOR_FEET, pivot: [-56, 130], from: [4, 120], to: [-6.9, 165.9], grip: 22, pole: [0.2, -1, 1.3] },
  // Rows (#321): the handles come back toward the ribs, the chest against a pad.
  // Rows (#321): the handles hang from a pivot high in front; a chest pad holds the torso.
  'row-machine-v1': { press: 'stack', pad: 'chest', feet: FLOOR_FEET, pivot: [75, 200], from: [60, 82], to: [29.1, 90.3], grip: 16, pole: [-1, -0.2, 0.5] },
  'lever-row-v1': { press: 'plates', pad: 'chest', feet: FLOOR_FEET, pivot: [75, 200], from: [60, 82], to: [29.1, 90.3], grip: 16, pole: [-1, -0.2, 0.5] },
  'dip-machine-v1': { press: 'stack', feet: FLOOR_FEET, pivot: [56, 70], from: [-4, 78], to: [0.7, 45.3], grip: 20, pole: [-1, 0.2, 0.5] },
};
/** Where a pressing machine's handle is at `t` (0 to 1) along its lever's arc (#318). */
function leverOf(M) {
  const { pivot, from: [fx, fy], to: [tx, ty] } = M;
  const a0 = Math.atan2(fy - pivot[1], fx - pivot[0]);
  let a1 = Math.atan2(ty - pivot[1], tx - pivot[0]);
  if (a1 - a0 > Math.PI) a1 -= 2 * Math.PI;
  if (a0 - a1 > Math.PI) a1 += 2 * Math.PI;
  return { pivot, R: Math.hypot(fx - pivot[0], fy - pivot[1]), a0, a1 };
}
function leverAt(M, t) {
  const { pivot, R, a0, a1 } = leverOf(M);
  const a = a0 + (a1 - a0) * t;
  return [pivot[0] + R * Math.cos(a), pivot[1] + R * Math.sin(a)];
}

// Fixed contact points and bench boxes, in world units.
const SUPINE = {
  benchTop: 39,
  hip: [0, 49, 0],
  bench: { x: [-118, 16], z: [-13, 13], top: 39, pad: 7 },
  feet: { near: [44, 4, 9], far: [44, 4, -9] },
};
// Supports for lying face up (#315). Each is a frame: the hip, the direction from the
// hips to the head (t) and out of the chest (n). The flat bench reduces exactly to the
// original numbers, so guides on it draw as before.
const INCLINE = {
  angle: 30,
  hip: [0, 52, 0],
  seat: { x: [-14, 22], z: [-14, 14], top: 42, pad: 7 },
  back: { length: 76, half: 13, pad: 7 },
  feet: { near: [42, 4, 10], far: [42, 4, -10] },
};
const FLOOR = {
  hip: [0, 10, 0],
  feet: { near: [30, 4, 10], far: [30, 4, -10] },
  // Elbows and hands rest on the floor at most: the centre of a limb sits this high.
  rest: 4,
};
function supineSupport(eq) {
  if (eq.includes('incline-bench-v1')) {
    const a = rad(INCLINE.angle);
    return { kind: 'incline', on: 'bench', H: INCLINE.hip, t: [-Math.cos(a), Math.sin(a), 0], n: [Math.sin(a), Math.cos(a), 0], feet: INCLINE.feet };
  }
  if (eq.includes('decline-bench-v1')) {
    // Head below the hips (#318); the knees hook over the top of the bench, the ankles
    // under its rollers.
    const a = rad(DECLINE.angle);
    return { kind: 'decline', on: 'bench', H: DECLINE.hip, t: [-Math.cos(a), -Math.sin(a), 0], n: [-Math.sin(a), Math.cos(a), 0], feet: DECLINE.feet, footOn: 'rollers', pole: [0.2, 1, 0] };
  }
  if (eq.includes('floor-v1')) return { kind: 'floor', on: 'floor', H: FLOOR.hip, t: [-1, 0, 0], n: [0, 1, 0], feet: FLOOR.feet };
  return { kind: 'flat', on: 'bench', H: SUPINE.hip, t: [-1, 0, 0], n: [0, 1, 0], feet: SUPINE.feet };
}
// The decline bench (#318): 18 degrees head-down, the hips on its high end and the
// ankles hooked under rollers beyond the knees.
const DECLINE = { angle: 18, hip: [0, 66, 0], feet: { near: [40, 50, 9], far: [40, 50, -9] }, roller: [44, 46], back: { from: -14, length: 84, half: 13, pad: 7 } };
const SUPPORTS = ['flat-bench-v1', 'incline-bench-v1', 'decline-bench-v1', 'floor-v1'];
// Seated on a bench (#320): hips on the seat, feet planted.
// Forearms resting on the thighs (#322): the wrist sits `past` the knee, `lift` above the
// thigh's centre line (thigh plus forearm thickness) and `out` from it; the fist `hand` beyond.
// Wrist curls use a light dumbbell, so its plates (`plate`) are small enough to show the hand.
const REST = { past: 4, lift: 10.5, out: 1.5, hand: 8, plate: 5.5, bench: { x: [-40, 16], z: [-13, 13], top: 44, pad: 7 } };
// The assisted dip machine (#318): handles `grip` either side of the middle, the frame
// behind the lifter, and the knee pad's lever pivoting low at the back.
const ASSIST_DIP = { handle: [0, 124], grip: 22, post: -40, top: 214, pivot: [-40, 34], pad: { back: 30, front: 6, half: 16, thick: 6 } };
// The assisted pull-up (#321): the same machine with its handles at the top of the frame.
const ASSIST_PULLUP = { ...ASSIST_DIP, handle: [10, 206], grip: 24, top: 220 };
const ASSIST = { 'assisted-dip-v1': ASSIST_DIP, 'assisted-pullup-v1': ASSIST_PULLUP };
// Machines with a preacher-style pad and a lever turning about the elbows (#322, #318).
const ARM_MACHINES = ['curl-machine-v1', 'triceps-machine-v1'];
const SEAT = {
  hip: [0, 52, 0],
  top: 44,
  feet: { near: [40, 4, 10], far: [40, 4, -10] },
  bench: { x: [-90, 16], z: [-13, 13], top: 44, pad: 7 },
  seat: { x: [-16, 18], z: [-14, 14], top: 44, pad: 7 },
};
// The preacher pad, along the upper arm: from the armpit (8 from the shoulder) to just
// past the elbow (34), 10 thick.
const PREACHER = { start: 8, length: 32, pad: 10 };
/**
 * The pads a seated pose leans on, placed from the first pose so they never move: the
 * incline back pad along the torso, and the preacher pad under the near upper arm.
 */
function seatPads(first) {
  const B = BODY;
  const along = up3(first.torso, 1);
  const normal = [-along[1], along[0], 0]; // behind the back
  const sh = v3.add(SEAT.hip, up3(first.torso, B.torso));
  const armDir = dn3(first.torso + first.shoulder, 1);
  // The pad surface runs along the upper arm, 5 under it (on the side away from the face).
  const under = [armDir[1], -armDir[0], 0];
  const side = v3.dot(under, [-1, 0, 0]) > 0 ? under : v3.mul(under, -1);
  return {
    back: { along, normal },
    // `origin` is on the arm's own axis (for the contact); the pad's surface is 5 under it.
    preacher: { origin: sh, surface: v3.add(sh, v3.mul(side, 5)), along: armDir, under: side },
  };
}
const HINGE = {
  bench: { x: [-62, 64], z: [-27, 3], top: 44, pad: 7 },
  knee: [-4, 47.5, -9], // far knee resting on the bench
  hand: [52, 47, -14], // far hand flat on the bench
  foot: [-4, 4, 13], // near foot on the floor
};

const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  unit: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
};
const dist3 = (a, b) => v3.len(v3.sub(a, b));
// Forward/up direction in the x-y plane at `a` degrees: 0 straight down / up, positive forward (+x).
const dn3 = (a, l) => [Math.sin(rad(a)) * l, -Math.cos(rad(a)) * l, 0];
const up3 = (a, l) => [Math.sin(rad(a)) * l, Math.cos(rad(a)) * l, 0];

/**
 * Two-bone reach: the middle joint (knee or elbow) for a limb from `root` to
 * `target`, bending towards `pole`. If the target is out of reach the limb goes as
 * far as it can, and the end it returns shows the gap (checkLoop reports it).
 */
function reach(root, target, l1, l2, pole) {
  const d0 = dist3(root, target);
  const d = Math.min(Math.max(d0, Math.abs(l1 - l2) + 1e-6), l1 + l2 - 1e-6);
  const dir = v3.unit(v3.sub(target, root));
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  let side = v3.sub(pole, v3.mul(dir, v3.dot(pole, dir)));
  side = v3.unit(side);
  const mid = v3.add(v3.add(root, v3.mul(dir, a)), v3.mul(side, h));
  const end = v3.add(mid, v3.mul(v3.unit(v3.sub(target, mid)), l2));
  return { mid, end };
}

/** Turn `v` about the unit `axis` by `deg` (Rodrigues). */
const turnAbout = (v, axis, deg) => {
  const a = rad(deg);
  return v3.add(v3.add(v3.mul(v, Math.cos(a)), v3.mul(v3.cross(axis, v), Math.sin(a))), v3.mul(axis, v3.dot(axis, v) * (1 - Math.cos(a))));
};

/**
 * The standing front rig (#362). The figure faces the camera (+z); its right side, the
 * near side, is at -x. Body frame: L across (toward the far side), u up the spine, f
 * forward. For each arm (s = -1 near, +1 far): start hanging (down) with the bend
 * direction forward; flex turns it forward about the shoulder line, abduct turns it out
 * to the side about f, rotate turns the bend direction about the upper arm (positive
 * outward), then the elbow bends toward it. The dumbbell handle runs front to back
 * (palm 0, neutral) or across (palm 1), square to the forearm.
 */
function frontPose(j, eq, P, contacts, held, guide) {
  const B = BODY;
  const { L, u, f } = frontFrame(j.torso, j.bend || 0, j.twist || 0);
  const legUp = (deg) => [0, Math.cos(rad(deg)), Math.sin(rad(deg))];
  if (guide && guide.stance === 'side-step') {
    // Side steps (#327): each foot is placed across (near_foot, far_foot) and the hips sit
    // midway between them, lowered by drop. A foot that moves between two poses lifts off
    // the floor on the way (see stepLift), so a planted foot never slides.
    // The hips sit back as they lower, so the shins stay near upright.
    // shift (#346) moves the hips across toward one foot: a side lunge.
    P.hip = [(j.near_foot + j.far_foot) / 2 + (j.shift || 0), SPLIT.stand - j.drop, -j.drop];
    for (const [side, s] of [['near', -1], ['far', 1]]) {
      const hip = v3.add(P.hip, [s * B.hipHalf, 0, 0]);
      const lift = j[`${side}_lift`] || 0;
      const foot = [j[`${side}_foot`], 4 + lift, 0];
      const leg = reach(hip, foot, B.thigh, B.shin, [s * 0.2, 0, 1]);
      Object.assign(P, { [`${side}Ankle`]: leg.end, [`${side}Knee`]: leg.mid, [`${side}Hip`]: hip });
      contacts.push({ name: `${side} foot ${lift ? 'stepping' : 'on the floor'}`, at: leg.end, target: foot });
    }
  } else if (guide && guide.stance === 'seated' && eq.includes('hip-machine-v1')) {
    // The seated hip abductor and adductor machine (#327): each thigh lies on a lever that
    // turns about an upright axle under the hip, so spread swings the knees apart; the
    // lower legs hang to foot pegs on the levers, and the pads sit at the knees.
    const H = HIP_MACHINE;
    P.hip = H.hip;
    contacts.push({ name: 'hips on the seat', at: v3.sub(P.hip, [0, 8, 0]), target: [0, FRONT_SEAT.top, P.hip[2]] });
    for (const [side, s] of [['near', -1], ['far', 1]]) {
      const hip = v3.add(P.hip, [s * B.hipHalf, 0, 0]);
      const out = rad(j.spread);
      const dir = [s * Math.sin(out), Math.sin(rad(H.rise)), Math.cos(out)];
      const knee = v3.add(hip, v3.mul(v3.unit(dir), B.thigh));
      const ankle = v3.add(knee, v3.mul(v3.unit([s * Math.sin(out) * Math.sin(rad(H.shin)), -Math.cos(rad(H.shin)), Math.cos(out) * Math.sin(rad(H.shin))]), B.shin));
      Object.assign(P, { [`${side}Ankle`]: ankle, [`${side}Knee`]: knee, [`${side}Hip`]: hip });
      // The lever's pad is fixed on the lever at the thigh's length from the axle.
      const axle = [s * B.hipHalf, 0, P.hip[2]];
      const pad = v3.add([axle[0], knee[1], axle[2]], v3.mul([s * Math.sin(out), 0, Math.cos(out)], Math.hypot(knee[0] - axle[0], knee[2] - axle[2])));
      contacts.push({ name: `${side} knee against its pad`, at: knee, target: pad });
    }
  } else if (guide && guide.stance === 'split') {
    // Split stance (#317): the near foot steps forward and the far foot back by half the
    // stride each; the hips sit as high as the legs allow, less drop.
    const half = j.stride / 2;
    const top = 4 + Math.sqrt((B.thigh + B.shin - 0.5) ** 2 - half * half);
    P.hip = [0, Math.min(SPLIT.stand, top) - j.drop, 0];
    for (const [side, s, dz] of [['near', -1, half], ['far', 1, -half]]) {
      const hip = v3.add(P.hip, [s * B.hipHalf, 0, 0]);
      const foot = [s * FRONT.foot, 4, dz];
      const leg = reach(hip, foot, B.thigh, B.shin, [0, 0, 1]);
      Object.assign(P, { [`${side}Ankle`]: leg.end, [`${side}Knee`]: leg.mid, [`${side}Hip`]: hip });
      contacts.push({ name: `${side} foot on the floor`, at: leg.end, target: foot });
    }
  } else if (guide && guide.stance === 'seated') {
    // Seated (#317): hips on the seat, thighs toward the camera, feet on the floor.
    P.hip = FRONT_SEAT.hip;
    contacts.push({ name: 'hips on the seat', at: v3.sub(P.hip, [0, 8, 0]), target: [0, FRONT_SEAT.top, 0] });
    for (const [side, s] of [['near', -1], ['far', 1]]) {
      const hip = v3.add(P.hip, [s * B.hipHalf, 0, 0]);
      const foot = [s * FRONT_SEAT.footX, 4, FRONT_SEAT.footZ];
      const leg = reach(hip, foot, B.thigh, B.shin, [s * 0.8, 1, 0.3]); // knees apart, so the thighs show
      Object.assign(P, { [`${side}Ankle`]: leg.end, [`${side}Knee`]: leg.mid, [`${side}Hip`]: hip });
      contacts.push({ name: `${side} foot on the floor`, at: leg.end, target: foot });
    }
  } else if (guide && guide.stance === 'kneel') {
    // Tall kneeling (#321): knees on the floor under the hips, shins flat behind.
    for (const [side, s] of [['near', -1], ['far', 1]]) {
      const knee = [s * FRONT.foot, KNEEL.knee, 0];
      Object.assign(P, { [`${side}Ankle`]: [s * FRONT.foot, KNEEL.ankle, -Math.sqrt(B.shin * B.shin - (KNEEL.knee - KNEEL.ankle) ** 2)], [`${side}Knee`]: knee, [`${side}Hip`]: v3.add(knee, [0, B.thigh, 0]) });
      contacts.push({ name: `${side} knee on the floor`, at: knee, target: [s * FRONT.foot, KNEEL.knee, 0] });
    }
    P.hip = v3.mul(v3.add(P.nearHip, P.farHip), 0.5);
  } else if (guide && guide.stance === 'wide') {
    // Wide stance (#324): feet wide and turned out; the hips drop straight down and each
    // knee bends out over its toes.
    P.hip = [0, SPLIT.stand - j.drop, 0];
    for (const [side, s] of [['near', -1], ['far', 1]]) {
      const hip = v3.add(P.hip, [s * B.hipHalf, 0, 0]);
      const foot = [s * (FRONT.foot + j.width), 4, 0];
      const t = rad(j.turnout);
      const leg = reach(hip, foot, B.thigh, B.shin, [s * Math.sin(t), 0, Math.cos(t)]);
      Object.assign(P, { [`${side}Ankle`]: leg.end, [`${side}Knee`]: leg.mid, [`${side}Hip`]: hip });
      contacts.push({ name: `${side} foot on the floor`, at: leg.end, target: foot });
    }
  } else {
    for (const [side, s] of [['near', -1], ['far', 1]]) {
      const ankle = [s * FRONT.foot, 4, 0];
      const knee = v3.add(ankle, v3.mul(legUp(j.knee * 0.5), B.shin));
      const hip = v3.add(knee, v3.mul(legUp(j.knee * 0.5 - j.knee), B.thigh));
      Object.assign(P, { [`${side}Ankle`]: ankle, [`${side}Knee`]: knee, [`${side}Hip`]: hip });
      contacts.push({ name: `${side} foot on the floor`, at: ankle, target: [s * FRONT.foot, 4, 0] });
    }
    P.hip = v3.mul(v3.add(P.nearHip, P.farHip), 0.5);
  }
  P.shoulderC = v3.add(P.hip, v3.mul(u, B.torso));
  const column = eq.includes('cable-column-v1') ? (guide.handle || 'single') : null;
  const single = eq.includes('dumbbell-v1') || eq.includes('cable-side-v1') || eq.includes('cable-side-low-v1') || column === 'single' || column === 'both';
  const pecDeck = eq.includes('pec-deck-v1') || eq.includes('pec-deck-reverse-v1');
  const arms = {};
  for (const [side, s] of [['near', -1], ['far', 1]]) {
    const sh = v3.add(P.shoulderC, v3.mul(L, s * B.shoulderHalf));
    const relaxed = single && side === 'far' && column !== 'both';
    // On a pec deck the lever carries the arm round an upright axle: the arm keeps its
    // first-pose shape and swings about the vertical by the change in flex, so the
    // handle stays on the lever's circle.
    const swing = pecDeck && guide.poses && guide.poses.length ? guide.poses[0].joints : null;
    const q = (k) => (relaxed ? { flex: 0, abduct: 6, rotate: 0, elbow: 10, palm: 0 }[k] : ((swing && k !== 'palm' ? swing : j)[`${side}_${k}`] ?? 0));
    const down = v3.mul(u, -1);
    const flexAxis = v3.mul(L, -1);
    let d = turnAbout(down, flexAxis, q('flex'));
    let b = turnAbout(f, flexAxis, q('flex'));
    let across = turnAbout(L, flexAxis, q('flex'));
    d = turnAbout(d, f, s * q('abduct'));
    b = turnAbout(b, f, s * q('abduct'));
    across = turnAbout(across, f, s * q('abduct'));
    b = turnAbout(b, d, -s * q('rotate'));
    across = turnAbout(across, d, -s * q('rotate'));
    // sweep (#348) then turns the whole arm about the spine: positive carries it across the
    // chest toward the other side (a cross-body stretch), negative opens it out behind.
    const sweep = relaxed ? 0 : (j[`${side}_sweep`] ?? 0);
    if (sweep) {
      d = turnAbout(d, u, -s * sweep);
      b = turnAbout(b, u, -s * sweep);
      across = turnAbout(across, u, -s * sweep);
    }
    if (swing) {
      const yaw = s * PEC_SWING * ((j[`${side}_flex`] ?? 0) - (swing[`${side}_flex`] ?? 0));
      d = turnAbout(d, u, yaw);
      b = turnAbout(b, u, yaw);
      across = turnAbout(across, u, yaw);
    }
    const el = rad(q('elbow'));
    const fore = v3.add(v3.mul(d, Math.cos(el)), v3.mul(b, Math.sin(el)));
    const elbow = v3.add(sh, v3.mul(d, B.upperArm));
    const hand = v3.add(elbow, v3.mul(fore, B.forearm));
    Object.assign(P, { [`${side}Shoulder`]: sh, [`${side}Elbow`]: elbow, [`${side}Hand`]: hand });
    const neutral = v3.sub(v3.mul(b, Math.cos(el)), v3.mul(d, Math.sin(el)));
    arms[side] = v3.unit(v3.add(v3.mul(neutral, 1 - q('palm')), v3.mul(across, q('palm') + 1e-6)));
  }
  if (eq.includes('hip-machine-v1')) {
    // Both hands hold the handles beside the seat (#327).
    for (const [side, s] of [['near', -1], ['far', 1]]) {
      const grip = [s * HIP_MACHINE.handle[0], HIP_MACHINE.handle[1], HIP_MACHINE.handle[2]];
      const arm = reach(P[`${side}Shoulder`], grip, B.upperArm, B.forearm, [s, 0, -0.6]);
      Object.assign(P, { [`${side}Elbow`]: arm.mid, [`${side}Hand`]: arm.end });
      contacts.push({ name: `${side} hand on its handle`, at: arm.end, target: grip });
    }
  } else if (column) {
    // A cable column (#327) at the side, behind or in front, its pulley at any height.
    // One handle in the near hand (the far arm hangs), both hands on one handle (the far
    // hand solved to sit beside the near one), or a short straight bar between the hands.
    const pulley = columnPulley(guide);
    if (column === 'both') {
      // The near arm's joints aim the handle; it sits in front of the chest, as far out
      // as both arms reach with a soft elbow, and each hand is solved to its side of it.
      const dir = v3.unit(v3.sub(P.nearHand, P.nearShoulder));
      const m = 0.97 * (B.upperArm + B.forearm);
      let R = Infinity;
      for (const s of [-1, 1]) {
        const c = v3.mul(L, -s * (B.shoulderHalf - 2.5));
        const cd = v3.dot(c, dir);
        R = Math.min(R, -cd + Math.sqrt(Math.max(0, cd * cd - v3.dot(c, c) + m * m)));
      }
      const mid = v3.add(P.shoulderC, v3.mul(dir, R));
      for (const [side, s] of [['near', -1], ['far', 1]]) {
        const grip = v3.add(mid, v3.mul(L, s * 2.5));
        const arm = reach(P[`${side}Shoulder`], grip, B.upperArm, B.forearm, v3.add(v3.mul(u, -0.4), v3.add(v3.mul(L, s), v3.mul(f, -0.3))));
        Object.assign(P, { [`${side}Elbow`]: arm.mid, [`${side}Hand`]: arm.end });
        contacts.push({ name: `${side} hand on the handle`, at: arm.end, target: grip });
      }
      held.push({ id: 'cable-column-v1', hand: mid, center: mid, axis: L, reach: 0, pulley, handle: 'both' });
    } else if (column === 'bar') {
      const mid = v3.mul(v3.add(P.nearHand, P.farHand), 0.5);
      held.push({ id: 'cable-column-v1', hand: mid, center: mid, axis: v3.unit(v3.sub(P.farHand, P.nearHand)), reach: 0, pulley, handle: 'bar', half: dist3(P.nearHand, P.farHand) / 2 + 6 });
    } else held.push({ id: 'cable-column-v1', hand: P.nearHand, center: P.nearHand, axis: arms.near, reach: 0, pulley, handle: 'single' });
  } else if (eq.includes('barbell-v1')) {
    const mid = v3.mul(v3.add(P.nearHand, P.farHand), 0.5);
    held.push({ id: 'barbell-v1', hand: mid, center: mid, axis: v3.unit(v3.sub(P.farHand, P.nearHand)) });
  } else if (eq.includes('dumbbell-goblet-v1')) {
    // One dumbbell hanging upright from both hands at arm's length, the hands together
    // over the top plate (#324). The arms are solved to it; their joints are not used.
    const mid = v3.add(P.shoulderC, [0, -FRONT.hang, 7]);
    for (const [side, s] of [['near', -1], ['far', 1]]) {
      const grip = v3.add(mid, [s * 3.5, 0, 0]);
      const arm = reach(P[`${side}Shoulder`], grip, B.upperArm, B.forearm, [s, 0, 0.4]);
      Object.assign(P, { [`${side}Elbow`]: arm.mid, [`${side}Hand`]: arm.end });
      contacts.push({ name: `${side} hand on the dumbbell`, at: arm.end, target: grip });
    }
    held.push({ id: 'dumbbell-goblet-v1', hand: mid, center: v3.add(mid, [0, -10, 3]), axis: [0, 1, 0] });
  } else if (eq.includes('dumbbell-pair-v1')) {
    for (const side of ['near', 'far']) held.push({ id: 'dumbbell-pair-v1', hand: P[`${side}Hand`], center: P[`${side}Hand`], axis: arms[side] });
  } else if (eq.includes('cable-side-v1')) {
    held.push({ id: 'cable-side-v1', hand: P.nearHand, center: P.nearHand, axis: arms.near, reach: 0 });
  } else if (eq.includes('cable-side-low-v1')) {
    held.push({ id: 'cable-side-low-v1', hand: P.nearHand, center: P.nearHand, axis: arms.near, reach: 0 });
  } else if (CROSSOVER_IDS.some((e) => eq.includes(e))) {
    const id = CROSSOVER_IDS.find((e) => eq.includes(e));
    for (const side of ['near', 'far']) held.push({ id, hand: P[`${side}Hand`], center: P[`${side}Hand`], axis: arms[side], side });
  } else if (eq.includes('cable-face-v1')) {
    for (const side of ['near', 'far']) held.push({ id: 'cable-face-v1', hand: P[`${side}Hand`], center: P[`${side}Hand`], axis: arms[side], side });
  } else if (['band-floor-v1', 'band-behind-v1', 'band-hands-v1'].some((e) => eq.includes(e))) {
    const id = ['band-floor-v1', 'band-behind-v1', 'band-hands-v1'].find((e) => eq.includes(e));
    for (const side of ['near', 'far']) held.push({ id, hand: P[`${side}Hand`], center: P[`${side}Hand`], axis: arms[side], side });
  } else if (eq.includes('pec-deck-v1') || eq.includes('pec-deck-reverse-v1')) {
    // The handles swing about upright axles above each shoulder; the hands hold them.
    const id = eq.includes('pec-deck-v1') ? 'pec-deck-v1' : 'pec-deck-reverse-v1';
    const firstJ = { ...RIGS3D['standing-front-v1'].defaults, ...((guide.poses && guide.poses[0] && guide.poses[0].joints) || {}) };
    const P0 = {};
    frontPose(firstJ, ['dumbbell-pair-v1'], P0, [], [], { ...guide, equipment: ['dumbbell-pair-v1'] });
    for (const side of ['near', 'far']) {
      const sh = P[`${side}Shoulder`];
      const hand = P[`${side}Hand`];
      const axle = [sh[0], hand[1], sh[2] - 2];
      held.push({ id, hand, center: hand, axis: arms[side], side, axle });
      // The lever turns about an upright axle, so the handle keeps the height and the
      // reach from the axle it had in the first pose.
      const h0 = P0[`${side}Hand`];
      const s0 = P0[`${side}Shoulder`];
      contacts.push({ name: `${side} handle on the lever's path`, at: [Math.hypot(hand[0] - sh[0], hand[2] - sh[2]), hand[1], 0], target: [Math.hypot(h0[0] - s0[0], h0[2] - s0[2]), h0[1], 0] });
    }
  } else if (single) {
    held.push({ id: 'dumbbell-v1', hand: P.nearHand, center: P.nearHand, axis: arms.near });
  }
}
/**
 * The front rig's body frame (#327): L across toward the far side, u up the spine, f
 * forward. The spine twists about the vertical first (positive turns the chest toward the
 * far side), then leans forward by torso, then bends sideways (positive toward the far side).
 */
function frontFrame(torso, bend, twist) {
  let L = [1, 0, 0];
  let u = [0, 1, 0];
  let f = [0, 0, 1];
  if (twist) { L = turnAbout(L, u, twist); f = turnAbout(f, u, twist); }
  u = turnAbout(u, L, torso);
  f = turnAbout(f, L, torso);
  if (bend) { u = turnAbout(u, f, -bend); L = turnAbout(L, f, -bend); }
  return { L, u, f };
}
// Side steps (#327): how high a stepping foot lifts at the middle of its step.
const STEP_LIFT = 7;
/** Lift a foot that changes place between two poses, so it steps instead of sliding. */
function stepLift(rig, a, b, t, out) {
  for (const [k, lift] of rig.steps || []) {
    const x = a[k] ?? rig.defaults[k];
    const y = b[k] ?? rig.defaults[k];
    if (Math.abs(x - y) > 1e-9) out[lift] = STEP_LIFT * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
  }
  return out;
}
// The seated hip machine (#327): hips on the seat, thighs rising a little toward the
// knees, the lower legs angled forward to the pegs, and the handles beside the seat.
const HIP_MACHINE = { hip: [0, 52, -4], rise: -6, shin: 12, handle: [24, 52, -2], back: { lean: -10, from: 8, to: 60 }, pad: 6 };
// The cable column (#327): beside the far or near side, behind, or (low only) in front.
const COLUMN = { side: 64, behind: -58, front: 72, top: 196, frontTop: 16 };
function columnPulley(guide) {
  const c = guide.pulley || {};
  const y = c.height ?? 110;
  if (c.side === 'near') return [-COLUMN.side, y, 0];
  if (c.side === 'behind') return [c.across ?? 0, y, COLUMN.behind];
  if (c.side === 'front') return [0, y, COLUMN.front];
  return [COLUMN.side, y, 0];
}
/** Where the cable column stands (#327): a full-height upright, or a low floor unit in front. */
function columnBox(guide) {
  const [px, py, pz] = columnPulley(guide);
  if (pz > 1) return { at: [px - 9, 0, pz - 6], size: [18, Math.max(COLUMN.frontTop, py - 4), 14] };
  if (pz < -1) return { at: [px - 6, 0, pz - 10], size: [12, COLUMN.top, 12] };
  const x = px > 0 ? px + 4 : px - 14;
  return { at: [x, 0, -8], size: [10, COLUMN.top, 16] };
}
const FRONT = { foot: 9, hang: 60 };
// The side cable (#323): a column off the figure's far side, its pulley above the shoulders.
const CABLE_SIDE = { x: 66, pulley: [60, 176, 0], top: 186 };
// The cable crossover (#322): a column each side at ±x, pulleys at shoulder height and just above.
// The low version (#317) has them near the floor. In a split stance the columns are behind.
const CROSSOVER = { x: 96, pulley: 156, low: 18, high: 186, top: 196, behind: -26 };
// cable-crossover-high-v1 (#321): the pulleys at the top of the columns.
const CROSSOVER_IDS = ['cable-crossover-v1', 'cable-crossover-low-v1', 'cable-crossover-high-v1'];
// A low side pulley (#317) on the far side, for one-arm lateral raises.
const CABLE_SIDE_LOW = { x: 60, pulley: [54, 16, 0], top: 70 };
// Seated on the front rig (#317): the seat, and feet toward the camera.
const FRONT_SEAT = { hip: [0, 52, 0], top: 44, footX: 22, footZ: 34, seat: { x: [-18, 18], z: [-16, 16] } };
// The pec deck (#317): handles at chest height (handY below the shoulders); the back pad
// or, for the reverse version, the chest pad.
const PEC_DECK = { pad: { x: [-12, 12], y: [52, 132] }, top: 186 };
// The band behind the chest (#317), and the loads the front rig can hold.
const BAND_BEHIND = [0, 118, -60];
// The face-pull pulley (#317): straight ahead at eye level, on a slim upright.
const CABLE_FACE = [0, 160, 96];
const PEC_SWING = -1;
const FRONT_LOADS = ['cable-column-v1', 'band-loop-v1', 'hip-machine-v1', 'cable-face-v1', 'dumbbell-v1', 'dumbbell-pair-v1', 'barbell-v1', 'dumbbell-goblet-v1', 'cable-side-v1', 'cable-crossover-v1', 'cable-crossover-low-v1', 'cable-crossover-high-v1', 'cable-side-low-v1', 'band-floor-v1', 'band-behind-v1', 'band-hands-v1', 'pec-deck-v1', 'pec-deck-reverse-v1'];

// Hip thrust and glute bridge supports (#326).
const THRUST = {
  bench: { shoulder: [-30, 46, 0], feet: 60, box: { x: [-110, -26], z: [-14, 14], top: 40, pad: 7 } },
  floor: { shoulder: [-30, 10, 0], feet: 54 },
};
function thrustPose(j, eq, P, contacts, held) {
  const B = BODY;
  const T = eq.includes('floor-v1') ? THRUST.floor : THRUST.bench;
  const on = eq.includes('floor-v1') ? 'floor' : 'bench';
  const a = rad(j.hips);
  const d = [Math.cos(a), Math.sin(a), 0];
  const nrm = [-Math.sin(a), Math.cos(a), 0]; // up out of the hips
  P.shoulderC = T.shoulder;
  P.hip = v3.add(T.shoulder, v3.mul(d, B.torso));
  contacts.push({ name: `upper back on the ${on}`, at: v3.sub(P.shoulderC, [0, 10, 0]), target: v3.sub(T.shoulder, [0, 10, 0]) });
  for (const [side, s] of [['near', 1], ['far', -1]]) {
    const hip = v3.add(P.hip, [0, 0, s * B.hipHalf]);
    const foot = [T.feet, 4, s * 9];
    const leg = reach(hip, foot, B.thigh, B.shin, [1, 1, 0]);
    Object.assign(P, { [`${side}Hip`]: hip, [`${side}Knee`]: leg.mid, [`${side}Ankle`]: leg.end });
    contacts.push({ name: `${side} foot on the floor`, at: leg.end, target: foot });
  }
  const barbell = eq.includes('barbell-v1');
  const center = v3.add(P.hip, v3.mul(nrm, barbell ? 12 : 10));
  const half = barbell ? BAR.wideGrip : 9;
  for (const [side, s] of [['near', 1], ['far', -1]]) {
    const sh = v3.add(P.shoulderC, [0, 0, s * B.shoulderHalf]);
    const target = [center[0], center[1], s * half];
    const arm = reach(sh, target, B.upperArm, B.forearm, [0, 1, s]);
    Object.assign(P, { [`${side}Shoulder`]: sh, [`${side}Elbow`]: arm.mid, [`${side}Hand`]: arm.end });
    contacts.push({ name: `${side} hand on the ${barbell ? 'bar' : 'dumbbell'}`, at: arm.end, target });
  }
  if (barbell) held.push({ id: 'barbell-v1', hand: center, center, axis: [0, 0, 1] });
  else if (eq.includes('dumbbell-v1')) held.push({ id: 'dumbbell-v1', hand: center, center, axis: [0, 0, 1], loose: true, reach: 0 });
}

/** Split stance (#324): standing hip height, and the foot length to the ball of the foot. */
// Tall kneeling (#321): knee and ankle heights off the floor, and the feet laid top down.
const KNEEL = { knee: 5, ankle: 4, tilt: -20 };
const SPLIT = { stand: BODY.thigh + BODY.shin + 4, ball: 16, box: { back: 14, front: 26, half: 22 }, bench: { back: 44, front: 6, half: 14 } };
/**
 * Where each foot's ankle goes in a split stance, and how the foot is drawn: `dir` 1 for
 * toes forward, -1 for toes back; `tilt` turns it toes-down, in degrees.
 */
function splitFeet(j) {
  const near = { ankle: [j.front, 4 + j.lift, BODY.hipHalf], dir: 1, tilt: 0 };
  let far;
  if (j.laces) {
    // The rear foot laid on a bench, top of the foot down and toes pointing back.
    far = { ankle: [j.back, j.rearLift + 5, -BODY.hipHalf], dir: -1, tilt: -20 * j.laces };
  } else {
    // Heel up: the ball of the foot stays where it was and the ankle rises over it.
    const a = rad(j.toes);
    far = { ankle: [j.back + SPLIT.ball * (1 - Math.cos(a)), j.rearLift + 4 + SPLIT.ball * Math.sin(a), -BODY.hipHalf], dir: 1, tilt: j.toes };
  }
  return { near, far };
}

/** The chest pad of a chest-supported row (#319): along the first pose's torso, in front of it. */
function chestPad(P0, first) {
  const along = up3(first.torso, 1);
  const front = [along[1], -along[0], 0];
  return { along, front, origin: v3.add(P0.hip, v3.mul(front, 10)) };
}

/**
 * A rounded spine (#327): the lower half turned crunch/4 past the hips' lean and the upper
 * half 3/4 of it, so the chest ends up crunch degrees past the pelvis. Records the middle
 * of the spine as P.waistTop for the drawing and returns the shoulders' centre.
 */
function spine(P, torso, crunch) {
  P.waistTop = v3.add(P.hip, up3(torso + crunch * 0.25, BODY.torso / 2));
  return v3.add(P.waistTop, up3(torso + crunch * 0.75, BODY.torso / 2));
}

// ---------------------------------------------------------------- the whole body from the side (#346)
//
// body-side-v1 poses every joint, in the side view's plane:
//   trunk     the line from the hips to the shoulders, from straight up; positive leans
//             forward (90 lies face down, head to the right; -90 lies face up, head left)
//   crunch    rounds (positive) or arches (negative) the spine, as on grounded-side-v1
//   head      the head turned from the line of the chest; positive tucks the chin
//   *_hip     the thigh from the line of the trunk (0 standing tall), positive forward
//   *_knee    bend; the shin folds back from the thigh
//   *_ankle   the foot from square to the shin; positive points the toes
//   *_shoulder the upper arm from the line of the trunk (0 along it toward the hips), positive
//             forward: 90 straight out in front of the chest, 180 past the head
//   *_elbow   bend; the forearm folds forward
// The body is built from the hips, then moved as a whole so the guide's `anchor` sits at
// (x, y). Each hand or foot named in `pins` is then solved to its target (*_hand_x/_y,
// *_foot_x/_y), so it stays put whatever the rest does; moving a target between poses
// lifts it on the way (a step).
//
// Points on the body's surface, so y 0 is the floor: heel, ball and toe sit on the sole;
// a knee or hand is its joint's centre (on the floor at about y 5 and 4).
const BODY_SOLE = 4; // the sole is this far from the ankle
export const BODY_ANCHORS = ['hip', 'seat', 'shoulders', 'hands', 'near_hand', 'far_hand', 'elbows', 'knees', 'near_knee', 'far_knee', 'ankles', 'near_ankle', 'far_ankle', 'near_heel', 'far_heel', 'near_ball', 'far_ball', 'near_toe', 'far_toe'];
// What a pinned foot holds: `flat` keeps the foot level (toes forward) with the ankle at the
// target; the others pin that point of the sole and let the ankle joint set the foot.
// A hand pinned as `hand` keeps its shoulder's depth; as `grip` (#305) it also holds a depth,
// *_hand_z, so it stays on a wide bar or a ball while the body moves across.
export const BODY_PINS = { near_hand: ['hand', 'grip'], far_hand: ['hand', 'grip'], near_foot: ['flat', 'ankle', 'heel', 'ball', 'toe'], far_foot: ['flat', 'ankle', 'heel', 'ball', 'toe'] };
// Props, placed along x by the guide's "place" (default 0).
export const BODY_PROPS = {
  // A plyo box or step: x from its back edge (place) 40 forward, 24 high.
  'step-box-v1': { box: { x: [0, 40], y: [0, 24], z: [-24, 24] } },
  // A flat bench: 120 long centred on place, pad top 44.
  'flat-bench-v1': { bench: { x: [-60, 60], z: [-13, 13], top: 44, pad: 7 } },
  // A 45-degree back extension: ankles under the roller at (place, 30), legs up and forward
  // at 45 degrees, the pad in front of the upper thighs.
  'hyperextension-v1': { ankle: [0, 30], angle: 45, pad: [56, 82], roller: 9 },
  // The decline bench of supine-barbell-v1 (#347): hips at (0, 66), the back pad running down
  // to the left at 18 degrees, ankles under the rollers at (40, 50).
  'decline-bench-v1': {},
  // A stability ball of radius 30 on the floor (#347). "ball": "feet" rolls it with the near
  // foot's target (centre at near_foot_x); otherwise it sits at x = place.
  'stability-ball-v1': { radius: 30 },
  // Parallel dip bars (#345): two bars 60 long centred on place, 104 high, either side of the
  // body; a hand on a bar is at y 108.
  'dip-bars-v1': { x: [-30, 30], top: 104, z: 14, bar: 4 },
  // A pull-up bar across the body at x = place (#344), its top 226 high; a hand on it is at
  // y 228 (the bar's centre). Hung from a beam above.
  'pullup-bar-v1': { top: 226, z: 34, bar: 4 },
  // A bar set low in a rack for inverted rows (#344): top 88 at x = place, between two
  // uprights; a hand on it is at y 90.
  'rack-bar-v1': { top: 88, z: 34, bar: 4, upright: 120 },
  // A captain's chair (#344): forearm pads 138 high from x = place - 6 forward 40, either side
  // of the body, and a back pad from y 96 to 196 behind them (x = place - 22). Elbows rest at
  // (place, 142).
  'captains-chair-v1': { pad: { x: [-6, 34], top: 138, z: 18 }, back: { x: -22, y: [96, 196] } },
  // A wall (#348) whose face is at x = place, 200 high, behind the body in depth: with place
  // ahead of the hips (>= 0) it stands in front of the figure, otherwise behind it. A hand
  // pressed flat on it is at x = place. "wall": "door" draws the far side of a door frame
  // instead: a jamb 8 wide centred on place, out at the far hand's reach (z -73 to -81), and
  // the header above, for a far arm braced on the frame (the near jamb would hide the body).
  'wall-v1': { height: 200, depth: 8, z: 40, jamb: 8, header: 206, doorZ: 73, side: 72 },
  // Cardio machines (#350), all from x = place, facing right. Their cranks, pedals and handle
  // are drawn to the pinned hand and foot targets, so they move with the body.
  // stationary-bike-v1: saddle top at (place, 98), crank hub at (place + 20, 30) with
  // 17-long cranks (pin the balls of the feet on the pedals), bars at (place + 52, 112).
  'stationary-bike-v1': { saddle: [0, 98], hub: [20, 30], crank: 17, bars: [52, 112], wheel: [66, 34, 19] },
  // elliptical-v1: two foot pedals on rails about 22 high (pin each foot flat) and two
  // handles on levers pivoting at (place + 46, 150); the hands hold them.
  'elliptical-v1': { rail: [-40, 50], pedal: 22, pivot: [46, 150], base: [-60, 70] },
  // treadmill-v1: a deck from place - 70 to place + 60 with the belt's top at y 12; the
  // console stands at the front with rails at y 100.
  'treadmill-v1': { deck: [-70, 60], belt: 12, rails: 100, console: 132 },
  // stair-climber-v1: steps 20 high and 26 deep going up toward the console in front: the
  // tread under a foot standing at x = place is at y 20; the next one up at x = place + 26,
  // y 40. Rails at y 112.
  'stair-climber-v1': { rise: 20, run: 26, steps: 4, rails: 112 },
  // rower-v1: a rail at y 22 from place - 40 to place + 112, the seat (top y 34) sliding on
  // it under the seat anchor, the foot stretcher at place + 92 tilted back 45 degrees and the
  // flywheel housing in front; the chain runs to the handle between the hands.
  'rower-v1': { rail: [-40, 112], railY: 22, seatTop: 34, feet: [92, 26], fan: [130, 42, 20] },
  // A medicine ball (#305) of radius 11 on the floor, its centre at (ball_x, 11, ball_z) so it
  // can roll from one hand to the other; a hand on top of it is at y 26.
  'medicine-ball-v1': { radius: 11 },
};
// Held loads on body-side-v1 (#305): dumbbell-v1 is one dumbbell in the near hand, its
// handle along the trunk (a neutral grip, as in a row); kettlebell-v1 hangs from a hand
// along the arm, in the near hand at "bell" 0 and the far hand at 1, so it changes hands.
/** A bar held wide (#305): it reaches 12 past the hands that grip it at a depth. */
function barSpan(guide, d, j) {
  const pins = (guide && guide.pins) || {};
  const zs = ['near', 'far'].filter((sd) => pins[`${sd}_hand`] === 'grip' && j).map((sd) => Math.abs(j[`${sd}_hand_z`] || 0) + 12);
  return zs.length ? { ...d, z: Math.max(d.z, ...zs) } : d;
}
/** The medicine ball's centre for a pose (#305). */
const medBallAt = (j) => [j.ball_x, BODY_PROPS['medicine-ball-v1'].radius, j.ball_z];
/** The ball's centre for a pose. */
function ballAt(guide, j) {
  const R = BODY_PROPS['stability-ball-v1'].radius;
  return [guide && guide.ball === 'feet' ? j.near_foot_x : placeOf(guide, 'stability-ball-v1'), R, 0];
}
const BODY_PROP_IDS = Object.keys(BODY_PROPS);
const placeOf = (guide, id) => ((guide && guide.place && typeof guide.place[id] === 'number') ? guide.place[id] : 0);

/** The 45-degree back extension's frame: along the legs, out of their front, and the ankle. */
function hyperGeometry(guide) {
  const H = BODY_PROPS['hyperextension-v1'];
  const u = [Math.sin(rad(H.angle)), Math.cos(rad(H.angle)), 0];
  const n = [u[1], -u[0], 0]; // the front of the legs, down and forward
  const A = [H.ankle[0] + placeOf(guide, 'hyperextension-v1'), H.ankle[1], 0];
  return { u, n, A, H };
}

function bodyPose(j, guide) {
  const B = BODY;
  const P = { hip: [0, 0, 0] };
  const contacts = [];
  const rests = [];
  const g = guide || {};
  const pins = g.pins || {};
  P.shoulderC = j.crunch ? spine(P, j.trunk, j.crunch) : up3(j.trunk, B.torso);
  const chest = j.trunk + (j.crunch || 0);
  const lower = P.waistTop || P.hip;
  P.neck = v3.add(P.shoulderC, v3.mul(v3.unit(v3.sub(P.shoulderC, lower)), B.neck));
  P.head = v3.add(P.neck, up3(chest + j.head, 12));
  const foot = {};
  // Out to the side (#347): a free leg or arm turned away from the midline about the front of
  // the pelvis or chest; twist turns the shoulders and arms about the spine, positive bringing
  // the far shoulder forward.
  const sideOf = (side) => (side === 'near' ? 1 : -1);
  const legTurn = (side) => (v) => (j[`${side}_leg_out`] ? turnAbout(v, up3(j.trunk + 90, 1), -sideOf(side) * j[`${side}_leg_out`]) : v);
  const spineAxis = v3.unit(v3.sub(P.shoulderC, P.waistTop || P.hip));
  const twist = (v) => (j.twist ? turnAbout(v, spineAxis, -j.twist) : v);
  // Roll turns the pelvis and both legs about the spine: lying down, the bent knees drop to
  // one side (positive toward the near side).
  const roll = (v) => (j.roll ? turnAbout(v, spineAxis, -j.roll) : v);
  // Lie (#305) turns the whole body about the line of the trunk through the hips: 90 rolls a
  // body lying face down onto its far side, chest to the camera, as in a side plank (standing,
  // it turns the body to face the camera).
  const lieAxis = up3(j.trunk, 1);
  const lie = (v) => (j.lie ? turnAbout(v, lieAxis, -j.lie) : v);
  const legOf = (side, z) => {
    const hip = roll([0, 0, z]);
    const turn0 = legTurn(side);
    // A leg opened (#305) turns about the line of the spine through its hip, so a bent knee
    // falls out to the side, as lying on the back with the soles together or a leg crossed.
    const open = (v) => (j[`${side}_leg_open`] ? turnAbout(v, spineAxis, -sideOf(side) * j[`${side}_leg_open`]) : v);
    const turn = (v) => roll(open(turn0(v)));
    const thigh = j[`${side}_hip`] - j.trunk;
    const knee = v3.add(hip, turn(dn3(thigh, B.thigh)));
    const shin = thigh - j[`${side}_knee`];
    // A thigh turned about its own line (#305): positive turns the knee out and the shin and
    // foot in across the body, as when one ankle crosses the other knee.
    const tAxis = v3.unit(v3.sub(knee, hip));
    const spin = (v) => (j[`${side}_leg_turn`] ? turnAbout(v, tAxis, sideOf(side) * j[`${side}_leg_turn`]) : v);
    const ankle = v3.add(knee, spin(turn(dn3(shin, B.shin))));
    return { hip, knee, ankle, shin, turn: (v) => spin(turn(v)) };
  };
  const armOf = (side, z) => {
    const out = (v) => (j[`${side}_arm_out`] ? turnAbout(v, up3(chest + 90, 1), -sideOf(side) * j[`${side}_arm_out`]) : v);
    const sh = v3.add(P.shoulderC, twist([0, 0, z]));
    // Turned with the chest: shoulder 0 lies along the trunk toward the hips.
    const a = j[`${side}_shoulder`] - chest;
    const el = v3.add(sh, twist(out(dn3(a, B.upperArm))));
    // An arm turned about its own line (#305) carries the bent forearm round it: lying face
    // down, it lifts the forearms off the floor to point ahead (a W).
    const uAxis = v3.unit(v3.sub(el, sh));
    const spin = (v) => (j[`${side}_arm_turn`] ? turnAbout(v, uAxis, sideOf(side) * j[`${side}_arm_turn`]) : v);
    const hand = v3.add(el, spin(twist(out(dn3(a + j[`${side}_elbow`], B.forearm)))));
    return { sh, el, hand, a };
  };
  // The foot's direction (toes) and the sole's side, from the shin's angle.
  const footDirs = (side, shin) => {
    const flat = pins[`${side}_foot`] === 'flat';
    const fd = flat ? [1, 0, 0] : dn3(shin + 90 - j[`${side}_ankle`], 1);
    const turn = pins[`${side}_foot`] ? (v) => v : (v) => lie(legs[side].turn(v));
    return { fd: turn(fd), sn: turn([fd[1], -fd[0], 0]) };
  };
  const solePoint = (ankle, d, which) => {
    const at = { ankle: [0, 0], flat: [0, BODY_SOLE], heel: [-4, BODY_SOLE], ball: [16, BODY_SOLE], toe: [19, BODY_SOLE - 1] }[which];
    return v3.add(ankle, v3.add(v3.mul(d.fd, at[0]), v3.mul(d.sn, at[1])));
  };
  const legs = {};
  const arms = {};
  for (const [side, s] of [['near', 1], ['far', -1]]) {
    legs[side] = legOf(side, s * B.hipHalf);
    arms[side] = armOf(side, s * B.shoulderHalf);
  }
  if (j.lie) {
    for (const k of ['shoulderC', 'neck', 'head', 'waistTop']) if (P[k]) P[k] = lie(P[k]);
    for (const side of ['near', 'far']) {
      for (const k of ['hip', 'knee', 'ankle']) legs[side][k] = lie(legs[side][k]);
      for (const k of ['sh', 'el', 'hand']) arms[side][k] = lie(arms[side][k]);
    }
  }
  const shinOf = (knee, ankle) => (Math.atan2(ankle[0] - knee[0], -(ankle[1] - knee[1])) * 180) / Math.PI;
  const pointOf = (name) => {
    const mid = (a, b) => v3.mul(v3.add(a, b), 0.5);
    const [side, part] = name.includes('_') ? name.split('_') : [null, name];
    if (side) {
      if (part === 'hand') return arms[side].hand;
      if (part === 'knee') return legs[side].knee;
      const L = legs[side];
      return solePoint(L.ankle, footDirs(side, L.shin), part);
    }
    if (part === 'hip') return P.hip;
    // The sit bones: below the hip joints along the trunk and toward the back.
    if (part === 'seat') return v3.add(P.hip, lie(v3.add(up3(j.trunk, -6), up3(j.trunk + 90, -8))));
    if (part === 'shoulders') return P.shoulderC;
    if (part === 'hands') return mid(arms.near.hand, arms.far.hand);
    if (part === 'elbows') return mid(arms.near.el, arms.far.el);
    if (part === 'knees') return mid(legs.near.knee, legs.far.knee);
    return mid(legs.near.ankle, legs.far.ankle);
  };
  // Move the whole body so the anchor sits at (x, y).
  const anchor = BODY_ANCHORS.includes(g.anchor) ? g.anchor : 'hip';
  const a0 = pointOf(anchor);
  const shift = [j.x - a0[0], j.y - a0[1], j.z || 0];
  const mv = (p) => v3.add(p, shift);
  for (const k of ['hip', 'shoulderC', 'neck', 'head', 'waistTop']) if (P[k]) P[k] = mv(P[k]);
  for (const side of ['near', 'far']) {
    const L = legs[side];
    const A = arms[side];
    for (const k of ['hip', 'knee', 'ankle']) L[k] = mv(L[k]);
    for (const k of ['sh', 'el', 'hand']) A[k] = mv(A[k]);
  }
  const anchorAt = pointOf(anchor);
  contacts.push({ name: `${anchor.replace('_', ' ')} in place`, at: anchorAt, target: [j.x, j.y, anchorAt[2]] });
  if (j.y < 0.5 && anchor !== 'hip') rests.push({ name: anchor.replace('_', ' '), at: [anchorAt[0], FLOOR.rest + anchorAt[1], 0] });
  // Pinned hands and feet reach for their targets.
  for (const side of ['near', 'far']) {
    const A = arms[side];
    if (pins[`${side}_hand`]) {
      const pinned = [j[`${side}_hand_x`], j[`${side}_hand_y`] + (j[`${side}_hand_lift`] || 0), pins[`${side}_hand`] === 'grip' ? j[`${side}_hand_z`] : A.sh[2]];
      // *_hand_pin (#305) below 1 lets the hand go from its target toward where the posed arm
      // puts it, so a hand can leave the floor and reach up, then come back to the same spot.
      const w = j[`${side}_hand_pin`] ?? 1;
      const free = v3.add(A.hand, v3.mul(v3.sub(pinned, A.hand), Math.max(0, w)));
      // A hand leaving its spot rises from it: it never dips below where it was held.
      const target = w >= 1 ? pinned : [free[0], Math.max(free[1], pinned[1]), free[2]];
      let pole = v3.sub(A.el, v3.mul(v3.add(A.sh, A.hand), 0.5));
      if (v3.len(pole) < 1e-3) pole = dn3(A.a - 90, 1);
      // A hand lifting off (#305) can point the pole straight along the arm, which leaves
      // reach() no side to bend to: give it one square to the arm.
      if (w < 1) {
        const dir = v3.unit(v3.sub(target, A.sh));
        if (v3.len(v3.cross(dir, v3.unit(pole))) < 1e-6) pole = v3.cross(dir, Math.abs(dir[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]);
      }
      const r = reach(A.sh, target, B.upperArm, B.forearm, pole);
      A.el = r.mid;
      A.hand = r.end;
      if (w >= 0.999) contacts.push({ name: `${side} hand in place`, at: r.end, target });
    }
    const L = legs[side];
    const pin = pins[`${side}_foot`];
    if (pin) {
      // A foot riding a rolling ball moves with it instead of stepping.
      // With "feet_depth" (#305) a pinned foot also holds its depth, *_foot_z, while the body
      // turns over it (lie).
      const target = [j[`${side}_foot_x`], j[`${side}_foot_y`] + (g.ball === 'feet' ? 0 : (j[`${side}_foot_lift`] || 0)), g.feet_depth ? j[`${side}_foot_z`] : L.hip[2]];
      let pole = v3.sub(L.knee, v3.mul(v3.add(L.hip, L.ankle), 0.5));
      if (v3.len(pole) < 1e-3) pole = dn3(j[`${side}_hip`] - j.trunk + 90, 1);
      let aim = target;
      let r;
      for (let k = 0; k < 6; k++) {
        r = reach(L.hip, aim, B.thigh, B.shin, pole);
        const d = footDirs(side, shinOf(r.mid, r.end));
        const off = v3.sub(solePoint(r.end, d, pin), r.end);
        aim = v3.sub(target, off);
      }
      L.knee = r.mid;
      L.ankle = r.end;
      L.shin = shinOf(r.mid, r.end);
      contacts.push({ name: `${side} foot in place`, at: solePoint(L.ankle, footDirs(side, L.shin), pin), target });
    }
  }
  const feet = {};
  for (const side of ['near', 'far']) {
    const L = legs[side];
    const A = arms[side];
    const d = footDirs(side, L.shin);
    Object.assign(P, { [`${side}Hip`]: L.hip, [`${side}Knee`]: L.knee, [`${side}Ankle`]: L.ankle, [`${side}Toe`]: solePoint(L.ankle, d, 'toe'), [`${side}Shoulder`]: A.sh, [`${side}Elbow`]: A.el, [`${side}Hand`]: A.hand });
    feet[side] = { fd: d.fd, sn: d.sn };
    // Nothing goes through the floor.
    for (const [name, p, r] of [[`${side} heel`, solePoint(L.ankle, d, 'heel'), 0], [`${side} toes`, P[`${side}Toe`], 0], [`${side} knee`, L.knee, 5], [`${side} hand`, A.hand, 4], [`${side} elbow`, A.el, 4]]) {
      rests.push({ name, at: [p[0], FLOOR.rest + p[1] - r, 0] });
    }
  }
  rests.push({ name: 'head', at: [0, FLOOR.rest + v3.add(P.neck, up3(chest + j.head, 11))[1] - 10, 0] });
  rests.push({ name: 'hips', at: [0, FLOOR.rest + P.hip[1] - 11, 0] });
  rests.push({ name: 'shoulders', at: [0, FLOOR.rest + P.shoulderC[1] - 10, 0] });
  const eq = g.equipment || [];
  if (eq.includes('hyperextension-v1')) {
    // The front of the thighs stays on the pad.
    const { u, n, A, H } = hyperGeometry(g);
    const along = (H.pad[0] + H.pad[1]) / 2;
    const L = legs.near;
    const t = (along - B.shin) / B.thigh; // part way up the thigh from the knee
    const onThigh = v3.add(v3.add(L.knee, v3.mul(v3.sub(L.hip, L.knee), t)), v3.mul(n, 7));
    contacts.push({ name: 'thighs on the pad', at: [onThigh[0], onThigh[1], 0], target: v3.add(A, v3.add(v3.mul(u, along), v3.mul(n, 7))) });
  }
  // Held loads (#305).
  const held = [];
  if (eq.includes('dumbbell-v1')) {
    held.push({ id: 'dumbbell-v1', hand: P.nearHand, center: P.nearHand, axis: v3.unit(v3.sub(P.shoulderC, P.hip)), owner: 'near' });
    rests.push({ name: 'dumbbell', at: [0, FLOOR.rest + P.nearHand[1] - 8.5, 0] });
  }
  if (eq.includes('kettlebell-v1')) {
    // The handle passes from the near hand to the far one as "bell" goes from 0 to 1; the
    // bell hangs on along the line of the arms that hold it.
    const k = Math.min(1, Math.max(0, j.bell || 0));
    const hand = v3.add(v3.mul(P.nearHand, 1 - k), v3.mul(P.farHand, k));
    const elbow = v3.add(v3.mul(P.nearElbow, 1 - k), v3.mul(P.farElbow, k));
    const f = v3.unit(v3.sub(hand, elbow));
    held.push({ id: 'kettlebell-v1', hand, center: v3.add(hand, v3.mul(f, KETTLEBELL.hang)), axis: v3.mul(f, -1), reach: KETTLEBELL.hang, owner: k < 0.5 ? 'near' : 'far' });
    // The hands share the handle only while it changes hands.
    if (k > 0.02 && k < 0.98) contacts.push({ name: 'both hands on the handle', at: P.nearHand, target: v3.add(P.nearHand, v3.mul(v3.sub(P.farHand, P.nearHand), Math.max(0, 1 - 12 / Math.max(12, dist3(P.nearHand, P.farHand))))) });
  }
  if (eq.includes('medicine-ball-v1')) {
    const c = medBallAt(j);
    rests.push({ name: 'medicine ball', at: [0, FLOOR.rest + c[1] - BODY_PROPS['medicine-ball-v1'].radius, 0] });
  }
  return { P, contacts, held, j, rests, feet: { ...feet, free: true } };
}

/** The props of body-side-v1, drawn behind the figure (layer 'back') or over it ('front'). */
function bodyPropParts(rig, guide, layer, j = null) {
  const eq = guide.equipment || [];
  const X = [1, 0, 0];
  const Y = [0, 1, 0];
  const Z = [0, 0, 1];
  const pad = { top: '#4a5563', front: '#363f4b', side: '#2f3742' };
  const metal = { top: '#8c96a1', front: '#6d7782', side: '#5b646e' };
  const wood = { top: '#5d6773', front: '#434c57', side: '#3a424c' };
  let out = '';
  if (layer === 'back' && eq.includes('step-box-v1')) {
    const b = BODY_PROPS['step-box-v1'].box;
    const x0 = b.x[0] + placeOf(guide, 'step-box-v1');
    out += `<g class="g-bench">${orientedBox(rig, [x0, 0, b.z[0]], [X, Y, Z], [b.x[1] - b.x[0], b.y[1], b.z[1] - b.z[0]], wood)}</g>`;
  }
  if (layer === 'back' && eq.includes('flat-bench-v1')) {
    const b = BODY_PROPS['flat-bench-v1'].bench;
    const px = placeOf(guide, 'flat-bench-v1');
    out += benchParts(rig, { ...b, x: [b.x[0] + px, b.x[1] + px] });
  }
  if (layer === 'back' && eq.includes('decline-bench-v1')) out += declineBenchParts(rig);
  if (eq.includes('dip-bars-v1')) {
    const d = BODY_PROPS['dip-bars-v1'];
    const px = placeOf(guide, 'dip-bars-v1');
    // The far bar behind the body, the near one over it; each on two posts.
    for (const z of layer === 'back' ? [-d.z] : [d.z]) {
      for (const x of [d.x[0] + 4, d.x[1] - 4]) out += `<g class="g-bench">${orientedBox(rig, [x + px - 2, 0, z - 2], [X, Y, Z], [4, d.top - d.bar, 4], metal)}</g>`;
      out += `<g class="g-bench">${orientedBox(rig, [d.x[0] + px, d.top - d.bar, z - 2.5], [X, Y, Z], [d.x[1] - d.x[0], d.bar, 5], metal)}</g>`;
    }
  }
  if (eq.includes('pullup-bar-v1') || eq.includes('rack-bar-v1')) {
    const id = eq.includes('pullup-bar-v1') ? 'pullup-bar-v1' : 'rack-bar-v1';
    const d = barSpan(guide, BODY_PROPS[id], j);
    const px = placeOf(guide, id);
    // The bar runs across the body (z); its far half and supports behind, near half in front.
    const half = layer === 'back' ? [-d.z, 0] : [0, d.z];
    out += `<g class="g-bench">${orientedBox(rig, [px - d.bar / 2, d.top - d.bar, half[0]], [X, Y, Z], [d.bar, d.bar, half[1] - half[0]], metal)}</g>`;
    const zEnd = layer === 'back' ? -d.z : d.z;
    // Both rack uprights stand behind the body so they never cover it.
    if (id === 'rack-bar-v1' && layer === 'back') for (const z of [-d.z - 6, d.z]) out = `<g class="g-bench">${orientedBox(rig, [px - 3, 0, z], [X, Y, Z], [6, d.upright, 6], wood)}</g>` + out;
    else out += `<g class="g-bench">${orientedBox(rig, [px - 2, d.top, zEnd + (layer === 'back' ? -4 : 0)], [X, Y, Z], [4, 26, 4], metal)}</g>`;
  }
  if (layer === 'back' && eq.includes('wall-v1')) out += wallParts(rig, guide, wood);
  out += cardioParts(rig, guide, layer, j, { metal, pad, wood });
  if (eq.includes('captains-chair-v1')) {
    const c = BODY_PROPS['captains-chair-v1'];
    const px = placeOf(guide, 'captains-chair-v1');
    const z = layer === 'back' ? -c.pad.z : c.pad.z;
    if (layer === 'back') {
      out += `<g class="g-bench">${orientedBox(rig, [c.back.x + px - 8, c.back.y[0], -14], [X, Y, Z], [8, c.back.y[1] - c.back.y[0], 28], pad)}</g>`;
      out += `<g class="g-bench">${orientedBox(rig, [c.back.x + px - 12, 0, -3], [X, Y, Z], [4, c.back.y[1], 6], metal)}</g>`;
    }
    out += `<g class="g-bench">${orientedBox(rig, [c.pad.x[1] + px - 4, 0, z - 2], [X, Y, Z], [4, c.pad.top - 6, 4], metal)}</g>`;
    out += `<g class="g-bench">${orientedBox(rig, [c.pad.x[0] + px, c.pad.top - 6, z - 5], [X, Y, Z], [c.pad.x[1] - c.pad.x[0], 6, 10], pad)}</g>`;
  }
  if (layer === 'back' && eq.includes('medicine-ball-v1') && j && !bodySolid(guide)) out += medicineBall(rig, medBallAt({ ball_x: 0, ball_z: 0, ...j }));
  if (layer === 'back' && eq.includes('stability-ball-v1') && j) {
    const S = project(rig);
    const c = ballAt(guide, j);
    const R = BODY_PROPS['stability-ball-v1'].radius;
    const p = S(c);
    out += `<g class="g-ball"><circle cx="${r1(p[0])}" cy="${r1(p[1])}" r="${R}" fill="#3d6f9e" stroke="#1d3550" stroke-width="1.3"/><path d="M${r1(p[0] - R * 0.55)} ${r1(p[1] - R * 0.35)} Q${r1(p[0] - R * 0.2)} ${r1(p[1] - R * 0.8)} ${r1(p[0] + R * 0.35)} ${r1(p[1] - R * 0.62)}" fill="none" stroke="#7fb0dc" stroke-width="2.4" stroke-linecap="round"/></g>`;
  }
  if (eq.includes('hyperextension-v1')) {
    const { u, n, A, H } = hyperGeometry(guide);
    if (layer === 'back') {
      // Base rail, the upright to the pad, the foot plate under the soles and the pad.
      const padMid = v3.add(A, v3.mul(u, (H.pad[0] + H.pad[1]) / 2));
      const padFoot = v3.add(padMid, v3.mul(n, 15));
      out += orientedBox(rig, [A[0] - 26, 0, -4], [X, Y, Z], [padFoot[0] - A[0] + 34, 5, 8], metal, '#454d56');
      out += orientedBox(rig, [padFoot[0] - 3, 0, -3], [X, Y, Z], [6, padFoot[1], 6], metal, '#454d56');
      out += orientedBox(rig, v3.add(A, v3.add(v3.mul(u, -12), v3.add(v3.mul(n, -8), [0, 0, -3]))), [u, n, Z], [6, 10, 6], metal, '#454d56');
      const plate = v3.add(A, v3.add(v3.mul(u, -BODY_SOLE - 4), v3.add(v3.mul(n, -6), [0, 0, -18])));
      out += orientedBox(rig, plate, [u, n, Z], [4, 30, 36], metal, '#454d56');
      const p0 = v3.add(A, v3.add(v3.mul(u, H.pad[0]), [0, 0, -16]));
      out += orientedBox(rig, v3.add(p0, v3.mul(n, 7)), [u, n, Z], [H.pad[1] - H.pad[0], 9, 32], pad);
    } else {
      // The roller over the back of the ankles, in front of the legs.
      const c = v3.add(A, v3.add(v3.mul(u, 8), v3.mul(n, -H.roller)));
      const S = project(rig);
      const ends = [-16, 16].map((z) => v3.add(c, [0, 0, z]));
      out += `<path d="${limbPath(S(ends[0]), S(ends[1]), 4.6, 4.6)}" fill="${pad.front}" stroke="#202730" stroke-width="1.1"/>`;
      out += `<path d="${disc3d(rig, ends[1], Z, 4.6)}" fill="${pad.side}" stroke="#202730" stroke-width="1.1"/>`;
    }
  }
  return out;
}

/** The wall or door frame's boxes (#348): [corner, size] in body coordinates. */
function wallBoxes(guide) {
  const w = BODY_PROPS['wall-v1'];
  const px = placeOf(guide, 'wall-v1');
  if (guide && guide.wall === 'door') {
    return [[[px - w.jamb / 2, 0, -w.doorZ - w.jamb], [w.jamb, w.header, w.jamb]], [[px - w.jamb / 2, w.header, -w.doorZ - w.jamb], [w.jamb, 8, w.doorZ + 12]]];
  }
  // "wall": "side" stands the wall beside the body on the far side, its face at the far
  // hand's reach (z -72), running 100 along x centred on place.
  if (guide && guide.wall === 'side') return [[[px - 50, 0, -w.side - w.depth], [100, w.height, w.depth]]];
  const x0 = px >= 0 ? px : px - w.depth;
  return [[[x0, 0, -w.z], [w.depth, w.height, w.z * 2]]];
}
function wallParts(rig, guide, colors) {
  return wallBoxes(guide).map(([c, size]) => `<g class="g-bench">${orientedBox(rig, c, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], size, colors)}</g>`).join('');
}

/** A bar from a to b, w thick, in the side view's plane at depth z. */
function bar3d(rig, a, b, w, fill, z = 0) {
  const u = v3.sub(b, a);
  const n = v3.unit([-u[1], u[0], 0]);
  const o = v3.add(a, v3.add(v3.mul(n, -w / 2), [0, 0, z - w / 2]));
  return orientedBox(rig, o, [u, n, [0, 0, 1]], [v3.len(u) || 0.01, w, w], fill);
}
/** The cardio machines (#350): frames behind the body, near-side moving parts in front. */
function cardioParts(rig, guide, layer, j, { metal, pad, wood }) {
  const eq = guide.equipment || [];
  const id = ['stationary-bike-v1', 'elliptical-v1', 'treadmill-v1', 'stair-climber-v1', 'rower-v1'].find((e) => eq.includes(e));
  if (!id) return '';
  const D = BODY_PROPS[id];
  const px = placeOf(guide, id);
  const P = (x, y, z = 0) => [x + px, y, z];
  const g = (s) => `<g class="g-bench">${s}</g>`;
  const dark = { top: '#3b434d', front: '#2c333b', side: '#262c33' };
  const S = project(rig);
  const disc = (c, r, fill) => `<path d="${disc3d(rig, c, [0, 0, 1], r)}" fill="${fill}" stroke="#202730" stroke-width="1.2"/>`;
  const foot = (side) => (j && typeof j[`${side}_foot_x`] === 'number' ? [j[`${side}_foot_x`], j[`${side}_foot_y`]] : null);
  const hand = (side) => (j && typeof j[`${side}_hand_x`] === 'number' ? [j[`${side}_hand_x`], j[`${side}_hand_y`]] : null);
  let out = '';
  if (id === 'stationary-bike-v1') {
    const hub = P(...D.hub);
    if (layer === 'back') {
      out += g(orientedBox(rig, P(-26, 0, -22), [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [10, 5, 44], dark));
      out += g(orientedBox(rig, P(72, 0, -22), [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [10, 5, 44], dark));
      out += g(bar3d(rig, P(-20, 4), P(78, 4), 5, metal));
      out += g(bar3d(rig, P(-12, 4), P(-4, 76), 6, metal));
      out += g(bar3d(rig, P(-4, 76), P(D.saddle[0], D.saddle[1] - 6), 4, metal));
      out += g(bar3d(rig, P(-8, 40), hub, 6, metal));
      out += g(bar3d(rig, hub, P(D.wheel[0], D.wheel[1]), 6, metal));
      out += g(bar3d(rig, P(74, 4), P(D.bars[0] - 2, D.bars[1] - 6), 6, metal));
      out += disc(P(D.wheel[0], D.wheel[1], -6), D.wheel[2], '#4b5561');
      out += g(orientedBox(rig, P(D.saddle[0] - 12, D.saddle[1] - 6, -6), [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [24, 6, 12], pad));
      out += g(orientedBox(rig, P(D.bars[0] - 6, D.bars[1] - 6, -20), [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [8, 6, 40], metal));
      const f = foot('far');
      if (f) out += g(bar3d(rig, hub, [f[0], f[1], -8], 3.5, metal, -8));
    } else {
      const f = foot('near');
      if (f) out += g(bar3d(rig, hub, [f[0], f[1], 8], 3.5, metal, 8)) + disc(v3.add(hub, [0, 0, 9]), 4, '#8c96a1');
    }
  }
  if (id === 'elliptical-v1') {
    const piv = P(...D.pivot);
    if (layer === 'back') {
      out += g(orientedBox(rig, P(D.base[0], 0, -20), [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [D.base[1] - D.base[0], 8, 40], dark));
      out += g(bar3d(rig, P(D.base[1] - 14, 8), P(D.pivot[0] + 4, D.pivot[1] - 10), 8, metal));
      out += g(orientedBox(rig, P(D.pivot[0] - 6, D.pivot[1] - 14, -10), [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [14, 12, 20], dark));
      out += disc(P(D.base[1] - 18, 26, -4), 16, '#4b5561');
      const f = foot('far'); const h = hand('far');
      if (f) out += g(bar3d(rig, [f[0] + 8, f[1] - 4, -10], P(D.base[1] - 18, 26, -10), 4, metal, -10)) + g(orientedBox(rig, [f[0] - 14, f[1] - 4, -14], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [30, 4, 10], metal));
      if (h) out += g(bar3d(rig, [piv[0], piv[1], -14], [h[0], h[1], -14], 4, metal, -14));
    } else {
      const f = foot('near'); const h = hand('near');
      if (f) out += g(bar3d(rig, [f[0] + 8, f[1] - 4, 10], P(D.base[1] - 18, 26, 10), 4, metal, 10)) + g(orientedBox(rig, [f[0] - 14, f[1] - 4, 4], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [30, 4, 10], metal));
      if (h) out += g(bar3d(rig, [piv[0], piv[1], 14], [h[0], h[1], 14], 4, metal, 14));
    }
  }
  if (id === 'treadmill-v1' && layer === 'back') {
    out += g(orientedBox(rig, P(D.deck[0], 0, -26), [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [D.deck[1] - D.deck[0], D.belt, 52], { top: '#2a3038', front: '#3b434d', side: '#333a43' }));
    out += g(bar3d(rig, P(D.deck[1] - 4, D.belt), P(D.deck[1] + 6, D.console - 8), 6, metal, -24));
    out += g(bar3d(rig, P(D.deck[1] - 4, D.belt), P(D.deck[1] + 6, D.console - 8), 6, metal, 24));
    out += g(bar3d(rig, P(10, D.rails), P(D.deck[1] + 2, D.rails), 4, metal, -26));
    out += g(orientedBox(rig, P(D.deck[1] - 6, D.console - 10, -24), [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [16, 16, 48], dark));
  }
  if (id === 'treadmill-v1' && layer !== 'back') out += g(bar3d(rig, P(24, D.rails), P(D.deck[1] + 2, D.rails), 4, metal, 26));
  if (id === 'stair-climber-v1' && layer === 'back') {
    for (let k = 0; k < D.steps; k++) out += g(orientedBox(rig, P(-26 + k * D.run, 0, -22), [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [D.run, (k + 1) * D.rise, 44], { top: '#5d6773', front: '#434c57', side: '#3a424c' }));
    const fx = -26 + D.steps * D.run;
    out += g(orientedBox(rig, P(fx, 0, -22), [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [14, D.rails + 20, 44], dark));
    out += g(bar3d(rig, P(-6, D.rails), P(fx, D.rails), 4, metal, -24));
  }
  if (id === 'stair-climber-v1' && layer !== 'back') out += g(bar3d(rig, P(30, D.rails), P(-26 + D.steps * D.run, D.rails), 4, metal, 24));
  if (id === 'rower-v1') {
    if (layer === 'back') {
      out += g(orientedBox(rig, P(D.rail[0], D.railY - 6, -5), [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [D.rail[1] - D.rail[0], 6, 10], metal));
      out += g(orientedBox(rig, P(D.rail[0] - 4, 0, -16), [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [8, D.railY - 6, 32], dark));
      out += g(orientedBox(rig, P(D.rail[1] - 4, 0, -16), [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [D.fan[0] - D.rail[1] + D.fan[2] + 8, 8, 32], dark));
      out += disc(P(D.fan[0], D.fan[1], -10), D.fan[2], '#4b5561');
      out += g(bar3d(rig, P(D.feet[0] - 10, D.railY), P(D.feet[0] + 8, D.railY + 26), 4, metal, -12));
      // The seat slides under the seat anchor.
      if (j && guide.anchor === 'seat') out += g(orientedBox(rig, [j.x - 13, D.railY, -10], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [26, D.seatTop - D.railY, 20], pad));
    } else {
      out += g(bar3d(rig, P(D.feet[0] - 10, D.railY), P(D.feet[0] + 8, D.railY + 26), 4, metal, 12));
      const a = hand('near'); const b = hand('far');
      if (a && b) {
        const h = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0];
        out += `<path d="M${pt(S(P(D.fan[0] - D.fan[2] + 4, D.fan[1] + 4)))} L${pt(S(h))}" stroke="#8c96a1" stroke-width="1.6" fill="none"/>`;
        out += g(orientedBox(rig, [h[0] - 1.5, h[1] - 1.5, -16], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [3, 3, 32], metal));
      }
    }
  }
  return out;
}

/** The props' corners in the picture, for the fit. */
function bodyPropCorners(rig, guide, j = null) {
  const S = project(rig);
  const eq = guide.equipment || [];
  const out = [];
  if (eq.includes('decline-bench-v1')) out.push(...declineBenchCorners(rig));
  if (eq.includes('medicine-ball-v1') && j) { const c = S(medBallAt({ ball_x: 0, ball_z: 0, ...j })); const R = BODY_PROPS['medicine-ball-v1'].radius; out.push([c[0] - R, c[1] - R], [c[0] + R, c[1] + R]); }
  if (eq.includes('stability-ball-v1') && j) { const c = S(ballAt(guide, j)); const R = BODY_PROPS['stability-ball-v1'].radius; out.push([c[0] - R, c[1] - R], [c[0] + R, c[1] + R]); }
  const corners = (x, y, z) => { for (const a of x) for (const b of y) for (const c of z) out.push(S([a, b, c])); };
  if (eq.includes('pullup-bar-v1')) { const d = barSpan(guide, BODY_PROPS['pullup-bar-v1'], j); const px = placeOf(guide, 'pullup-bar-v1'); corners([px - 2, px + 2], [d.top - d.bar, d.top + 26], [-d.z, d.z]); }
  if (eq.includes('rack-bar-v1')) { const d = BODY_PROPS['rack-bar-v1']; const px = placeOf(guide, 'rack-bar-v1'); corners([px - 3, px + 3], [0, d.upright], [-d.z, d.z]); }
  for (const id of ['stationary-bike-v1', 'elliptical-v1', 'treadmill-v1', 'stair-climber-v1', 'rower-v1']) {
    if (!eq.includes(id)) continue;
    const px = placeOf(guide, id);
    const box = { 'stationary-bike-v1': [[-26, 86], [0, 112]], 'elliptical-v1': [[-60, 70], [0, 160]], 'treadmill-v1': [[-70, 70], [0, 140]], 'stair-climber-v1': [[-26, 92], [0, 132]], 'rower-v1': [[-44, 150], [0, 62]] }[id];
    corners(box[0].map((v) => v + px), box[1], [-24, 24]);
  }
  if (eq.includes('wall-v1')) for (const [c, size] of wallBoxes(guide)) corners([c[0], c[0] + size[0]], [c[1], c[1] + size[1]], [c[2], c[2] + size[2]]);
  if (eq.includes('captains-chair-v1')) { const c = BODY_PROPS['captains-chair-v1']; const px = placeOf(guide, 'captains-chair-v1'); corners([c.back.x + px - 12, c.pad.x[1] + px], [0, c.back.y[1]], [-c.pad.z, c.pad.z]); }
  if (eq.includes('dip-bars-v1')) { const d = BODY_PROPS['dip-bars-v1']; const px = placeOf(guide, 'dip-bars-v1'); corners(d.x.map((v) => v + px), [0, d.top], [-d.z, d.z]); }
  if (eq.includes('step-box-v1')) { const b = BODY_PROPS['step-box-v1'].box; const px = placeOf(guide, 'step-box-v1'); corners(b.x.map((v) => v + px), b.y, b.z); }
  if (eq.includes('flat-bench-v1')) { const b = BODY_PROPS['flat-bench-v1'].bench; const px = placeOf(guide, 'flat-bench-v1'); corners(b.x.map((v) => v + px), [0, b.top], b.z); }
  if (eq.includes('hyperextension-v1')) {
    const { u, n, A, H } = hyperGeometry(guide);
    const padMid = v3.add(A, v3.mul(u, (H.pad[0] + H.pad[1]) / 2));
    corners([A[0] - 28, padMid[0] + 26], [0], [-18, 18]);
    for (const k of [H.pad[0], H.pad[1]]) for (const z of [-16, 16]) out.push(S(v3.add(A, v3.add(v3.mul(u, k), [0, 0, z]))));
    for (const z of [-18, 18]) out.push(S(v3.add(A, v3.add(v3.mul(n, 26), [0, 0, z]))), S(v3.add(A, v3.add(v3.mul(n, -12), [0, 0, z]))));
  }
  return out;
}

/**
 * Every point of a pose in world units, plus the contacts as reached by the limbs
 * and where each held weight sits. `guide` decides grips (a goblet hold brings the
 * hands together at the chest).
 */
export function pose3d(rig, pose, guide) {
  const j = { ...rig.defaults, ...pose };
  const eq0 = (guide && guide.equipment) || [];
  if (rig === RIGS3D['grounded-side-v1'] && eq0.includes('smith-v1') && eq0.includes('barbell-back-v1') && guide.poses && guide.poses.length) {
    // A Smith bar on the back (#324) only moves straight up and down, so the lean is not
    // posed: it is whatever keeps the bar over the rails, set by the first pose.
    const free = { ...guide, equipment: eq0.filter((e) => e !== 'smith-v1') };
    const barX = (jj) => pose3d(rig, jj, free).held.find((h) => h.id === 'barbell-back-v1').center[0];
    const want = barX({ ...rig.defaults, ...guide.poses[0].joints });
    let lo = rig.limits.torso[0];
    let hi = rig.limits.torso[1];
    for (let k = 0; k < 50; k++) {
      const m = (lo + hi) / 2;
      if (barX({ ...j, torso: m }) < want) lo = m;
      else hi = m;
    }
    j.torso = (lo + hi) / 2;
  }
  const B = BODY;
  const eq = (guide && guide.equipment) || [];
  const P = {};
  const contacts = [];
  const held = [];
  const rests = [];
  let feet = null;
  let legs = null;
  if (rig === RIGS3D['body-side-v1']) return bodyPose(j, guide);
  if (rig === RIGS3D['grounded-side-v1']) {
   if (guide && guide.stance === 'split') {
    // Split stance (#324): the hips are placed, then each leg is solved to its foot.
    const F = splitFeet(j);
    for (const [side, z] of [['near', B.hipHalf], ['far', -B.hipHalf]]) {
      const hip = [j.hipx, SPLIT.stand - j.drop, z];
      // The front knee bends forward; the rear knee points down, toward the floor.
      const leg = reach(hip, F[side].ankle, B.thigh, B.shin, side === 'near' ? [1, 0.6, 0] : [0.3, -1, 0]);
      Object.assign(P, { [`${side}Ankle`]: leg.end, [`${side}Knee`]: leg.mid, [`${side}Hip`]: hip });
      contacts.push({ name: `${side} foot in place`, at: leg.end, target: F[side].ankle });
    }
    feet = { near: F.near, far: F.far };
   } else if (guide && guide.stance === 'kneel') {
    // Tall kneeling (#321): knees on the floor, shins flat behind, the thighs upright
    // (hipx moves the hips forward or back over the knees).
    for (const [side, z] of [['near', B.hipHalf], ['far', -B.hipHalf]]) {
      const knee = [0, KNEEL.knee, z];
      const ankle = [-Math.sqrt(B.shin * B.shin - (KNEEL.knee - KNEEL.ankle) ** 2), KNEEL.ankle, z];
      const dx = Math.max(-B.thigh, Math.min(B.thigh, j.hipx));
      const hip = v3.add(knee, [dx, Math.sqrt(B.thigh * B.thigh - dx * dx), 0]);
      Object.assign(P, { [`${side}Ankle`]: ankle, [`${side}Knee`]: knee, [`${side}Hip`]: hip });
      contacts.push({ name: `${side} knee on the floor`, at: knee, target: [0, KNEEL.knee, z] });
    }
    feet = { near: { dir: -1, tilt: KNEEL.tilt }, far: { dir: -1, tilt: KNEEL.tilt } };
   } else {
    for (const [side, z] of [['near', B.hipHalf], ['far', -B.hipHalf]]) {
      const ankle = [0, 4, z];
      const knee = v3.add(ankle, up3(j.shin, B.shin));
      const hip = v3.add(knee, up3(j.shin - j.knee, B.thigh));
      Object.assign(P, { [`${side}Ankle`]: ankle, [`${side}Knee`]: knee, [`${side}Hip`]: hip });
      contacts.push({ name: `${side} foot on the floor`, at: ankle, target: [0, 4, z] });
    }
    if (j.stagger) {
      // Staggered stance: the far foot forward. The near leg sets the hips; the far leg
      // is solved to its foot.
      const farHip = [P.nearHip[0], P.nearHip[1], -B.hipHalf];
      const farFoot = [j.stagger, 4, -B.hipHalf];
      const leg = reach(farHip, farFoot, B.thigh, B.shin, [1, 0.6, 0]);
      Object.assign(P, { farHip, farKnee: leg.mid, farAnkle: leg.end });
      const fc = contacts.find((c) => c.name === 'far foot on the floor');
      Object.assign(fc, { at: leg.end, target: farFoot });
    }
   }
    P.hip = [P.nearHip[0], P.nearHip[1], 0];
    P.shoulderC = j.crunch ? spine(P, j.torso, j.crunch) : v3.add(P.hip, up3(j.torso, B.torso));
    // With the spine rounded (#327) the arms turn forward with the chest.
    const ct = j.torso + (j.crunch || 0);
    const rc = (v) => (j.crunch ? turnAbout(v, [0, 0, -1], j.crunch) : v);
    // A goblet hold: one dumbbell, or a kettlebell by the horns (#324), at the chest.
    const goblet = eq.includes('dumbbell-goblet-v1') || eq.includes('kettlebell-goblet-v1');
    // Both hands together on one handle: a two-hand kettlebell or a cable rope (#326).
    const FRONT_CABLES = FRONT_CABLE_IDS;
    const high = FRONT_CABLES.some((e) => eq.includes(e));
    const highId = FRONT_CABLES.find((e) => eq.includes(e));
    const oneHandle = high && eq.includes('single-handle-v1');
    const bargrip = gripOf('grounded-side-v1', guide);
    // A high cable or band (#323): a rope (hands together) unless a bar grip is given.
    const together = eq.includes('kettlebell-two-hand-v1') || eq.includes('cable-low-v1') || (high && !bargrip && !oneHandle);
    const barId = eq.includes('ez-bar-v1') ? 'ez-bar-v1' : 'barbell-v1';
    for (const [side, s] of [['near', 1], ['far', -1]]) {
      let sh = v3.add(P.shoulderC, [0, 0, s * B.shoulderHalf]);
      // A shrug lifts the shoulders along the spine; the arms hang from them (#319).
      if (j.shrug) sh = v3.add(sh, up3(ct, j.shrug));
      // Arm angles are measured from the torso here, so a hold at the chest stays at
      // the chest as the torso leans into the squat.
      // One dumbbell (dumbbell-v1): the free far arm hangs relaxed at the side (#315).
      if (side === 'far' && !goblet && (eq.includes('dumbbell-v1') || eq.includes('kettlebell-v1')) && eq.includes('thigh-brace-v1')) {
        // The free hand braced on top of the front (far) thigh, 60% of the way to the knee.
        const d = v3.unit(v3.sub(P.farKnee, P.farHip));
        let nrm = [-d[1], d[0], 0];
        if (nrm[1] < 0) nrm = v3.mul(nrm, -1);
        const target = v3.add(v3.add(P.farHip, v3.mul(v3.sub(P.farKnee, P.farHip), 0.6)), v3.mul(nrm, 6));
        const arm = reach(sh, target, B.upperArm, B.forearm, [-0.4, 0, -1]);
        Object.assign(P, { farShoulder: sh, farElbow: arm.mid, farHand: arm.end });
        contacts.push({ name: 'free hand on the thigh', at: arm.end, target });
        continue;
      }
      if (side === 'far' && !goblet && (eq.includes('dumbbell-v1') || eq.includes('kettlebell-v1') || oneHandle)) {
        const relaxedEl = v3.add(sh, dn3(0, B.upperArm));
        Object.assign(P, { farShoulder: sh, farElbow: relaxedEl, farHand: v3.add(relaxedEl, dn3(10, B.forearm)) });
        continue;
      }
      const el = v3.add(sh, rc(dn3(j.torso + j.shoulder, B.upperArm)));
      // Goblet: the forearms angle in so the hands meet at the middle of the chest.
      // A wide barbell grip: the forearms angle out so the hands sit outside the shoulders.
      // A rope's ends part with spread, the hands moving out to either side (#323).
      const dz = goblet || together ? -s * (B.shoulderHalf - 3 - (high ? 7 * j.spread : 0)) : bargrip ? s * (bargrip.half - B.shoulderHalf) : 0;
      const flat = Math.sqrt(B.forearm * B.forearm - dz * dz);
      const hand = v3.add(el, v3.add(rc(dn3(j.torso + j.shoulder + j.elbow, flat)), [0, 0, dz]));
      Object.assign(P, { [`${side}Shoulder`]: sh, [`${side}Elbow`]: el, [`${side}Hand`]: hand });
    }
    if (together) {
      const mid = v3.mul(v3.add(P.nearHand, P.farHand), 0.5);
      const f = v3.unit(v3.sub(mid, v3.mul(v3.add(P.nearElbow, P.farElbow), 0.5)));
      if (eq.includes('kettlebell-two-hand-v1')) {
        // The bell hangs on the line of the arms, as in a swing.
        held.push({ id: 'kettlebell-two-hand-v1', hand: mid, center: v3.add(mid, v3.mul(f, KETTLEBELL.hang)), axis: v3.mul(f, -1), reach: KETTLEBELL.hang });
      } else {
        held.push({ id: high ? highId : 'cable-low-v1', hand: mid, center: mid, axis: f, reach: 0, rope: high, near: P.nearHand, far: P.farHand });
      }
    } else if (oneHandle) {
      held.push({ id: highId, hand: P.nearHand, center: P.nearHand, axis: [0, 0, 1], reach: 0, single: true });
    } else if (high) {
      // A straight bar on a cable or band, each hand at its grip.
      const mid = v3.mul(v3.add(P.nearHand, P.farHand), 0.5);
      held.push({ id: highId, hand: mid, center: mid, axis: [0, 0, 1], reach: 0, bar: bargrip.half, near: P.nearHand, far: P.farHand });
    } else if (goblet && eq.includes('kettlebell-goblet-v1')) {
      // The hands on the sides of the handle; the bell hangs below them against the chest.
      const mid = v3.mul(v3.add(P.nearHand, P.farHand), 0.5);
      held.push({ id: 'kettlebell-goblet-v1', hand: mid, center: v3.add(mid, [1, -10, 0]), axis: [0, 1, 0], reach: Math.hypot(1, 10) });
    } else if (goblet) {
      const mid = v3.mul(v3.add(P.nearHand, P.farHand), 0.5);
      held.push({ id: 'dumbbell-goblet-v1', hand: mid, center: v3.add(mid, [3, -10, 0]), axis: [0, 1, 0] });
    } else if (eq.includes('dumbbell-v1')) {
      const fa = j.torso + j.shoulder + j.elbow;
      held.push({ id: 'dumbbell-v1', hand: P.nearHand, center: P.nearHand, axis: v3.unit([Math.cos(rad(fa)) * (1 - j.supination), Math.sin(rad(fa)) * (1 - j.supination), j.supination + 1e-3]) });
    } else if (eq.includes('kettlebell-v1')) {
      // One kettlebell (#316), in the rack and pressing: the handle in the near hand and
      // the bell resting on the back of the forearm, just below the wrist.
      // With the forearm pointing down (rows, carries, swings) the bell hangs from the hand
      // along the arm instead (#319); in between it moves smoothly from one to the other.
      const f = v3.unit(v3.sub(P.nearHand, P.nearElbow));
      const back = [-f[1], f[0], 0];
      const rack = v3.add(P.nearHand, v3.add(v3.mul(back, KETTLEBELL.behind), v3.mul(f, -KETTLEBELL.below)));
      const k = Math.min(1, Math.max(0, (f[1] - 0.15) / 0.35));
      if (k >= 1) held.push({ id: 'kettlebell-v1', hand: P.nearHand, center: rack, axis: f, reach: Math.hypot(KETTLEBELL.behind, KETTLEBELL.below) });
      else {
        const hang = v3.add(P.nearHand, v3.mul(f, KETTLEBELL.hang));
        const center = v3.add(v3.mul(hang, 1 - k), v3.mul(rack, k));
        held.push({ id: 'kettlebell-v1', hand: P.nearHand, center, axis: v3.unit(v3.add(v3.mul(v3.mul(f, -1), 1 - k), v3.mul(f, k))), reach: dist3(center, P.nearHand) });
      }
    } else if (eq.includes('dumbbell-pair-v1')) {
      // A dumbbell in each hand, handles across the body (palms facing the thighs), or
      // with a neutral grip front to back, square to the forearm (#320).
      const fa = rad(j.torso + j.shoulder + j.elbow);
      const neutralPair = guide && guide.grip && guide.grip.palms === 'neutral';
      for (const side of ['near', 'far']) held.push({ id: 'dumbbell-pair-v1', hand: P[`${side}Hand`], center: P[`${side}Hand`], axis: neutralPair ? [Math.cos(fa), Math.sin(fa), 0] : [0, 0, 1] });
    } else if (eq.includes('barbell-v1') || eq.includes('ez-bar-v1')) {
      // Both hands on one bar, shoulder width apart: the bar runs through them.
      const mid = v3.mul(v3.add(P.nearHand, P.farHand), 0.5);
      held.push({ id: barId, hand: mid, center: mid, axis: [0, 0, 1] });
      if (bargrip) {
        // Each hand on its own place on the bar.
        held[held.length - 1].grip = bargrip;
        for (const [side, s] of [['near', 1], ['far', -1]]) {
          contacts.push({ name: `${side} hand on the bar`, at: P[`${side}Hand`], target: [mid[0], mid[1], s * bargrip.half] });
        }
      }
    } else if (eq.includes('barbell-back-v1')) {
      // Bar across the upper back, just below the neck; the hands reach back to hold it.
      // The arm joints are not used: the arms are solved to the bar.
      const u = up3(j.torso, 1);
      const back = [-u[1], u[0], 0];
      const bar = v3.add(P.shoulderC, v3.add(v3.mul(back, 7), v3.mul(u, -3)));
      held.push({ id: 'barbell-back-v1', hand: bar, center: bar, axis: [0, 0, 1] });
      for (const [side, s] of [['near', 1], ['far', -1]]) {
        const sh = P[`${side}Shoulder`];
        const grip = [bar[0], bar[1], s * BAR.wideGrip];
        const arm = reach(sh, grip, B.upperArm, B.forearm, v3.add(v3.mul(back, 0.4), [0, -1, 0]));
        Object.assign(P, { [`${side}Elbow`]: arm.mid, [`${side}Hand`]: arm.end });
        contacts.push({ name: `${side} hand on the bar`, at: arm.end, target: grip });
      }
    }
    const firstJ = (guide && guide.poses && guide.poses[0] && guide.poses[0].joints) || null;
    if ((eq.includes('smith-v1') || eq.includes('incline-bench-v1')) && firstJ) {
      // Fixed by the first pose: the Smith rails under the bar, and the chest pad.
      const base = pose3d(rig, firstJ, { ...guide, equipment: eq.filter((e) => e !== 'smith-v1' && e !== 'incline-bench-v1') });
      const bar = held.find((h) => h.id === 'barbell-v1');
      const bar0 = base.held.find((h) => h.id === 'barbell-v1');
      if (eq.includes('smith-v1') && bar && bar0) {
        // The rails only let the bar move straight up and down. The arm angles set its
        // height; the arms are then solved to hold it on the rails, each hand at its grip.
        const onRail = [bar0.center[0], bar.center[1], 0];
        bar.center = onRail;
        bar.hand = onRail;
        const half = bargrip ? bargrip.half : B.shoulderHalf;
        for (const [side, s] of [['near', 1], ['far', -1]]) {
          const sh = P[`${side}Shoulder`];
          const target = [onRail[0], onRail[1], s * half];
          const arm = reach(sh, target, B.upperArm, B.forearm, v3.sub(P[`${side}Elbow`], sh));
          Object.assign(P, { [`${side}Elbow`]: arm.mid, [`${side}Hand`]: arm.end });
          contacts.filter((c) => c.name === `${side} hand on the bar`).forEach((c) => contacts.splice(contacts.indexOf(c), 1));
          contacts.push({ name: `${side} hand on the bar`, at: arm.end, target });
        }
        contacts.push({ name: 'bar on the Smith rails', at: [bar.center[0], 0, 0], target: [bar0.center[0], 0, 0] });
      }
      // A bar on the back rides the rails too (#324): the body has to keep it over them.
      const back = held.find((h) => h.id === 'barbell-back-v1');
      const back0 = base.held.find((h) => h.id === 'barbell-back-v1');
      if (eq.includes('smith-v1') && back && back0) contacts.push({ name: 'bar on the Smith rails', at: [back.center[0], 0, 0], target: [back0.center[0], 0, 0] });
      if (eq.includes('incline-bench-v1')) {
        const pad = chestPad(base.P, firstJ);
        for (const [label, pt3] of [['chest', v3.add(P.shoulderC, v3.mul(pad.front, 10))], ['stomach', v3.add(v3.add(P.hip, v3.mul(up3(j.torso, 1), 22)), v3.mul(pad.front, 10))]]) {
          const rel = v3.sub(pt3, pad.origin);
          contacts.push({ name: `${label} on the pad`, at: pt3, target: v3.add(pad.origin, v3.mul(pad.along, v3.dot(rel, pad.along))) });
        }
      }
    }
  } else if (rig === RIGS3D['standing-front-v1']) {
    frontPose(j, eq, P, contacts, held, guide);
  } else if (rig === RIGS3D['hip-thrust-side-v1']) {
    thrustPose(j, eq, P, contacts, held);
  } else if (rig === RIGS3D['seated-bench-v1']) {
    // Seated on a bench (#320). Legs are solved to the feet; the upper body and arms work
    // as on grounded-side-v1 (arm angles from the line of the torso).
    P.hip = SEAT.hip;
    contacts.push({ name: 'hips on the bench', at: v3.sub(P.hip, [0, 8, 0]), target: [0, SEAT.top, 0] });
    for (const [side, s] of [['near', 1], ['far', -1]]) {
      const hip = v3.add(P.hip, [0, 0, s * B.hipHalf]);
      const leg = reach(hip, SEAT.feet[side], B.thigh, B.shin, [1, 0.6, 0]);
      Object.assign(P, { [`${side}Hip`]: hip, [`${side}Knee`]: leg.mid, [`${side}Ankle`]: leg.end });
      contacts.push({ name: `${side} foot on the floor`, at: leg.end, target: SEAT.feet[side] });
    }
    if (guide && guide.rest === 'thighs') {
      // Wrist curls (#322): each forearm lies along the top of its thigh with the wrist
      // just past the knee. The lean is whatever lets the upper arm reach the elbow, so it
      // is solved, not posed; only the wrist moves. One dumbbell sits in the near hand.
      const arms = {};
      for (const [side, s] of [['near', 1], ['far', -1]]) {
        const hip = P[`${side}Hip`];
        const knee = P[`${side}Knee`];
        const u = v3.unit([knee[0] - hip[0], knee[1] - hip[1], 0]);
        const n = [-u[1], u[0], 0];
        const wrist = v3.add(v3.add(knee, v3.mul(u, REST.past)), v3.add(v3.mul(n, REST.lift), [0, 0, s * REST.out]));
        arms[side] = { u, n, wrist, elbow: v3.sub(wrist, v3.mul(u, B.forearm)) };
      }
      const shoulderAt = (t, s) => v3.add(v3.add(P.hip, up3(t, B.torso)), [0, 0, s * B.shoulderHalf]);
      let lo = 0;
      let hi = 90;
      for (let k = 0; k < 50; k++) {
        const m = (lo + hi) / 2;
        if (v3.len(v3.sub(shoulderAt(m, 1), arms.near.elbow)) > B.upperArm) lo = m;
        else hi = m;
      }
      j.torso = (lo + hi) / 2;
      P.shoulderC = v3.add(P.hip, up3(j.torso, B.torso));
      for (const [side, s] of [['near', 1], ['far', -1]]) {
        const a = arms[side];
        const sh = shoulderAt(j.torso, s);
        const w = rad(side === 'near' ? j.wrist : 0);
        const hd = v3.add(v3.mul(a.u, Math.cos(w)), v3.mul(a.n, Math.sin(w)));
        Object.assign(P, { [`${side}Shoulder`]: sh, [`${side}Elbow`]: a.elbow, [`${side}Wrist`]: a.wrist, [`${side}Hand`]: v3.add(a.wrist, v3.mul(hd, REST.hand)) });
        contacts.push({ name: `${side} upper arm reaches the elbow on the thigh`, at: a.elbow, target: v3.add(sh, v3.mul(v3.unit(v3.sub(a.elbow, sh)), B.upperArm)) });
      }
      const w = rad(j.wrist);
      const hd = v3.add(v3.mul(arms.near.u, Math.cos(w)), v3.mul(arms.near.n, Math.sin(w)));
      held.push({ id: 'dumbbell-v1', hand: P.nearHand, center: P.nearHand, axis: [0, 0, 1], half: 8, plate: REST.plate });
      P.neck = v3.add(P.shoulderC, v3.mul(v3.unit(v3.sub(P.shoulderC, P.hip)), B.neck));
      return { P, contacts, held, j, rests, feet };
    }
    P.shoulderC = j.crunch ? spine(P, j.torso, j.crunch) : v3.add(P.hip, up3(j.torso, B.torso));
    const rc = (v) => (j.crunch ? turnAbout(v, [0, 0, -1], j.crunch) : v);
    const bargrip = gripOf('seated-bench-v1', guide);
    const barId = eq.includes('ez-bar-v1') ? 'ez-bar-v1' : eq.includes('barbell-v1') ? 'barbell-v1' : null;
    const single = eq.includes('dumbbell-v1');
    for (const [side, s] of [['near', 1], ['far', -1]]) {
      const sh = v3.add(P.shoulderC, [0, 0, s * B.shoulderHalf]);
      if (side === 'far' && single) {
        // One dumbbell: the free arm hangs relaxed.
        const el = v3.add(sh, dn3(0, B.upperArm));
        Object.assign(P, { farShoulder: sh, farElbow: el, farHand: v3.add(el, dn3(10, B.forearm)) });
        continue;
      }
      const el = v3.add(sh, rc(dn3(j.torso + j.shoulder, B.upperArm)));
      const dz = barId && bargrip ? s * (bargrip.half - B.shoulderHalf) : 0;
      const flat = Math.sqrt(B.forearm * B.forearm - dz * dz);
      const hand = v3.add(el, v3.add(rc(dn3(j.torso + j.shoulder + j.elbow, flat)), [0, 0, dz]));
      Object.assign(P, { [`${side}Shoulder`]: sh, [`${side}Elbow`]: el, [`${side}Hand`]: hand });
    }
    const fa = rad(j.torso + j.shoulder + j.elbow);
    if (single) {
      held.push({ id: 'dumbbell-v1', hand: P.nearHand, center: P.nearHand, axis: v3.unit([Math.cos(fa) * (1 - j.supination), Math.sin(fa) * (1 - j.supination), j.supination + 1e-3]) });
    } else if (eq.includes('dumbbell-pair-v1')) {
      const neutralPair = guide && guide.grip && guide.grip.palms === 'neutral';
      for (const side of ['near', 'far']) held.push({ id: 'dumbbell-pair-v1', hand: P[`${side}Hand`], center: P[`${side}Hand`], axis: neutralPair ? [Math.cos(fa), Math.sin(fa), 0] : [0, 0, 1] });
    } else if (barId) {
      const mid = v3.mul(v3.add(P.nearHand, P.farHand), 0.5);
      held.push({ id: barId, hand: mid, center: mid, axis: [0, 0, 1], ...(bargrip ? { grip: bargrip } : {}) });
      for (const [side, s] of [['near', 1], ['far', -1]]) contacts.push({ name: `${side} hand on the bar`, at: P[`${side}Hand`], target: [mid[0], mid[1], s * (bargrip ? bargrip.half : B.shoulderHalf)] });
      if (eq.includes('smith-v1') && guide && guide.poses && guide.poses.length) {
        // Smith rails (#318): the bar stays where the first pose holds it front to back;
        // the arm angles set its height and the arms are solved to hold it there.
        const base = pose3d(rig, { ...rig.defaults, ...guide.poses[0].joints }, { ...guide, equipment: eq.filter((e) => e !== 'smith-v1') });
        const bar0 = base.held.find((h) => h.id === barId);
        const bar = held[held.length - 1];
        const onRail = [bar0.center[0], bar.center[1], 0];
        Object.assign(bar, { center: onRail, hand: onRail });
        const half = bargrip ? bargrip.half : B.shoulderHalf;
        for (const [side, s] of [['near', 1], ['far', -1]]) {
          const sh = P[`${side}Shoulder`];
          const target = [onRail[0], onRail[1], s * half];
          const arm = reach(sh, target, B.upperArm, B.forearm, v3.sub(P[`${side}Elbow`], sh));
          Object.assign(P, { [`${side}Elbow`]: arm.mid, [`${side}Hand`]: arm.end });
          const c = contacts.find((k) => k.name === `${side} hand on the bar`);
          Object.assign(c, { at: arm.end, target });
        }
      }
    }
    // Supports fixed by the first pose: the back pad, or the preacher pad under the arms.
    const first = { ...rig.defaults, ...((guide && guide.poses && guide.poses[0] && guide.poses[0].joints) || pose) };
    if (eq.includes('back-extension-v1')) {
      // The pad rides with the upper back; the shins stay under the roller.
      const along = up3(j.torso, 1);
      const behind = [-along[1], along[0], 0];
      contacts.push({ name: 'upper back on the pad', at: v3.add(P.shoulderC, v3.add(v3.mul(along, -12), v3.mul(behind, 10))), target: v3.add(P.hip, v3.add(v3.mul(along, B.torso - 12), v3.mul(behind, 10))) });
    }
    if (eq.includes('incline-bench-v1')) {
      const pad = seatPads(first).back;
      contacts.push({ name: 'back on the pad', at: v3.add(P.shoulderC, v3.mul(pad.normal, 10)), target: v3.add(v3.add(P.hip, v3.mul(pad.along, B.torso)), v3.mul(pad.normal, 10)) });
    }
    const armMachine = eq.find((e) => ARM_MACHINES.includes(e));
    if (armMachine) {
      // The lever turns about the elbows; the hands hold its handle.
      const mid = v3.mul(v3.add(P.nearHand, P.farHand), 0.5);
      const firstPose = pose3d(rig, first, { ...guide, equipment: eq.filter((e) => e !== armMachine).concat('preacher-bench-v1') });
      const pivot = v3.mul(v3.add(firstPose.P.nearElbow, firstPose.P.farElbow), 0.5);
      held.push({ id: armMachine, hand: mid, center: mid, axis: [0, 0, 1], pivot });
      contacts.push({ name: 'elbows on the machine pivot', at: v3.mul(v3.add(P.nearElbow, P.farElbow), 0.5), target: pivot });
    }
    if (eq.includes('preacher-bench-v1') || armMachine) {
      const pad = seatPads(first).preacher;
      for (const side of ['near', 'far']) {
        // The back of each upper arm lies on the pad: the elbow and the middle of the upper
        // arm stay on the pad's surface line.
        for (const [label, pt3] of [['elbow', P[`${side}Elbow`]], ['upper arm', v3.mul(v3.add(P[`${side}Shoulder`], P[`${side}Elbow`]), 0.5)]]) {
          const rel = v3.sub(pt3, pad.origin);
          const onLine = v3.add(pad.origin, v3.mul(pad.along, v3.dot(rel, pad.along)));
          contacts.push({ name: `${side} ${label} on the preacher pad`, at: [pt3[0], pt3[1], 0], target: [onLine[0], onLine[1], 0] });
        }
      }
    }
  } else if (rig === RIGS3D['supine-barbell-v1'] || rig === RIGS3D['seated-side-v1']) {
    const seated = rig === RIGS3D['seated-side-v1'];
    const M = seated ? SEATED[eq.find((e) => SEATED[e])] || SEATED['lat-pulldown-v1'] : null;
    if (seated) {
      P.hip = SEATED.hip;
      P.shoulderC = v3.add(P.hip, up3(j.torso, B.torso));
      contacts.push({ name: 'hips on the seat', at: [P.hip[0], P.hip[1] - 6, 0], target: [0, SEATED.seat.top, 0] });
    } else {
      const F = supineSupport(eq);
      P.hip = F.H;
      P.shoulderC = v3.add(P.hip, v3.mul(F.t, B.torso));
      contacts.push({ name: `back on the ${F.on}`, at: v3.sub(P.shoulderC, v3.mul(F.n, 10)), target: v3.sub(v3.add(F.H, v3.mul(F.t, B.torso)), v3.mul(F.n, 10)) });
      contacts.push({ name: `hips on the ${F.on}`, at: v3.sub(P.hip, v3.mul(F.n, 10)), target: v3.sub(F.H, v3.mul(F.n, 10)) });
    }
    const F = seated ? null : supineSupport(eq);
    const toHips = F && v3.mul(F.t, -1);
    // The handle: on the machine's path, or the bar between the chest and lockout.
    const t = seated ? j.pull : j.press;
    // The bench bar runs from the chest (38 along the torso, 18 out) to lockout (48, 63).
    const at2 = (u, w) => v3.add(F.H, v3.add(v3.mul(F.t, u), v3.mul(F.n, w)));
    const [ax, ay] = seated ? M.from : at2(38, 18);
    const [bx, by] = seated ? M.to : at2(48, 63);
    // A pressing machine's handles ride their lever's arc; a Smith bar runs straight up
    // from the chest on its rails (#318).
    const bar = seated && M.pivot ? [...leverAt(M, t), 0] : !seated && eq.includes('smith-v1') ? [ax, ay + SMITH.press * t, 0] : [ax + (bx - ax) * t, ay + (by - ay) * t, 0];
    const bargrip = seated ? null : gripOf('supine-barbell-v1', guide);
    // Lat pulldown grips (#321): a wider or narrower bar, a V handle, or one handle.
    const pulldownGrip = seated && eq.includes('lat-pulldown-v1') && guide && guide.grip ? PULLDOWN_GRIPS[guide.grip.width] : null;
    const oneHandle = seated && eq.includes('single-handle-v1');
    const grip = oneHandle ? 0 : seated ? pulldownGrip ?? M.grip : bargrip ? bargrip.half : BAR.wideGrip;
    for (const [side, s] of [['near', 1], ['far', -1]]) {
      const hip = v3.add(P.hip, [0, 0, s * (seated ? B.hipHalf : 9)]);
      const foot = seated ? M.feet[side] : F.feet[side];
      const leg = reach(hip, foot, B.thigh, B.shin, (F && F.pole) || [1, 0.6, 0]);
      Object.assign(P, { [`${side}Hip`]: hip, [`${side}Knee`]: leg.mid, [`${side}Ankle`]: leg.end });
      contacts.push({ name: `${side} foot ${F && F.footOn ? `under the ${F.footOn}` : `on the ${seated && M.feet.near[1] > 10 ? 'footplate' : 'floor'}`}`, at: leg.end, target: foot });
      const sh = seated ? v3.add(P.shoulderC, [0, 0, s * B.shoulderHalf]) : v3.add(v3.add(v3.add(P.shoulderC, v3.mul(toHips, 4)), v3.mul(F.n, 2)), [0, 0, s * B.shoulderHalf]);
      if (oneHandle && side === 'far') {
        // The free hand rests on the thigh.
        const el = v3.add(sh, dn3(j.torso + 8, B.upperArm));
        const hand = v3.add(el, dn3(j.torso + 78, B.forearm));
        Object.assign(P, { farShoulder: sh, farElbow: el, farHand: hand });
        continue;
      }
      const target = [bar[0], bar[1], oneHandle ? B.shoulderHalf - 2 : s * grip];
      const pole = seated ? [M.pole[0], M.pole[1], s * M.pole[2]] : v3.add(v3.add(v3.mul(toHips, Math.cos(rad(j.tuck))), v3.mul(F.n, -0.4)), [0, 0, s * Math.sin(rad(j.tuck))]);
      const arm = reach(sh, target, B.upperArm, B.forearm, pole);
      Object.assign(P, { [`${side}Shoulder`]: sh, [`${side}Elbow`]: arm.mid, [`${side}Hand`]: arm.end });
      contacts.push({ name: `${side} hand on the ${seated ? 'handle' : 'bar'}`, at: arm.end, target });
    }
    if (seated) held.push({ id: eq.find((e) => SEATED[e]), hand: oneHandle ? P.nearHand : bar, center: oneHandle ? P.nearHand : bar, axis: [0, 0, 1], grip, kind: oneHandle ? 'single' : pulldownGrip === PULLDOWN_GRIPS.close ? 'v' : 'bar' });
    else held.push({ id: 'barbell-v1', hand: bar, center: bar, axis: [0, 0, 1], ...(bargrip ? { grip: bargrip } : {}) });
    if (seated && M.press && guide && guide.poses && guide.poses.length) {
      // The back (or chest) pad is set by the first pose; the body stays on it.
      const t0 = { ...rig.defaults, ...guide.poses[0].joints }.torso;
      contacts.push({ name: `${M.pad === 'chest' ? 'chest' : 'back'} on the pad`, at: P.shoulderC, target: v3.add(P.hip, up3(t0, B.torso)) });
    }
  } else if (rig === RIGS3D['supine-bench-v1']) {
    const F = supineSupport(eq);
    const toHips = v3.mul(F.t, -1);
    P.hip = F.H;
    P.shoulderC = v3.add(P.hip, v3.mul(F.t, B.torso));
    contacts.push({ name: `back on the ${F.on}`, at: v3.sub(P.shoulderC, v3.mul(F.n, 10)), target: v3.sub(v3.add(F.H, v3.mul(F.t, B.torso)), v3.mul(F.n, 10)) });
    contacts.push({ name: `hips on the ${F.on}`, at: v3.sub(P.hip, v3.mul(F.n, 10)), target: v3.sub(F.H, v3.mul(F.n, 10)) });
    // Neutral grip: handles along the body, palms facing each other (#315).
    const neutral = guide && guide.grip && guide.grip.palms === 'neutral';
    const single = eq.includes('dumbbell-v1');
    for (const [side, s] of [['near', 1], ['far', -1]]) {
      const hip = v3.add(P.hip, [0, 0, s * 9]);
      const foot = F.feet[side];
      const leg = reach(hip, foot, B.thigh, B.shin, [1, 0.6, 0]);
      Object.assign(P, { [`${side}Hip`]: hip, [`${side}Knee`]: leg.mid, [`${side}Ankle`]: leg.end });
      contacts.push({ name: `${side} foot on the floor`, at: leg.end, target: foot });
      const sh = v3.add(v3.add(v3.add(P.shoulderC, v3.mul(toHips, 4)), v3.mul(F.n, 2)), [0, 0, s * B.shoulderHalf]);
      const th = rad(j[`${side}_shoulder`]);
      const tu = rad(j[`${side}_tuck`]);
      const up = v3.add(v3.mul(F.n, Math.cos(th)), [0, 0, s * Math.sin(th)]);
      const upper = v3.add(v3.mul(up, Math.cos(tu)), v3.mul(toHips, Math.sin(tu)));
      let el = v3.add(sh, v3.mul(upper, B.upperArm));
      const f = rad(j[`${side}_shoulder`] - j[`${side}_elbow`]);
      let hand = v3.add(el, v3.add(v3.mul(F.n, Math.cos(f) * B.forearm), [0, 0, s * Math.sin(f) * B.forearm]));
      const sweep = j[`${side}_sweep`] || 0;
      if (sweep) {
        // Rodrigues rotation of the whole arm about n, mirrored for the far side.
        const a = rad(s * sweep);
        const turn = (v) => v3.add(v3.add(v3.mul(v, Math.cos(a)), v3.mul(v3.cross(F.n, v), Math.sin(a))), v3.mul(F.n, v3.dot(F.n, v) * (1 - Math.cos(a))));
        el = v3.add(sh, turn(v3.sub(el, sh)));
        hand = v3.add(sh, turn(v3.sub(hand, sh)));
      }
      // Pullovers (#319): fold bends the forearm back toward the head, over turns the
      // whole arm back over the head, both about the line across the shoulders.
      const fold = j[`${side}_fold`] || 0;
      const over = j[`${side}_over`] || 0;
      if (fold || over) {
        const axis = v3.unit(v3.cross(F.n, F.t));
        if (fold) hand = v3.add(el, v3.mul(turnAbout(v3.unit(v3.sub(el, sh)), axis, fold), B.forearm));
        if (over) {
          el = v3.add(sh, turnAbout(v3.sub(el, sh), axis, over));
          hand = v3.add(sh, turnAbout(v3.sub(hand, sh), axis, over));
        }
      }
      Object.assign(P, { [`${side}Shoulder`]: sh, [`${side}Elbow`]: el, [`${side}Hand`]: hand });
      if ((eq.includes('dumbbell-pair-v1') || single) && (!single || side === 'near')) held.push({ id: single ? 'dumbbell-v1' : 'dumbbell-pair-v1', hand, center: hand, axis: neutral ? toHips : [0.55, 0, 1], half: 15 });
      // On the floor the elbows and hands can rest on it but not sink into it.
      if (F.kind === 'floor') rests.push({ name: `${side} elbow`, at: el }, { name: `${side} hand`, at: hand });
    }
    const mid = v3.mul(v3.add(P.nearHand, P.farHand), 0.5);
    if (eq.includes('dumbbell-goblet-v1')) {
      // One dumbbell held in both hands, its handle along the forearms (pullover).
      held.push({ id: 'dumbbell-goblet-v1', hand: mid, center: mid, axis: v3.unit(v3.sub(P.nearHand, P.nearElbow)), reach: 0 });
    } else if (eq.includes('ez-bar-v1')) {
      const g = gripOf('supine-bench-v1', guide);
      held.push({ id: 'ez-bar-v1', hand: mid, center: mid, axis: [0, 0, 1], grip: g });
      for (const [side, s] of [['near', 1], ['far', -1]]) contacts.push({ name: `${side} hand on the bar`, at: P[`${side}Hand`], target: [mid[0], mid[1], s * g.half] });
    }
  } else if (rig === RIGS3D['hinge-bench-side-v1']) {
    const farHip = v3.add(HINGE.knee, v3.mul(v3.unit([4, 43.6, 2]), B.thigh));
    P.hip = v3.add(farHip, [0, 0, B.hipHalf]);
    Object.assign(P, { farHip, farKnee: HINGE.knee, farAnkle: v3.add(HINGE.knee, [-B.shin, 0, 0]) });
    contacts.push({ name: 'far knee on the bench', at: v3.add(farHip, v3.mul(v3.unit(v3.sub(HINGE.knee, farHip)), B.thigh)), target: HINGE.knee });
    const nearHip = v3.add(P.hip, [0, 0, B.hipHalf]);
    const leg = reach(nearHip, HINGE.foot, B.thigh, B.shin, [1, 0, 0.3]);
    Object.assign(P, { nearHip, nearKnee: leg.mid, nearAnkle: leg.end });
    contacts.push({ name: 'near foot on the floor', at: leg.end, target: HINGE.foot });
    P.shoulderC = v3.add(P.hip, up3(j.torso, B.torso));
    const farSh = v3.add(P.shoulderC, [0, 0, -B.shoulderHalf]);
    const arm = reach(farSh, HINGE.hand, B.upperArm, B.forearm, [-1, 0, -0.4]);
    Object.assign(P, { farShoulder: farSh, farElbow: arm.mid, farHand: arm.end });
    contacts.push({ name: 'far hand on the bench', at: arm.end, target: HINGE.hand });
    const sh = v3.add(P.shoulderC, [0, 0, B.shoulderHalf]);
    const el = v3.add(sh, dn3(j.shoulder, B.upperArm));
    const hand = v3.add(el, dn3(j.shoulder + j.elbow, B.forearm));
    Object.assign(P, { nearShoulder: sh, nearElbow: el, nearHand: hand });
    // Neutral grip: the handle runs front to back, along the body.
    held.push({ id: 'dumbbell-v1', hand, center: hand, axis: [1, 0, 0] });
  } else if (rig === RIGS3D['support-side-v1']) {
    // Held up by the hands (#318): the body is posed from the hips, then moved as a whole
    // so the hands sit on the fixed handles. Kneeling on an assist pad that rides with
    // the knees.
    P.hip = [0, 0, 0];
    P.shoulderC = up3(j.torso, B.torso);
    const assistId = eq.includes('assisted-pullup-v1') ? 'assisted-pullup-v1' : 'assisted-dip-v1';
    const H = ASSIST[assistId];
    for (const [side, s] of [['near', 1], ['far', -1]]) {
      const hip = [0, 0, s * B.hipHalf];
      const knee = v3.add(hip, dn3(j.hip, B.thigh));
      const ankle = v3.add(knee, dn3(j.hip - j.knee, B.shin));
      Object.assign(P, { [`${side}Hip`]: hip, [`${side}Knee`]: knee, [`${side}Ankle`]: ankle });
      const sh = v3.add(P.shoulderC, [0, 0, s * B.shoulderHalf]);
      const el = v3.add(sh, dn3(j.torso + j.shoulder, B.upperArm));
      // The handles are wider than the shoulders: the forearms angle out to them.
      const dz = s * (H.grip - B.shoulderHalf);
      const hand = v3.add(el, v3.add(dn3(j.torso + j.shoulder + j.elbow, Math.sqrt(B.forearm * B.forearm - dz * dz)), [0, 0, dz]));
      Object.assign(P, { [`${side}Shoulder`]: sh, [`${side}Elbow`]: el, [`${side}Hand`]: hand });
    }
    const shift = [H.handle[0] - P.nearHand[0], H.handle[1] - P.nearHand[1], 0];
    for (const k of Object.keys(P)) P[k] = v3.add(P[k], shift);
    for (const [side, s] of [['near', 1], ['far', -1]]) contacts.push({ name: `${side} hand on the handle`, at: P[`${side}Hand`], target: [H.handle[0], H.handle[1], s * H.grip] });
    // The feet hang behind the pad, toes down; they must stay off the floor.
    const tilt = 90 - (j.hip - j.knee) + 90;
    feet = { near: { dir: -1, tilt: Math.max(0, Math.min(90, tilt)) }, far: { dir: -1, tilt: Math.max(0, Math.min(90, tilt)) } };
    for (const side of ['near', 'far']) rests.push({ name: `${side} foot`, at: P[`${side}Ankle`] });
    held.push({ id: assistId, hand: P.nearHand, center: P.nearHand, axis: [0, 0, 1], knees: v3.mul(v3.add(P.nearKnee, P.farKnee), 0.5) });
  } else if (rig === RIGS3D['legs-side-v1']) {
    legs = legsPose(j, guide, P, contacts, held, rests);
    feet = { near: { dir: 1, tilt: legs.tau.near - 90 }, far: { dir: 1, tilt: legs.tau.far - 90 } };
  } else {
    throw new Error('not a shared-figure rig');
  }
  P.neck = v3.add(P.shoulderC, v3.mul(v3.unit(v3.sub(P.shoulderC, P.waistTop || P.hip)), B.neck));
  return { P, contacts, held, j, rests, feet, legs };
}

function project(rig) {
  const cam = LENS || CAMERAS[rig.camera];
  const [ox, oy] = rig.origin;
  // Turned cameras (#317): the world turned about the vertical first.
  if (YAW) return (p) => { const q = yawed(p); return [ox + q[0] + q[2] * cam.kx, oy - q[1] + q[2] * cam.ky]; };
  return (p) => [ox + p[0] + p[2] * cam.kx, oy - p[1] + p[2] * cam.ky];
}

/**
 * The side-front camera (#317): the front rig seen from the figure's near side and
 * front, so a forward hinge lies across the picture instead of toward the camera. Drawing
 * and measuring a guide that names it set YAW (degrees about the vertical) meanwhile.
 */
// "front" (#327) turns the world back the other way so a figure facing the camera is seen
// straight on: knees moving apart and together read evenly on both sides.
const TURNED = { 'side-front-three-quarter': 40, front: -22 };
// body-side-v1 (#305): the side camera turned toward the figure's front, so movements across
// the body (a wide grip, a roll onto one side, arms sweeping out on the floor) show.
// From "front-three-quarter" a standing figure is seen from its front and near side; from
// "above" the side view looks down steeply, so work across the floor (arms sweeping out
// beside a body lying face down) spreads up and down the picture.
// From "front" a figure hanging or standing is seen almost face on, so a shift along a wide
// bar crosses the picture.
export const BODY_CAMERAS = { 'front-three-quarter': { yaw: -40 }, front: { yaw: -72 }, above: { yaw: 0, kx: 0.3, ky: 0.72 } };
const BODY_TURNED = Object.fromEntries(Object.keys(BODY_CAMERAS).map((k) => [k, true]));
// The lens of a body-side-v1 camera with its own depth slant, while drawing or measuring.
let LENS = null;
let YAW = 0;
const yawed = (p) => {
  const c = Math.cos(rad(YAW));
  const s = Math.sin(rad(YAW));
  return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
};
// Depth toward the camera, for drawing order.
const towardCamera = (p) => yawed(p)[2];
const viewOf = (guide, fn) => {
  const prev = YAW;
  const prevLens = LENS;
  const bodyCam = guide && guide.rig === 'body-side-v1' && BODY_CAMERAS[guide.camera];
  YAW = (guide && guide.rig === 'standing-front-v1' && TURNED[guide.camera]) || (bodyCam && bodyCam.yaw) || 0;
  LENS = bodyCam && bodyCam.kx !== undefined ? bodyCam : null;
  try {
    return fn();
  } finally {
    YAW = prev;
    LENS = prevLens;
  }
};

/** A flat bench: padded top, frame and two legs, as a projected box. */
function benchParts(rig, b) {
  const S = project(rig);
  const box = (x0, x1, y0, y1, z0, z1, fill, edge) => {
    const c = (x, y, z) => S([x, y, z]);
    const top = [c(x0, y1, z0), c(x1, y1, z0), c(x1, y1, z1), c(x0, y1, z1)];
    const front = [c(x0, y0, z1), c(x1, y0, z1), c(x1, y1, z1), c(x0, y1, z1)];
    const end = rig.camera === 'side-three-quarter' ? [c(x0, y0, z0), c(x0, y0, z1), c(x0, y1, z1), c(x0, y1, z0)] : [c(x1, y0, z0), c(x1, y0, z1), c(x1, y1, z1), c(x1, y1, z0)];
    const poly = (ps, f) => `<path d="M${ps.map(pt).join(' L')} Z" fill="${f}" stroke="${edge}" stroke-width="1.1" stroke-linejoin="round"/>`;
    return poly(end, fill.side) + poly(front, fill.front) + poly(top, fill.top);
  };
  const pad = { top: '#4a5563', front: '#363f4b', side: '#2f3742' };
  const metal = { top: '#8c96a1', front: '#6d7782', side: '#5b646e' };
  const zc = (b.z[0] + b.z[1]) / 2;
  const legs = [b.x[0] + 14, b.x[1] - 14].map((x) => box(x - 2.5, x + 2.5, 0, b.top - b.pad, zc - 2.5, zc + 2.5, metal, '#454d56')).join('');
  return `<g class="g-bench">${legs}${box(b.x[0], b.x[1], b.top - b.pad, b.top, b.z[0], b.z[1], pad, '#202730')}</g>`;
}

/**
 * A box at any angle: `o` is a corner, `axes` three directions and `size` the length
 * along each. Only the faces turned toward the camera are drawn, so it needs no sorting.
 */
function orientedBox(rig, o, axes, size, fill, edge = '#202730') {
  const S = project(rig);
  const cam = LENS || CAMERAS[rig.camera];
  // Toward the viewer, turned back into the world for a turned camera.
  const v0 = [-cam.kx, cam.ky, 1];
  const view = YAW ? [v0[0] * Math.cos(rad(YAW)) - v0[2] * Math.sin(rad(YAW)), v0[1], v0[0] * Math.sin(rad(YAW)) + v0[2] * Math.cos(rad(YAW))] : v0;
  const [a, b, c] = axes.map((v, k) => v3.mul(v3.unit(v), size[k]));
  const corner = (i, j, k) => v3.add(o, v3.add(v3.mul(a, i), v3.add(v3.mul(b, j), v3.mul(c, k))));
  const faces = [
    [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1], v3.mul(a, -1)], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1], a],
    [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], v3.mul(b, -1)], [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1], b],
    [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], v3.mul(c, -1)], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1], c],
  ];
  return faces.filter((f) => v3.dot(f[4], view) > 1e-9).map((f, k) => {
    const shade = Math.abs(f[4][1]) / (v3.len(f[4]) || 1) > 0.6 ? fill.top : k % 2 ? fill.front : fill.side;
    return `<path d="M${f.slice(0, 4).map((q) => pt(S(corner(...q)))).join(' L')} Z" fill="${shade}" stroke="${edge}" stroke-width="1.1" stroke-linejoin="round"/>`;
  }).join('');
}

/** One Smith rail (s: -1 far, 1 near) at x, with the top of the frame drawn with the far one. */
function smithRail(rig, x, s) {
  const metal = { top: '#8c96a1', front: '#6d7782', side: '#5b646e' };
  const X = [1, 0, 0];
  const Y = [0, 1, 0];
  const Z = [0, 0, 1];
  let out = orientedBox(rig, [x - 2, 0, s * SMITH.z - 2], [X, Y, Z], [4, SMITH.top, 4], metal, '#454d56');
  if (s < 0) out += orientedBox(rig, [x - 3, SMITH.top - 4, -SMITH.z - 3], [X, Y, Z], [6, 4, SMITH.z * 2 + 6], metal, '#454d56');
  return `<g class="g-machine">${out}</g>`;
}

/** The decline bench (#318): the pad along the body, a thigh pad and the ankle rollers. */
function declineBenchGeometry() {
  const a = rad(DECLINE.angle);
  const t = [-Math.cos(a), -Math.sin(a), 0];
  const n = [-Math.sin(a), Math.cos(a), 0];
  const b = DECLINE.back;
  const under = v3.sub(DECLINE.hip, v3.mul(n, 10));
  const o = v3.sub(v3.add(under, v3.mul(t, b.from)), v3.mul(n, b.pad));
  return { t, n, b, o };
}
function declineBenchParts(rig) {
  const { t, n, b, o } = declineBenchGeometry();
  const padFill = { top: '#4a5563', front: '#363f4b', side: '#2f3742' };
  const metal = { top: '#8c96a1', front: '#6d7782', side: '#5b646e' };
  const X = [1, 0, 0];
  const Y = [0, 1, 0];
  const Z = [0, 0, 1];
  const head = v3.add(o, v3.mul(t, b.length * 0.8));
  const foot = v3.add(o, v3.mul(t, 4));
  const r = DECLINE.roller;
  const roller = (z) => `<path d="${disc3d(rig, [r[0], r[1], z], [0, 0, 1], 4.5)}" fill="#4a5563" stroke="#202730" stroke-width="1.1"/>`;
  return `<g class="g-bench">${
    orientedBox(rig, [head[0] - 2.5, 0, -2.5], [X, Y, Z], [5, Math.max(1, head[1]), 5], metal, '#454d56')
  }${orientedBox(rig, [foot[0] - 2.5, 0, -2.5], [X, Y, Z], [5, foot[1], 5], metal, '#454d56')
  }${orientedBox(rig, [foot[0] - 2.5, foot[1] - 4, -2.5], [X, Y, Z], [r[0] - foot[0] + 5, 4, 5], metal, '#454d56')
  }${roller(-10)}${orientedBox(rig, v3.add(o, [0, 0, -b.half]), [t, n, Z], [b.length, b.pad, b.half * 2], padFill)}${roller(10)}</g>`;
}
function declineBenchCorners(rig) {
  const S = project(rig);
  const { t, n, b, o } = declineBenchGeometry();
  const out = [];
  for (const u of [0, b.length]) for (const w of [-b.half, b.half]) out.push(S(v3.add(v3.add(o, v3.mul(t, u)), [0, 0, w])), S(v3.add(v3.add(v3.add(o, v3.mul(t, u)), v3.mul(n, b.pad)), [0, 0, w])), S([o[0] + t[0] * u, 0, w]));
  out.push(S([DECLINE.roller[0] + 5, DECLINE.roller[1] + 5, 14]));
  return out;
}

/** The 30-degree incline bench (#315): seat, back pad along the torso, and its frame. */
function inclineBenchGeometry() {
  const a = rad(INCLINE.angle);
  const t = [-Math.cos(a), Math.sin(a), 0];
  const n = [Math.sin(a), Math.cos(a), 0];
  const st = INCLINE.seat;
  const pad = v3.sub(INCLINE.hip, v3.mul(n, 10)); // where the back meets the pad, at the hips
  const back = INCLINE.back;
  const under = v3.sub(v3.add(pad, v3.mul(t, back.length * 0.55)), v3.mul(n, back.pad));
  return { t, n, st, pad, back, under };
}
function inclineBenchParts(rig) {
  const { t, n, st, pad, back, under } = inclineBenchGeometry();
  const padFill = { top: '#4a5563', front: '#363f4b', side: '#2f3742' };
  const metal = { top: '#8c96a1', front: '#6d7782', side: '#5b646e' };
  const x = [1, 0, 0];
  const y = [0, 1, 0];
  const z = [0, 0, 1];
  return `<g class="g-bench">${
    orientedBox(rig, [under[0] - 2.5, 0, -2.5], [x, y, z], [5, under[1], 5], metal, '#454d56')
  }${orientedBox(rig, [(st.x[0] + st.x[1]) / 2 - 2.5, 0, -2.5], [x, y, z], [5, st.top - st.pad, 5], metal, '#454d56')
  }${orientedBox(rig, [st.x[0], st.top - st.pad, st.z[0]], [x, y, z], [st.x[1] - st.x[0], st.pad, st.z[1] - st.z[0]], padFill)
  }${orientedBox(rig, v3.add(v3.sub(pad, v3.mul(n, back.pad)), [0, 0, -back.half]), [t, n, z], [back.length, back.pad, back.half * 2], padFill)}</g>`;
}
function inclineBenchCorners(rig) {
  const S = project(rig);
  const { t, n, st, pad, back } = inclineBenchGeometry();
  const out = [];
  for (const u of [0, back.length]) for (const w of [-back.half, back.half]) out.push(S(v3.add(v3.add(pad, v3.mul(t, u)), [0, 0, w])), S(v3.add(v3.sub(v3.add(pad, v3.mul(t, u)), v3.mul(n, back.pad)), [0, 0, w])));
  for (const xx of st.x) for (const zz of st.z) out.push(S([xx, 0, zz]), S([xx, st.top, zz]));
  return out;
}

/** The seated bench's supports (#320), placed from the first pose. Layer 'bench'. */
// The incline back pad sits between the arms, so it is drawn on its own layer
// ('pad'), after the far arm and before the body (#367, #373).
function seatParts(rig, guide, layer = 'base') {
  const eq = guide.equipment || [];
  const padFill = { top: '#4a5563', front: '#363f4b', side: '#2f3742' };
  const metal = { top: '#8c96a1', front: '#6d7782', side: '#5b646e' };
  const X = [1, 0, 0];
  const Y = [0, 1, 0];
  const Z = [0, 0, 1];
  if (eq.includes('flat-bench-v1')) return layer === 'base' ? benchParts(rig, guide.rest === 'thighs' ? REST.bench : SEAT.bench) : '';
  if (layer === 'pad' && !eq.includes('incline-bench-v1')) return '';
  const st = SEAT.seat;
  const seat = orientedBox(rig, [(st.x[0] + st.x[1]) / 2 - 2.5, 0, -2.5], [X, Y, Z], [5, st.top - st.pad, 5], metal, '#454d56')
    + orientedBox(rig, [st.x[0], st.top - st.pad, st.z[0]], [X, Y, Z], [st.x[1] - st.x[0], st.pad, st.z[1] - st.z[0]], padFill);
  const first = { ...RIGS3D['seated-bench-v1'].defaults, ...((guide.poses && guide.poses[0] && guide.poses[0].joints) || {}) };
  const pads = seatPads(first);
  let extra = '';
  if (eq.includes('incline-bench-v1')) {
    const { along, normal } = pads.back;
    const o = v3.add(SEAT.hip, v3.mul(normal, 10));
    const strut = v3.add(v3.add(o, v3.mul(along, 40)), v3.mul(normal, 7));
    const strutPart = orientedBox(rig, [strut[0] - 2.5, 0, -2.5], [X, Y, Z], [5, Math.max(1, strut[1]), 5], metal, '#454d56');
    if (layer === 'pad') return `<g class="g-bench">${orientedBox(rig, v3.add(o, [0, 0, -13]), [along, normal, Z], [76, 7, 26], padFill)}</g>`;
    extra = strutPart;
  }
  if (eq.includes('preacher-bench-v1') || eq.some((e) => ARM_MACHINES.includes(e))) {
    const { surface, along, under } = pads.preacher;
    // From the armpit to just past the elbow, under the upper arms.
    const o = v3.add(surface, v3.mul(along, PREACHER.start));
    const end = v3.add(v3.add(o, v3.mul(along, PREACHER.length)), v3.mul(under, PREACHER.pad));
    extra = orientedBox(rig, [end[0] - 2.5, 0, -2.5], [X, Y, Z], [5, Math.max(1, end[1]), 5], metal, '#454d56')
      + orientedBox(rig, v3.add(o, [0, 0, -22]), [along, under, Z], [PREACHER.length, PREACHER.pad, 44], padFill);
  }
  return `<g class="g-bench">${seat}${extra}</g>`;
}
function seatCorners(rig, guide) {
  const S = project(rig);
  const eq = guide.equipment || [];
  // Wrist curls (#322) sit on a short bench, so the figure fills the frame.
  if (eq.includes('flat-bench-v1') && guide.rest === 'thighs') return benchCorners(rig, REST.bench);
  if (eq.includes('flat-bench-v1')) return benchCorners(rig, SEAT.bench);
  const out = [];
  const st = SEAT.seat;
  for (const x of st.x) for (const z of st.z) out.push(S([x, 0, z]), S([x, st.top, z]));
  const first = { ...RIGS3D['seated-bench-v1'].defaults, ...((guide.poses && guide.poses[0] && guide.poses[0].joints) || {}) };
  const pads = seatPads(first);
  if (eq.includes('incline-bench-v1')) {
    const o = v3.add(SEAT.hip, v3.mul(pads.back.normal, 10));
    for (const u of [0, 76]) for (const w of [0, 7]) for (const z of [-13, 13]) out.push(S(v3.add(v3.add(o, v3.add(v3.mul(pads.back.along, u), v3.mul(pads.back.normal, w))), [0, 0, z])));
  }
  if (eq.includes('preacher-bench-v1') || eq.some((e) => ARM_MACHINES.includes(e))) {
    const o = v3.add(pads.preacher.surface, v3.mul(pads.preacher.along, PREACHER.start));
    for (const u of [0, PREACHER.length]) for (const w of [0, PREACHER.pad]) for (const z of [-22, 22]) out.push(S(v3.add(v3.add(o, v3.add(v3.mul(pads.preacher.along, u), v3.mul(pads.preacher.under, w))), [0, 0, z])));
    const end = v3.add(v3.add(o, v3.mul(pads.preacher.along, PREACHER.length)), v3.mul(pads.preacher.under, PREACHER.pad));
    out.push(S([end[0], 0, 0]));
  }
  return out;
}

/** Fixed parts placed from the first pose on the standing rig (#319): Smith rails, chest pad. */
function groundedFixtures(rig, guide) {
  const eq = guide.equipment || [];
  const first = guide.poses && guide.poses[0] && guide.poses[0].joints;
  if (!first || !['smith-v1', 'incline-bench-v1', 'step-box-v1', 'flat-bench-v1'].some((e) => eq.includes(e))) return null;
  const base = pose3d(rig, first, { ...guide, equipment: eq.filter((e) => e !== 'smith-v1' && e !== 'incline-bench-v1') });
  const bar0 = base.held.find((h) => h.id === 'barbell-v1' || h.id === 'barbell-back-v1');
  const all = guide.poses.map((p) => ({ ...rig.defaults, ...p.joints }));
  // The step box sits under the near foot where it steps highest; the bench under the
  // rear foot where the first pose puts it (#324).
  const top = all.reduce((a, b) => (b.lift > a.lift ? b : a), all[0]);
  const j0 = { ...rig.defaults, ...first };
  return {
    railX: eq.includes('smith-v1') && bar0 ? bar0.center[0] : null,
    pad: eq.includes('incline-bench-v1') ? { ...chestPad(base.P, { ...rig.defaults, ...first }), hip: base.P.hip } : null,
    box: eq.includes('step-box-v1') && top.lift > 0 ? { x: top.front, top: top.lift } : null,
    bench: eq.includes('flat-bench-v1') && guide.stance === 'split' ? { x: j0.back, top: j0.rearLift } : null,
  };
}
// press: how far a Smith bench press rises from the chest (#318).
const SMITH = { z: 52, top: 206, press: 43 };
function groundedFixtureParts(rig, guide) {
  const fx = groundedFixtures(rig, guide);
  if (!fx) return '';
  const metal = { top: '#8c96a1', front: '#6d7782', side: '#5b646e' };
  const padFill = { top: '#4a5563', front: '#363f4b', side: '#2f3742' };
  const X = [1, 0, 0];
  const Y = [0, 1, 0];
  const Z = [0, 0, 1];
  let out = '';
  if (fx.railX !== null) {
    // Two upright rails at the ends of the bar, and the frame across the top.
    for (const z of [-SMITH.z, SMITH.z]) out += orientedBox(rig, [fx.railX - 2, 0, z - 2], [X, Y, Z], [4, SMITH.top, 4], metal, '#454d56');
    out += orientedBox(rig, [fx.railX - 3, SMITH.top - 4, -SMITH.z - 3], [X, Y, Z], [6, 4, SMITH.z * 2 + 6], metal, '#454d56');
  }
  if (fx.pad) {
    const { along, front, origin } = fx.pad;
    const o = v3.add(v3.add(origin, v3.mul(along, 6)), [0, 0, -14]);
    const low = v3.add(v3.add(origin, v3.mul(along, 20)), v3.mul(front, 8));
    out += orientedBox(rig, [low[0] - 2.5, 0, -2.5], [X, Y, Z], [5, Math.max(1, low[1]), 5], metal, '#454d56');
    out += orientedBox(rig, [low[0] - 16, 0, -12], [X, Y, Z], [32, 4, 24], metal, '#454d56');
    out += orientedBox(rig, o, [along, front, Z], [56, 8, 28], padFill);
  }
  if (fx.box) {
    const b = SPLIT.box;
    out += orientedBox(rig, [fx.box.x - b.back, 0, -b.half], [X, Y, Z], [b.back + b.front, fx.box.top, b.half * 2], padFill);
  }
  if (fx.bench) {
    const b = SPLIT.bench;
    const x0 = fx.bench.x - b.back;
    for (const x of [x0 + 4, fx.bench.x + b.front - 8]) out += orientedBox(rig, [x, 0, -3], [X, Y, Z], [4, fx.bench.top - 6, 6], metal, '#454d56');
    out += orientedBox(rig, [x0, fx.bench.top - 6, -b.half], [X, Y, Z], [b.back + b.front, 6, b.half * 2], padFill);
  }
  return `<g class="g-bench">${out}</g>`;
}
function groundedFixtureCorners(rig, guide) {
  const fx = groundedFixtures(rig, guide);
  if (!fx) return [];
  const S = project(rig);
  const out = [];
  if (fx.railX !== null) for (const z of [-SMITH.z - 3, SMITH.z + 3]) out.push(S([fx.railX, 0, z]), S([fx.railX, SMITH.top, z]));
  if (fx.pad) {
    const { along, front, origin } = fx.pad;
    for (const u of [6, 62]) for (const w of [0, 8]) for (const z of [-14, 14]) out.push(S(v3.add(v3.add(v3.add(origin, v3.mul(along, u)), v3.mul(front, w)), [0, 0, z])));
    const low = v3.add(v3.add(origin, v3.mul(along, 20)), v3.mul(front, 8));
    out.push(S([low[0] - 16, 0, -12]), S([low[0] + 16, 0, 12]));
  }
  for (const [f, b] of [[fx.box, SPLIT.box], [fx.bench, SPLIT.bench]]) {
    if (f) for (const x of [f.x - b.back, f.x + b.front]) for (const y of [0, f.top]) for (const z of [-b.half, b.half]) out.push(S([x, y, z]));
  }
  return out;
}

// The low cable behind a pull-through (#326): a column and pulley at the floor.
const CABLE_LOW = { x: -72, pulley: [-66, 14, 0], top: 90 };
function cableLowParts(rig, layer, h) {
  const S = project(rig);
  const metal = { top: '#8c96a1', front: '#6d7782', side: '#5b646e' };
  if (layer === 'back') return `<g class="g-machine">${orientedBox(rig, [CABLE_LOW.x - 8, 0, -8], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [10, CABLE_LOW.top, 16], metal, '#454d56')}<path d="${disc3d(rig, CABLE_LOW.pulley, [0, 0, 1], 5)}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1"/></g>`;
  // The cable from the pulley to the rope in the hands, between the legs.
  const a = S(CABLE_LOW.pulley);
  const b = S(h.hand);
  return `<g class="g-cable"><line x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(b[0])}" y2="${r1(b[1])}" stroke="${C.metalEdge}" stroke-width="1.4"/><circle cx="${r1(b[0])}" cy="${r1(b[1])}" r="2.6" fill="${C.handle}"/></g>`;
}

// The high cable or band in front (#323): set over the first pose's hands, a little
// ahead of them, so the cable runs nearly straight down to the hands.
const CABLE_HIGH = { ahead: 16, top: 196, column: 10, lowX: 40, lowSplitX: 96, reach: 5, crunch: 26 };
// A cable or band at waist or chest height (#321): level with the first pose's hands,
// well ahead of them.
const CABLE_MID = { ahead: 56 };
const FRONT_CABLE_IDS = ['cable-high-v1', 'band-high-v1', 'cable-low-front-v1', 'band-floor-v1', 'cable-mid-v1', 'band-mid-v1'];
function cableHighAnchor(rig, guide) {
  const eq = guide.equipment || [];
  // Low pulley ahead of the toes; a band stood on under the middle of the feet (#322).
  // In a split stance (#321) the low pulley stands further out, clear of the front foot.
  if (eq.includes('cable-low-front-v1')) return [guide.stance === 'split' ? CABLE_HIGH.lowSplitX : CABLE_HIGH.lowX, 12, 0];
  if (eq.includes('band-floor-v1')) return [8, 2, 0];
  if (eq.includes('cable-mid-v1') || eq.includes('band-mid-v1')) {
    const first = guide.poses && guide.poses[0] && guide.poses[0].joints;
    const h = first && pose3d(rig, first, guide).held.find((x) => FRONT_CABLE_IDS.includes(x.id));
    return h ? [h.hand[0] + CABLE_MID.ahead, h.hand[1], 0] : [90, 100, 0];
  }
  // A cable crunch (#327) kneels clear of the column: the pulley stands ahead of the head's
  // furthest point through the curl.
  if ((guide.poses || []).some((p) => p.joints && p.joints.crunch)) {
    const x = Math.max(...guide.poses.map((p) => pose3d(rig, { ...rig.defaults, ...p.joints }, guide).P.neck[0]));
    return [x + CABLE_HIGH.crunch, CABLE_HIGH.top, 0];
  }
  // Ahead of the hands in the first pose, or of their furthest point if a later pose
  // reaches well beyond it (the kneeling band pulldown, #321).
  const xs = (guide.poses || []).map((p) => p.joints && pose3d(rig, p.joints, guide).held.find((x) => FRONT_CABLE_IDS.includes(x.id))).filter(Boolean).map((h) => h.hand[0]);
  const x = (!xs.length ? 30 : Math.max(...xs) - xs[0] > CABLE_HIGH.reach ? Math.max(...xs) : xs[0]) + CABLE_HIGH.ahead;
  return [x, CABLE_HIGH.top, 0];
}
function cableHighParts(rig, guide, layer, h) {
  const S = project(rig);
  const metal = { top: '#8c96a1', front: '#6d7782', side: '#5b646e' };
  const a3 = cableHighAnchor(rig, guide);
  const band = (guide.equipment || []).some((e) => e === 'band-high-v1' || e === 'band-floor-v1' || e === 'band-mid-v1');
  if (layer === 'back') {
    if ((guide.equipment || []).includes('band-floor-v1')) return '';
    if ((guide.equipment || []).includes('cable-low-front-v1')) {
      // A low cable column ahead, its pulley near the floor.
      return `<g class="g-machine">${orientedBox(rig, [a3[0] + 4, 0, -8], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [CABLE_HIGH.column, 110, 16], metal, '#454d56')}<path d="${disc3d(rig, a3, [0, 0, 1], 5)}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1"/></g>`;
    }
    // A cable column, or a post with a hook for the band.
    const x0 = a3[0] + (band ? 2 : 4);
    const col = band
      ? orientedBox(rig, [x0, 0, -3], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [6, CABLE_HIGH.top + 8, 6], metal, '#454d56')
      : orientedBox(rig, [x0, 0, -8], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [CABLE_HIGH.column, CABLE_HIGH.top + 8, 16], metal, '#454d56') + `<path d="${disc3d(rig, a3, [0, 0, 1], 5)}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1"/>`;
    return `<g class="g-machine">${col}</g>`;
  }
  const a = S(a3);
  // The cable (or band) comes down to a knot just above the hands, then a rope to each
  // hand, or a short bar through both.
  // A band held at a grip width: one strand from the anchor to each hand.
  if (band && h.bar) {
    let out = '';
    for (const side of ['far', 'near']) {
      const p = S(h[side]);
      out += `<line x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(p[0])}" y2="${r1(p[1])}" stroke="${C.band}" stroke-width="3" stroke-linecap="round"/>`;
    }
    return `<g class="g-cable">${out}</g>`;
  }
  const knot3 = h.bar || h.single ? h.hand : v3.add(h.hand, v3.mul(v3.unit(v3.sub(a3, h.hand)), 7));
  const k = S(knot3);
  const line = band
    ? `<line x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(k[0])}" y2="${r1(k[1])}" stroke="${C.band}" stroke-width="3" stroke-linecap="round"/>`
    : `<line x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(k[0])}" y2="${r1(k[1])}" stroke="${C.metalEdge}" stroke-width="1.4"/>`;
  let grip = '';
  if (h.single) {
    grip = `<circle cx="${r1(k[0])}" cy="${r1(k[1])}" r="3" fill="${C.handle}"/>`;
  } else if (h.bar) {
    const e1 = S(v3.add(h.hand, [0, 0, h.bar + 9]));
    const e2 = S(v3.add(h.hand, [0, 0, -h.bar - 9]));
    grip = `<line x1="${r1(e1[0])}" y1="${r1(e1[1])}" x2="${r1(e2[0])}" y2="${r1(e2[1])}" stroke="${C.handle}" stroke-width="3.2" stroke-linecap="round"/>`;
  } else {
    for (const side of ['near', 'far']) {
      const p = S(h[side]);
      grip += `<line x1="${r1(k[0])}" y1="${r1(k[1])}" x2="${r1(p[0])}" y2="${r1(p[1])}" stroke="${band ? C.band : C.handle}" stroke-width="${band ? 3 : 2.6}" stroke-linecap="round"/>`;
    }
  }
  return `<g class="g-cable">${line}${grip}</g>`;
}

/** The back extension machine (#326): a pad on a lever behind the upper back, and a shin roller. */
function backExtensionParts(rig, P) {
  const S = project(rig);
  const metal = { top: '#8c96a1', front: '#6d7782', side: '#5b646e' };
  const padFill = { top: '#4a5563', front: '#363f4b', side: '#2f3742' };
  const along = v3.unit(v3.sub(P.shoulderC, P.hip));
  const behind = [-along[1], along[0], 0];
  const pivot = v3.add(P.hip, [-16, -10, 0]);
  const padMid = v3.add(P.hip, v3.add(v3.mul(along, 40), v3.mul(behind, 18)));
  const lever = `<line x1="${r1(S(pivot)[0])}" y1="${r1(S(pivot)[1])}" x2="${r1(S(padMid)[0])}" y2="${r1(S(padMid)[1])}" stroke="#6d7782" stroke-width="4" stroke-linecap="round"/>`;
  const pad = orientedBox(rig, v3.add(v3.add(P.hip, v3.add(v3.mul(along, 30), v3.mul(behind, 10))), [0, 0, -14]), [along, behind, [0, 0, 1]], [22, 8, 28], padFill);
  const roller = v3.add(P.nearAnkle, [7, 11, 0]);
  const post = orientedBox(rig, [pivot[0] - 3, 0, -3], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [6, Math.max(1, pivot[1]), 6], metal, '#454d56');
  const rollerPost = orientedBox(rig, [roller[0] - 2, 0, -2], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [4, Math.max(1, roller[1]), 4], metal, '#454d56');
  const rollerPad = `<path d="${disc3d(rig, [roller[0], roller[1], 14], [0, 0, 1], 5)}" fill="#4a5563" stroke="#202730" stroke-width="1.1"/>`;
  return `<g class="g-machine">${post}${rollerPost}${lever}${pad}${rollerPad}</g>`;
}

/**
 * The ab crunch machine (#327): a weight stack and upright behind the seat, a lever from a
 * pivot beside the back to pads on the upper chest and handles at the hands, so the pads
 * ride with the chest as the spine rounds; rollers over the ankles.
 */
function abCrunch(P) {
  const top = P.waistTop || P.hip;
  const along = v3.unit(v3.sub(P.shoulderC, top));
  const front = [along[1], -along[0], 0];
  return { along, front, pivot: v3.add(P.hip, AB_CRUNCH.pivot), pad: v3.add(P.shoulderC, v3.add(v3.mul(along, -10), v3.mul(front, 12))), roller: v3.add(P.nearAnkle, [5, 9, 0]) };
}
const AB_CRUNCH = { pivot: [-12, 40, 0], stack: { x: -58, w: 18, h: 120 } };
function abCrunchParts(rig, P, layer = 'base') {
  const S = project(rig);
  const metal = { top: '#8c96a1', front: '#6d7782', side: '#5b646e' };
  const padFill = { top: '#4a5563', front: '#363f4b', side: '#2f3742' };
  const a = abCrunch(P);
  const line = (p, q, w, col) => `<line x1="${r1(S(p)[0])}" y1="${r1(S(p)[1])}" x2="${r1(S(q)[0])}" y2="${r1(S(q)[1])}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
  const st = AB_CRUNCH.stack;
  const stack = orientedBox(rig, [st.x, 0, -10], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [st.w, st.h, 20], metal, '#454d56');
  const post = orientedBox(rig, [a.pivot[0] - 3, 0, -3], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [6, a.pivot[1], 6], metal, '#454d56');
  const pad = orientedBox(rig, v3.add(v3.add(a.pad, v3.mul(a.along, -9)), [0, 0, -16]), [a.along, a.front, [0, 0, 1]], [18, 6, 32], padFill);
  const near = (p) => v3.add(p, [0, 0, 20]);
  const lever = line(near(a.pivot), near(v3.add(a.pad, v3.mul(a.front, 3))), 4, '#6d7782') + line(near(v3.add(a.pad, v3.mul(a.front, 3))), near(P.nearHand), 3, '#6d7782');
  const pivot = `<path d="${disc3d(rig, near(a.pivot), [0, 0, 1], 4)}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1"/>`;
  const roller = `<path d="${disc3d(rig, [a.roller[0], a.roller[1], 14], [0, 0, 1], 5)}" fill="#4a5563" stroke="#202730" stroke-width="1.1"/>`;
  const rollerPost = orientedBox(rig, [a.roller[0] - 2, 0, -2], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [4, Math.max(1, a.roller[1]), 4], metal, '#454d56');
  // The near lever, pivot and roller end are in front of the body; the rest behind it.
  return layer === 'front' ? `<g class="g-machine">${lever}${pivot}${roller}</g>` : `<g class="g-machine">${stack}${post}${rollerPost}${pad}</g>`;
}

/** A dumbbell anywhere in 3D: two plates square to the handle, projected. */
function dumbbell3d(rig, center, axis, { half = 10, plate = 8.5, grip = '' } = {}) {
  const S = project(rig);
  const a = v3.unit(axis);
  const helper = Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = v3.unit(v3.cross(a, helper));
  const w = v3.cross(a, u);
  const disc = (c, r) => smooth(Array.from({ length: 12 }, (_, k) => {
    const t = (k / 12) * Math.PI * 2;
    return S(v3.add(c, v3.add(v3.mul(u, Math.cos(t) * r), v3.mul(w, Math.sin(t) * r))));
  }));
  const ends = [v3.add(center, v3.mul(a, half)), v3.add(center, v3.mul(a, -half))].sort((p, q) => towardCamera(p) - towardCamera(q));
  const ps = ends.map((e) => [v3.add(e, v3.mul(a, Math.sign(v3.dot(v3.sub(e, center), a)) * 2.2)), e]);
  const handle = `<line class="g-handle" x1="${r1(S(ends[0])[0])}" y1="${r1(S(ends[0])[1])}" x2="${r1(S(ends[1])[0])}" y2="${r1(S(ends[1])[1])}" stroke="${C.handle}" stroke-width="3.5" stroke-linecap="round"/>`;
  const plateAt = ([outer, inner]) => `<path class="g-metal" d="${disc(outer, plate)}" fill="${C.metalDark}" stroke="${C.metalEdge}" stroke-width="1"/><path class="g-metal" d="${disc(inner, plate)}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1.2"/><path d="${disc(inner, plate - 2.6)}" fill="none" stroke="${C.metalDark}" stroke-width="0.8"/>`;
  return `<g class="g-dumbbell">${plateAt(ps[0])}${handle}${grip}${plateAt(ps[1])}</g>`;
}

/**
 * The curl machine's lever (#322): side -1 is the far lever and cam behind the figure,
 * 1 the near lever in front of it, 0 the handle across between the hands.
 */
function curlMachineParts(rig, h, side) {
  const S = project(rig);
  const line = (a, b, w, col) => `<line x1="${r1(S(a)[0])}" y1="${r1(S(a)[1])}" x2="${r1(S(b)[0])}" y2="${r1(S(b)[1])}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
  if (side === 0) return `<g class="g-machine">${line(v3.add(h.center, [0, 0, -CURL_MACHINE.half]), v3.add(h.center, [0, 0, CURL_MACHINE.half]), 3.5, C.handle)}</g>`;
  const z = side * CURL_MACHINE.lever;
  const pivot = v3.add(h.pivot, [0, 0, z]);
  const end = v3.add(h.center, [0, 0, z]);
  const cam = side < 0 ? `<path class="g-metal" d="${disc3d(rig, pivot, [0, 0, 1], CURL_MACHINE.cam)}" fill="${C.metalDark}" stroke="${C.metalEdge}" stroke-width="1.1"/>` : '';
  return `<g class="g-machine">${cam}${line(pivot, end, side < 0 ? 4.5 : 3, side < 0 ? '#6d7782' : '#8c96a1')}<circle cx="${r1(S(pivot)[0])}" cy="${r1(S(pivot)[1])}" r="${side < 0 ? 3 : 2.2}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1"/>${line(end, v3.add(h.center, [0, 0, side * CURL_MACHINE.half]), 3, C.handle)}</g>`;
}
// Curl machine levers sit just outside the arms; the handle spans between them.
const CURL_MACHINE = { lever: 22, half: 22, cam: 7 };

/** A disc square to `axis` at `c`, projected (plates, pulleys). */
function disc3d(rig, c, axis, r) {
  const S = project(rig);
  const a = v3.unit(axis);
  const helper = Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = v3.unit(v3.cross(a, helper));
  const w = v3.cross(a, u);
  return smooth(Array.from({ length: 16 }, (_, k) => {
    const t = (k / 16) * Math.PI * 2;
    return S(v3.add(c, v3.add(v3.mul(u, Math.cos(t) * r), v3.mul(w, Math.sin(t) * r))));
  }));
}

/**
 * One half of a barbell (the far half, -z, or the near half, +z), so the figure can be
 * drawn between them: bar, collar and a bumper plate.
 */
// The EZ bar's bends (#320): the bar steps back and forward between the hands' places,
// as [distance from the middle, offset front to back]. Both grips (9 and 15) sit on the line.
const EZ_PROFILE = [[0, -3], [6, -3], [12, 3], [18, -3]];
const ezOffset = (d) => {
  for (let i = 1; i < EZ_PROFILE.length; i++) {
    const [d0, o0] = EZ_PROFILE[i - 1];
    const [d1, o1] = EZ_PROFILE[i];
    if (d <= d1) return o0 + ((o1 - o0) * (d - d0)) / (d1 - d0);
  }
  return EZ_PROFILE[EZ_PROFILE.length - 1][1];
};
function barbellHalf(rig, center, half, { from = null, to = null, ez = false } = {}) {
  const S = project(rig);
  const z = (d) => v3.add(center, [ez ? ezOffset(d) : 0, 0, half * d]);
  if (ez) {
    // The bent bar as a polyline through its bends, then the usual collar and plates.
    const poly = (a, b) => {
      const ds = [a, ...EZ_PROFILE.map(([d]) => d).filter((d) => d > a && d < b), b];
      return `<polyline points="${ds.map((d) => pt(S(z(d)))).join(' ')}" fill="none" stroke="${C.handle}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`;
    };
    if (to !== null) return `<g class="g-barbell">${poly(0, to)}</g>`;
    const plate = (d, fill) => `<path class="g-metal" d="${disc3d(rig, z(d), [0, 0, 1], BAR.plate)}" fill="${fill}" stroke="${C.metalEdge}" stroke-width="1.1"/>`;
    const plates = half > 0 ? plate(BAR.plateIn, C.metalDark) + plate(BAR.plateOut, C.metal) : plate(BAR.plateOut, C.metalDark) + plate(BAR.plateIn, C.metal);
    const sleeve = `<line x1="${r1(S(z(BAR.plateIn - 2))[0])}" y1="${r1(S(z(BAR.plateIn - 2))[1])}" x2="${r1(S(z(BAR.half))[0])}" y2="${r1(S(z(BAR.half))[1])}" stroke="${C.metalEdge}" stroke-width="4.6" stroke-linecap="round"/>`;
    return half > 0 ? `<g class="g-barbell g-ez">${poly(from ?? 0, BAR.plateIn)}${plates}${sleeve}</g>` : `<g class="g-barbell g-ez">${sleeve}${plates}${poly(0, BAR.plateIn)}</g>`;
  }
  const line = (a, b, w, col) => `<line x1="${r1(S(a)[0])}" y1="${r1(S(a)[1])}" x2="${r1(S(b)[0])}" y2="${r1(S(b)[1])}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
  const plate = (d, fill) => `<path class="g-metal" d="${disc3d(rig, z(d), [0, 0, 1], BAR.plate)}" fill="${fill}" stroke="${C.metalEdge}" stroke-width="1.1"/>`;
  const face = `<path d="${disc3d(rig, z(half > 0 ? BAR.plateOut : BAR.plateIn), [0, 0, 1], BAR.plate - 6)}" fill="none" stroke="${C.metalDark}" stroke-width="0.9"/><path d="${disc3d(rig, z(half > 0 ? BAR.plateOut : BAR.plateIn), [0, 0, 1], 3)}" fill="${C.handle}"/>`;
  const plates = half > 0
    ? plate(BAR.plateIn, C.metalDark) + plate(BAR.plateOut, C.metal) + face
    : plate(BAR.plateOut, C.metalDark) + plate(BAR.plateIn, C.metal) + face;
  // `to`: only the bar from the middle to there (inside the hand). `from`: the bar from
  // there outwards, with the collar and plates.
  if (to !== null) return `<g class="g-barbell">${line(z(0), z(to), 3.2, C.handle)}</g>`;
  const bar = line(z(from ?? 0), z(BAR.plateIn), 3.2, C.handle);
  const sleeve = line(z(BAR.plateIn - 2), z(BAR.half), 4.6, C.metalEdge);
  return half > 0 ? `<g class="g-barbell">${bar}${plates}${sleeve}</g>` : `<g class="g-barbell">${sleeve}${plates}${bar}</g>`;
}

/** A cable machine around the seated figure: frame, seat, pads, pulley and cable. */
function machineParts(rig, id, P, layer) {
  if (SEATED[id].press) return pressParts(rig, id, P, layer);
  const S = project(rig);
  const M = SEATED[id];
  const box = (x0, x1, y0, y1, z0, z1, fill) => {
    const c = (x, y, z) => S([x, y, z]);
    const poly = (ps, f) => `<path d="M${ps.map(pt).join(' L')} Z" fill="${f}" stroke="#202730" stroke-width="1.1" stroke-linejoin="round"/>`;
    return poly([c(x1, y0, z0), c(x1, y0, z1), c(x1, y1, z1), c(x1, y1, z0)], fill[2]) + poly([c(x0, y0, z1), c(x1, y0, z1), c(x1, y1, z1), c(x0, y1, z1)], fill[1]) + poly([c(x0, y1, z0), c(x1, y1, z0), c(x1, y1, z1), c(x0, y1, z1)], fill[0]);
  };
  const pad = ['#4a5563', '#363f4b', '#2f3742'];
  const steel = ['#6d7782', '#59626c', '#4b535c'];
  const line = (a, b, w, col) => `<line x1="${r1(S(a)[0])}" y1="${r1(S(a)[1])}" x2="${r1(S(b)[0])}" y2="${r1(S(b)[1])}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
  const st = SEATED.seat;
  if (layer === 'back') {
    const post = id === 'lat-pulldown-v1'
      // Pulldown: the frame and weight stack stand in front, facing the lifter (#301).
      ? box(70, 78, 0, 206, -4, 4, steel) + box(M.pulley[0] - 6, 78, 198, 206, -4, 4, steel) + box(78, 92, 0, 120, -10, 10, steel)
        + box(P.nearKnee[0] - 8, P.nearKnee[0] - 5, 0, P.nearKnee[1] + 6, -2, 2, steel)
      : box(M.pulley[0] - 4, M.pulley[0] + 6, 0, 80, -6, 6, steel) + box(st.x[0], M.pulley[0], 0, 6, -6, 6, steel) + box(M.feet.near[0] + 2, M.feet.near[0] + 8, 0, 40, -16, 16, steel);
    return `<g class="g-machine">${post}${box(-6, 6, 0, st.top - st.pad, -4, 4, steel)}${box(st.x[0], st.x[1], st.top - st.pad, st.top, st.z[0], st.z[1], pad)}</g>`;
  }
  if (layer === 'pad') {
    if (id !== 'lat-pulldown-v1') return '';
    const k = P.nearKnee;
    return `<g class="g-machine">${box(k[0] - 12, k[0] - 2, k[1] + 6, k[1] + 13, -18, 18, pad)}</g>`;
  }
  // The cable and the handle, in front of the figure.
  const h = P.handle;
  const cable = line(h, [M.pulley[0], M.pulley[1], 0], 1.4, C.metalEdge);
  const wheel = `<path d="${disc3d(rig, [M.pulley[0], M.pulley[1], 0], [0, 0, 1], 6)}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1"/>`;
  const kind = P.handleKind || 'bar';
  const G = P.grip ?? M.grip;
  const handle = id === 'lat-pulldown-v1' && kind === 'single'
    // One D handle in the near hand (#321).
    ? line(v3.add(h, [0, 5, 0]), v3.add(h, [0, -4, 0]), 3.2, C.handle)
    : id === 'lat-pulldown-v1' && kind === 'v'
    // The close-grip V handle: two short arms down from the cable to the hands.
    ? line(v3.add(h, [0, 7, 0]), v3.add(h, [-1, 0, -G - 2]), 3, C.handle) + line(v3.add(h, [0, 7, 0]), v3.add(h, [-1, 0, G + 2]), 3, C.handle)
    : id === 'lat-pulldown-v1'
    ? line(v3.add(h, [-2, -3, -G - 10]), v3.add(h, [0, 0, -G + 4]), 3.2, C.handle) + line(v3.add(h, [0, 0, -G + 4]), v3.add(h, [0, 0, G - 4]), 3.2, C.handle) + line(v3.add(h, [0, 0, G - 4]), v3.add(h, [-2, -3, G + 10]), 3.2, C.handle)
    : line(v3.add(h, [6, 0, 0]), v3.add(h, [-2, 0, -G - 2]), 3, C.handle) + line(v3.add(h, [6, 0, 0]), v3.add(h, [-2, 0, G + 2]), 3, C.handle);
  return `<g class="g-cable">${cable}${wheel}${handle}</g>`;
}

/**
 * A seated pressing machine (#318): seat, back pad set along the first pose's torso, the
 * frame, and a lever per hand from the pivot to its handle. A stack machine has a
 * weight stack behind the seat; a plate-loaded one carries plates on each lever.
 */
function pressParts(rig, id, P, layer) {
  const M = SEATED[id];
  const S = project(rig);
  const X = [1, 0, 0];
  const Y = [0, 1, 0];
  const Z = [0, 0, 1];
  const padFill = { top: '#4a5563', front: '#363f4b', side: '#2f3742' };
  const metal = { top: '#8c96a1', front: '#6d7782', side: '#5b646e' };
  const { pivot } = leverOf(M);
  const h = P.handle;
  const line = (a, b, w, col) => `<line x1="${r1(S(a)[0])}" y1="${r1(S(a)[1])}" x2="${r1(S(b)[0])}" y2="${r1(S(b)[1])}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
  const lever = (s) => {
    const z = s * (M.grip + 3);
    const piv = [pivot[0], pivot[1], z];
    const hand = [h[0], h[1], z];
    const dir = v3.unit(v3.sub(hand, piv));
    // Plates ride a horn on the lever, near the pivot.
    const horn = v3.add(piv, v3.mul(v3.sub(hand, piv), 0.3));
    const plates = M.press === 'plates' ? `<path d="${disc3d(rig, v3.add(horn, [0, 0, s * 5]), [0, 0, 1], 13)}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1.1"/>` : '';
    const grip = line(v3.add(hand, [0, 0, -s * 5]), v3.add(hand, [0, 0, s * 4]), 4, C.handle);
    const arm = line(piv, v3.sub(hand, v3.mul(dir, 2)), 5, '#59626c') + line(piv, v3.sub(hand, v3.mul(dir, 2)), 2.4, '#8c96a1');
    return s < 0 ? plates + arm + grip : arm + plates + grip;
  };
  if (layer === 'back') {
    const st = SEATED.seat;
    const along = v3.unit(v3.sub(P.shoulderC, P.hip));
    const behind = [-along[1], along[0], 0].map((v) => -v);
    const padBase = v3.add(v3.add(P.hip, v3.mul(behind, 10)), v3.mul(along, 4));
    // A chest pad (rows, #321) stands in front of the chest instead of behind the back.
    const front = behind;
    const chest = M.pad === 'chest';
    const padAt = v3.add(v3.add(P.hip, v3.mul(along, 24)), v3.mul(front, PAD_OUT));
    const backPad = chest
      ? orientedBox(rig, v3.add(padAt, [0, 0, -13]), [along, front, Z], [28, 7, 26], padFill)
      : orientedBox(rig, v3.add(padBase, [0, 0, -13]), [along, behind, Z], [56, 8, 26], padFill);
    // The chest pad's arm runs forward to the machine's upright; a back pad has a post.
    const armY = padAt[1] + 12;
    const post = chest
      ? orientedBox(rig, [padAt[0] + 6, armY - 3, -3], [X, Y, Z], [pivot[0] - padAt[0] - 6, 6, 6], metal, '#454d56')
      : orientedBox(rig, [padBase[0] + behind[0] * 8 - 3, 0, -3], [X, Y, Z], [6, padBase[1] + 30, 6], metal, '#454d56');
    // A post from the floor up to the pivot, and the axle across the machine there.
    const frame = orientedBox(rig, [pivot[0] - 3, 0, -M.grip - 9], [X, Y, Z], [6, Math.max(4, pivot[1] + 4), 6], metal, '#454d56')
      + orientedBox(rig, [pivot[0] - 4, pivot[1] - 4, -M.grip - 9], [X, Y, Z], [8, 8, 2 * M.grip + 18], metal, '#454d56');
    const stack = M.press !== 'stack' ? '' : chest ? orientedBox(rig, [pivot[0] + 6, 0, -12], [X, Y, Z], [22, 150, 24], metal, '#454d56') : orientedBox(rig, [padBase[0] - 40, 0, -12], [X, Y, Z], [22, 150, 24], metal, '#454d56');
    const seat = orientedBox(rig, [-6, 0, -4], [X, Y, Z], [12, st.top - st.pad, 8], metal, '#454d56') + orientedBox(rig, [st.x[0], st.top - st.pad, st.z[0]], [X, Y, Z], [st.x[1] - st.x[0], st.pad, st.z[1] - st.z[0]], padFill);
    return `<g class="g-machine">${stack}${frame}${post}${seat}${backPad}${lever(-1)}</g>`;
  }
  if (layer === 'front') return `<g class="g-machine">${lever(1)}</g>`;
  return '';
}

/** The assisted dip machine (#318): frame and handles, and the knee pad on its lever. */
function assistDipParts(rig, h, layer) {
  const A = ASSIST[h.id];
  const X = [1, 0, 0];
  const Y = [0, 1, 0];
  const Z = [0, 0, 1];
  const padFill = { top: '#4a5563', front: '#363f4b', side: '#2f3742' };
  const metal = { top: '#8c96a1', front: '#6d7782', side: '#5b646e' };
  const [hx, hy] = A.handle;
  const arm = (s) => orientedBox(rig, [A.post, hy - 2.5, s * A.grip - 2.5], [X, Y, Z], [hx - A.post + 10, 5, 5], metal, '#454d56');
  if (layer === 'back') {
    const posts = [-1, 1].map((s) => orientedBox(rig, [A.post - 4, 0, s * (A.grip + 6) - 4], [X, Y, Z], [8, A.top, 8], metal, '#454d56')).join('');
    const beam = orientedBox(rig, [A.post - 5, A.top - 6, -A.grip - 11], [X, Y, Z], [10, 6, 2 * A.grip + 22], metal, '#454d56');
    return `<g class="g-machine">${posts}${beam}${arm(-1)}</g>`;
  }
  if (layer === 'pad') {
    const P = A.pad;
    const k = h.knees;
    const top = k[1] - 5.5;
    const mid = [k[0] - (P.back - P.front) / 2, top - P.thick, 0];
    const S = project(rig);
    const lever = `<line x1="${r1(S([A.pivot[0], A.pivot[1], 0])[0])}" y1="${r1(S([A.pivot[0], A.pivot[1], 0])[1])}" x2="${r1(S(mid)[0])}" y2="${r1(S(mid)[1])}" stroke="#59626c" stroke-width="5" stroke-linecap="round"/>`;
    const base = orientedBox(rig, [A.pivot[0] - 5, 0, -8], [X, Y, Z], [10, A.pivot[1] + 4, 16], metal, '#454d56');
    return `<g class="g-machine">${base}${lever}${orientedBox(rig, [k[0] - P.back, top - P.thick, -P.half], [X, Y, Z], [P.back + P.front, P.thick, 2 * P.half], padFill)}</g>`;
  }
  return `<g class="g-machine">${arm(1)}</g>`;
}

/** A kettlebell (#316): the bell, and the handle running from it into the hand. */
function kettlebell3d(rig, h) {
  const S = project(rig);
  const c = S(h.center);
  const top = S(v3.add(h.center, v3.mul(h.axis, KETTLEBELL.radius - 1)));
  const hand = S(h.hand);
  const r = KETTLEBELL.radius;
  return `<g class="g-kettlebell"><path d="M${pt(top)} Q${pt([(top[0] + hand[0]) / 2 + (hand[1] - top[1]) * 0.35, (top[1] + hand[1]) / 2 - (hand[0] - top[0]) * 0.35])} ${pt(hand)}" fill="none" stroke="${C.handle}" stroke-width="3" stroke-linecap="round"/><circle class="g-metal" cx="${r1(c[0])}" cy="${r1(c[1])}" r="${r}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1.2"/><circle cx="${r1(c[0] - r * 0.3)}" cy="${r1(c[1] - r * 0.3)}" r="${r1(r * 0.35)}" fill="${C.shine}" opacity="0.5"/></g>`;
}

/** Straight arrow beside `at` (dx to the side), pointing up or down. */
function arrowStraight(p, dir, dx = 20) {
  const x = p[0] + dx;
  const [y0, y1] = dir === 'up' ? [p[1] + 12, p[1] - 14] : [p[1] - 12, p[1] + 14];
  const h = dir === 'up' ? -1 : 1;
  return `<g class="g-arrow" stroke="${C.arrow}"><path d="M${r1(x)} ${r1(y0)} L${r1(x)} ${r1(y1)}" fill="none" stroke-width="3" stroke-linecap="round"/><path d="M${r1(x - 5)} ${r1(y1 - h * 6)} L${r1(x)} ${r1(y1)} L${r1(x + 5)} ${r1(y1 - h * 6)}" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}

// ---------------------------------------------------------------- leg machines (#325)
//
// The legs-side-v1 rig: seen from the side, facing right (or lying face down, head to
// the right). Each machine fixes the hips and the line of the torso; the pose moves the
// knee (`knee`, degrees of bend, 0 straight) or the ankle (`heel`, degrees the heel rises
// about the ball of the foot; negative drops it into a stretch). Angles here use up3's
// convention: 0 points up, 90 forward (+x), -90 back, 180 down; a knee bend turns the
// shin clockwise from the line of the thigh, so the same rule serves sitting and lying.
//
// press: hips and torso fixed; the feet sit flat on a plate that slides along `track`
//   (degrees above horizontal), `lift` above the line through the hips. The knee bend
//   sets the hip-to-ankle distance and the plate follows the feet. With `heel` (the leg
//   press calf raise) the knees stay put and the balls of the feet push the plate.
// hack: feet fixed on the platform; the hips slide along the carriage's rail, parallel
//   to the back pad, to wherever the knee bend puts them.
// knee: hips and thighs fixed, the knee at the machine's pivot; the shin turns about it
//   and a roller rides on the shin (behind the heels for a curl, in front for an
//   extension). A band curl loops a band from a low anchor round the ankles.
// calf: the ball of each foot stays on the edge of a block or footplate and the heel
//   turns about it. Standing, the body rises with the ankles; seated, the knees do.
const LEG_IDS = ['leg-press-v1', 'leg-press-45-v1', 'hack-squat-v1', 'leg-curl-v1', 'lying-leg-curl-v1', 'band-leg-curl-v1', 'leg-extension-v1', 'bench-leg-extension-v1', 'calf-machine-v1', 'seated-calf-v1', 'calf-block-v1', 'glute-kickback-v1'];
const B27 = BODY.torso / 2;
const LEG_SOLE = 3; // the sole is this far from the ankle, on the foot's own axis
const LEG_BALL = 16; // the ball of the foot, along the foot from the ankle
const LEGS = {
  // Seated (selectorized) leg press: back pad reclined, footplate upright ahead.
  'leg-press-v1': { kind: 'press', hip: [0, 54], torso: -28, track: 0, lift: 12, pole: [0, 1, 0], seat: { x: [-16, 18], top: 46 }, plate: { half: 24, below: 12, above: 34 }, hands: 'seat', arrow: { at: 'nearKnee', dx: 24 } },
  // Plate-loaded 45-degree sled: lying back, the sled runs up and away on rails.
  'leg-press-45-v1': { kind: 'press', hip: [0, 34], torso: -62, track: 45, lift: 6, pole: [-0.7, 1, 0], seat: { x: [-12, 16], top: 26 }, plate: { half: 26, below: 14, above: 36 }, hands: 'seat', arrow: { at: 'nearKnee', dx: 22 } },
  // Hack squat: feet a little forward on the platform, back on the carriage's pad.
  'hack-squat-v1': { kind: 'hack', feet: 20, platform: 10, rail: -32, top: { knee: 6, lean: -14 }, pole: [1, 0.25, 0], arrow: { at: 'hip', dx: 34 } },
  // Seated leg curl: thighs under a pad, the roller behind the heels.
  'leg-curl-v1': { kind: 'knee', hip: [0, 56], torso: -14, thigh: 90, roller: 'behind', seat: { x: [-18, 36], top: 48 }, hands: 'seat', thighPad: true, back: true, arrow: { at: 'nearAnkle', dx: 26 } },
  // Lying leg curl: face down, hips on the hump of the pad, knees just past its end.
  'lying-leg-curl-v1': { kind: 'knee', hip: [0, 60], torso: 93, thigh: -91, roller: 'behind', bench: { x: [-40, 64], top: 48 }, hands: 'front', arrow: { at: 'nearAnkle', dx: -32 } },
  // Band leg curl: face down on the floor on the forearms, a band from a low anchor
  // round the ankles. The feet are pointed so the toes stay off the floor.
  'band-leg-curl-v1': { kind: 'knee', hip: [0, 14], torso: 76, thigh: -84, roller: null, plantar: 72, anchor: [-104, 9], hands: 'floor', arrow: { at: 'nearAnkle', dx: 20 } },
  // Leg extension: back pad, knees at the pivot, the roller on the front of the shins.
  'leg-extension-v1': { kind: 'knee', hip: [0, 58], torso: -12, thigh: 90, roller: 'front', seat: { x: [-18, 38], top: 50 }, hands: 'seat', back: true, stack: true, arrow: { at: 'nearAnkle', dx: 24 } },
  // A home gym bench with a leg attachment: no back pad, hands on the bench behind.
  'bench-leg-extension-v1': { kind: 'knee', hip: [0, 58], torso: -6, thigh: 90, roller: 'front', seat: { x: [-80, 36], top: 50 }, hands: 'bench', arrow: { at: 'nearAnkle', dx: 24 } },
  // Standing calf machine: shoulders under the pads, balls of the feet on the block.
  'calf-machine-v1': { kind: 'calf', stand: true, block: { top: 12, ball: 16 }, pads: true, arrow: { at: 'hip', dx: -30 } },
  // Seated calf raise: the pad on the lower thighs, balls of the feet on the footplate.
  'seated-calf-v1': { kind: 'calf', hip: [0, 54], seatTop: 46, block: { top: 14, ball: 56 }, kneePad: true, arrow: { at: 'nearAnkle', dx: -30 } },
  // A step or plate under the balls of the feet: standing (with dumbbells) or seated
  // on a flat bench (flat-bench-v1) with dumbbells resting on the knees.
  'calf-block-v1': { kind: 'calf', stand: true, block: { top: 10, ball: 16 }, arrow: { at: 'hip', dx: -30 } },
  // Glute kickback machine (#327): standing braced forward, chest on a pad and forearms on
  // a rest; the far foot on the platform, the near foot on a plate at the end of a lever
  // that turns about the hip.
  'glute-kickback-v1': { kind: 'kick', hip: [0, 96], torso: 50, stand: { x: 6, top: 10 }, arrow: { at: 'nearKnee', dx: 26 } },
};
const LEG_SEATED_BLOCK = { hip: [0, 54], seatTop: 46, block: { top: 10, ball: 54 } };
const legMachineOf = (guide) => ((guide && guide.equipment) || []).find((e) => LEG_IDS.includes(e));
const angDir = (a) => up3(a, 1);
const angOf = (v) => (Math.atan2(v[0], v[1]) * 180) / Math.PI;
/** Where the parts of a foot are: toes along `tau` (up3 degrees), the sole beneath. */
function legFoot(ankle, tau) {
  const f = angDir(tau);
  const g = angDir(tau + 90);
  const at = (x, y) => v3.add(ankle, v3.add(v3.mul(f, x), v3.mul(g, y)));
  return { f, g, at, ball: at(LEG_BALL, LEG_SOLE), heel: at(-6, LEG_SOLE), toe: at(20, 2.5) };
}
/** Placing the ankle so the ball of the foot stays at `ball` while the heel turns. */
const ankleOverBall = (ball, tau) => v3.sub(ball, v3.add(v3.mul(angDir(tau), LEG_BALL), v3.mul(angDir(tau + 90), LEG_SOLE)));

function legsPose(j, guide, P, contacts, held, rests) {
  const B = BODY;
  const eq = guide.equipment || [];
  const id = legMachineOf(guide);
  const M0 = LEGS[id];
  const seatedBlock = id === 'calf-block-v1' && eq.includes('flat-bench-v1');
  const M = seatedBlock ? { ...M0, ...LEG_SEATED_BLOCK, stand: false } : M0;
  const single = seatedBlock && eq.includes('dumbbell-v1');
  const st = { id, M, pts: [], tau: {}, single, seatedBlock };
  const legLen = (k) => Math.sqrt(B.thigh * B.thigh + B.shin * B.shin + 2 * B.thigh * B.shin * Math.cos(rad(k)));
  let torso = M.torso ?? 0;
  if (M.kind === 'press') {
    const H = [M.hip[0], M.hip[1], 0];
    const u = [Math.cos(rad(M.track)), Math.sin(rad(M.track)), 0];
    const p = [-u[1], u[0], 0];
    const d = legLen(j.knee);
    const t = Math.sqrt(Math.max(0, d * d - M.lift * M.lift));
    const tauFlat = angOf(u) - 90;
    const tau = tauFlat + j.heel;
    let plate = -Infinity;
    for (const [side, z] of [['near', B.hipHalf], ['far', -B.hipHalf]]) {
      const hip = v3.add(H, [0, 0, z]);
      const ankle = v3.add(hip, v3.add(v3.mul(p, M.lift), v3.mul(u, t)));
      const leg = reach(hip, ankle, B.thigh, B.shin, M.pole);
      Object.assign(P, { [`${side}Hip`]: hip, [`${side}Knee`]: leg.mid, [`${side}Ankle`]: leg.end });
      const foot = legFoot(leg.end, tau);
      // Flat: the whole sole on the plate. Heel raised or dropped: only the ball on it.
      plate = Math.max(plate, j.heel ? v3.dot(foot.ball, u) + 0.5 : v3.dot(v3.add(leg.end, v3.mul(foot.g, LEG_SOLE)), u) + 0.5);
      st.tau[side] = tau;
    }
    // The plate's face, on the soles; its bottom edge just under the balls of the feet
    // when only they are on it (the leg press calf raise), else under the heels.
    const ball0 = legFoot(P.nearAnkle, tau);
    const across = v3.dot(j.heel ? ball0.ball : ball0.heel, p) - 3;
    // The sled's rail runs under the plate's path; the stops sit just short of the
    // deepest bend the guide could use (fixed, so they never move).
    st.railP = v3.dot(H, p) + M.lift - 30;
    st.stopS = v3.dot(H, u) + Math.sqrt(legLen(115) ** 2 - M.lift * M.lift) - 6;
    st.plate = { u, p, s: plate, from: across - (j.heel ? 2 : M.plate.below - 6), to: across + M.plate.above + (j.heel ? M.plate.below : 0) };
    for (const side of ['near', 'far']) {
      const foot = legFoot(P[`${side}Ankle`], tau);
      const touch = j.heel ? foot.ball : v3.add(P[`${side}Ankle`], v3.mul(foot.g, LEG_SOLE));
      contacts.push({ name: `${side} foot on the footplate`, at: touch, target: v3.add(touch, v3.mul(u, plate - 0.5 - v3.dot(touch, u))) });
    }
    P.hip = H;
  } else if (M.kind === 'hack') {
    const rail = angDir(M.rail);
    const top = M.top;
    for (const [side, z] of [['near', B.hipHalf], ['far', -B.hipHalf]]) {
      const ankle = [M.feet, M.platform + 4, z];
      // The hips at the top, standing nearly straight, set the rail's line.
      const hip0 = v3.add(ankle, up3(top.lean, legLen(top.knee)));
      const d = legLen(j.knee);
      // hip = hip0 + rail * s, |hip - ankle| = d: the root with the hips above the feet.
      const w = v3.sub(hip0, ankle);
      const b = v3.dot(w, rail);
      const c = v3.dot(w, w) - d * d;
      const sAlong = -b + Math.sqrt(Math.max(0, b * b - c));
      const hip = v3.add(hip0, v3.mul(rail, sAlong));
      const leg = reach(hip, ankle, B.thigh, B.shin, M.pole);
      Object.assign(P, { [`${side}Hip`]: hip, [`${side}Knee`]: leg.mid, [`${side}Ankle`]: leg.end });
      contacts.push({ name: `${side} foot on the platform`, at: leg.end, target: ankle });
      st.tau[side] = 90;
    }
    P.hip = [P.nearHip[0], P.nearHip[1], 0];
    torso = M.rail;
    st.rail = rail;
    // The rails reach a little above the shoulders at the top (fixed, from the top pose).
    const hipTop = v3.add([M.feet, M.platform + 4, 0], up3(top.lean, legLen(top.knee)));
    st.railTop = hipTop[1] + rail[1] * (B.torso + 24);
  } else if (M.kind === 'knee') {
    const H = [M.hip[0], M.hip[1], 0];
    for (const [side, z] of [['near', B.hipHalf], ['far', -B.hipHalf]]) {
      const hip = v3.add(H, [0, 0, z]);
      const knee = v3.add(hip, up3(M.thigh, B.thigh));
      const ankle = v3.add(knee, up3(M.thigh + j.knee, B.shin));
      Object.assign(P, { [`${side}Hip`]: hip, [`${side}Knee`]: knee, [`${side}Ankle`]: ankle });
      st.tau[side] = M.thigh + j.knee - 90 + (M.plantar || 0);
    }
    P.hip = H;
    const shin = angDir(M.thigh + j.knee);
    st.shin = shin;
    st.pivot = P.nearKnee;
    if (M.roller) {
      // The roller sits on the shin just above the ankle, on its back or front.
      const side = M.roller === 'behind' ? angDir(M.thigh + j.knee + 90) : angDir(M.thigh + j.knee - 90);
      const r = 5.5;
      const centre = v3.add(v3.sub(P.nearAnkle, v3.mul(shin, 6)), v3.mul(side, 4 + r));
      st.roller = { centre: [centre[0], centre[1], 0], r };
      const onShin = v3.sub(P.nearAnkle, v3.mul(shin, 6));
      contacts.push({ name: 'roller on the shins', at: v3.sub(st.roller.centre, v3.mul(side, r + 4)), target: [onShin[0], onShin[1], 0] });
    }
    if (id === 'band-leg-curl-v1') {
      st.band = { anchor: [M.anchor[0], M.anchor[1], 0] };
      for (const side of ['near', 'far']) rests.push({ name: `${side} knee`, at: v3.sub(P[`${side}Knee`], [0, 1, 0]) });
      const toe = legFoot(P.nearAnkle, st.tau.near).toe;
      rests.push({ name: 'near toes', at: v3.add(toe, [0, FLOOR.rest, 0]) });
    }
  } else if (M.kind === 'calf') {
    const ball = M.block.ball;
    const onBlock = (side) => !(single && side === 'far');
    const tau = 90 + j.heel;
    if (M.stand) {
      // Standing: each leg straight up from its ankle; the hips follow the ankles.
      for (const [side, z] of [['near', B.hipHalf], ['far', -B.hipHalf]]) {
        const ankle = ankleOverBall([ball, M.block.top + 1, z], tau);
        const knee = v3.add(ankle, up3(2, B.shin));
        const hip = v3.add(knee, up3(-1, B.thigh));
        Object.assign(P, { [`${side}Ankle`]: ankle, [`${side}Knee`]: knee, [`${side}Hip`]: hip });
        contacts.push({ name: `${side} ball of the foot on the edge`, at: legFoot(ankle, tau).ball, target: [ball, M.block.top + 1, z] });
        st.tau[side] = tau;
      }
      P.hip = [P.nearHip[0], P.nearHip[1], 0];
    } else {
      const H = [M.hip[0], M.hip[1], 0];
      for (const [side, z] of [['near', B.hipHalf], ['far', -B.hipHalf]]) {
        const hip = v3.add(H, [0, 0, z]);
        const t = onBlock(side) ? tau : 90;
        const target = onBlock(side) ? [ball, M.block.top + 1, z * 1.4] : [ball - 6, 1, z * 1.4];
        const ankle = ankleOverBall(target, t);
        const leg = reach(hip, ankle, B.thigh, B.shin, [1, 0.6, 0]);
        Object.assign(P, { [`${side}Hip`]: hip, [`${side}Knee`]: leg.mid, [`${side}Ankle`]: leg.end });
        contacts.push({ name: `${side} foot ${onBlock(side) ? 'on the edge' : 'on the floor'}`, at: legFoot(leg.end, t).ball, target });
        st.tau[side] = t;
      }
      P.hip = H;
      contacts.push({ name: 'hips on the seat', at: v3.sub(P.hip, [0, 8, 0]), target: [P.hip[0], M.seatTop, 0] });
    }
  }
  if (M.kind === 'kick') {
    const H = [M.hip[0], M.hip[1], 0];
    const farHip = v3.add(H, [0, 0, -B.hipHalf]);
    const farFoot = [M.stand.x, M.stand.top + 4, -B.hipHalf];
    const leg = reach(farHip, farFoot, B.thigh, B.shin, [1, 0, 0]);
    Object.assign(P, { farHip, farKnee: leg.mid, farAnkle: leg.end });
    contacts.push({ name: 'far foot on the platform', at: leg.end, target: farFoot });
    st.tau.far = 90;
    // The working leg: the thigh swung back by hip from straight down, the shin bent back
    // from it by knee, the sole on the plate.
    const nearHip = v3.add(H, [0, 0, B.hipHalf]);
    const sole = (jj) => {
      const thigh = 180 + jj.hip;
      const knee = v3.add(nearHip, up3(thigh, B.thigh));
      const ankle = v3.add(knee, up3(thigh + jj.knee, B.shin));
      const tau = thigh + jj.knee - 90;
      return { knee, ankle, tau, sole: v3.add(ankle, v3.mul(legFoot(ankle, tau).g, LEG_SOLE)) };
    };
    const now = sole(j);
    Object.assign(P, { nearHip, nearKnee: now.knee, nearAnkle: now.ankle });
    st.tau.near = now.tau;
    // The lever turns about the hip, so the plate stays as far from it as in the first pose.
    const first = { knee: 0, heel: 0, hip: 0, ...((guide.poses && guide.poses[0] && guide.poses[0].joints) || {}) };
    const r0 = dist3(nearHip, sole(first).sole);
    contacts.push({ name: 'near foot on the plate', at: [dist3(nearHip, now.sole), 0, 0], target: [r0, 0, 0] });
    st.kick = { pivot: v3.add(nearHip, [0, 0, 11]), sole: now.sole, g: legFoot(now.ankle, now.tau).g, along: angDir(now.tau) };
    P.hip = H;
  }
  P.shoulderC = v3.add(P.hip, up3(torso, B.torso));
  const spine = angDir(torso);
  const front = angDir(torso + 90);
  // Arms: each hand to its handle or rest, the elbow bending toward `pole`.
  const arm = (side, s, target, pole, name) => {
    const sh = v3.add(P.shoulderC, [0, 0, s * B.shoulderHalf]);
    const a = reach(sh, target, B.upperArm, B.forearm, pole);
    Object.assign(P, { [`${side}Shoulder`]: sh, [`${side}Elbow`]: a.mid, [`${side}Hand`]: a.end });
    if (name) contacts.push({ name: `${side} hand ${name}`, at: a.end, target });
  };
  for (const [side, s] of [['near', 1], ['far', -1]]) {
    if (M.kind === 'calf' && M.stand && M.pads) {
      // Hands on the handles in front of the shoulder pads.
      arm(side, s, v3.add(v3.add(P.shoulderC, [0, 0, s * (B.shoulderHalf + 4)]), [16, -6, 0]), [0.2, -1, s * 0.6], 'on the handle');
    } else if (M.kind === 'calf' && M.stand) {
      // Dumbbells hanging at the sides.
      const sh = v3.add(P.shoulderC, [0, 0, s * B.shoulderHalf]);
      const el = v3.add(sh, dn3(0, B.upperArm));
      Object.assign(P, { [`${side}Shoulder`]: sh, [`${side}Elbow`]: el, [`${side}Hand`]: v3.add(el, dn3(0, B.forearm)) });
    } else if (M.kind === 'calf' && M.kneePad) {
      // Hands on the knee pad's handles: placed once the pad is (below).
    } else if (M.kind === 'calf') {
      // Seated with dumbbells on the knees: each hand on its dumbbell, resting across the
      // thigh just behind the knee. One dumbbell: the far hand rests on its thigh.
      const hip = P[`${side}Hip`];
      const knee = P[`${side}Knee`];
      const u = v3.unit(v3.sub(knee, hip));
      const n = [-u[1], u[0], 0];
      const dbOn = !single || side === 'near';
      const target = v3.add(v3.sub(knee, v3.mul(u, dbOn ? 9 : 16)), v3.add(v3.mul(n, dbOn ? 15 : 7), [0, 0, s * 2]));
      arm(side, s, target, [0.2, -0.3, s], dbOn ? 'on the dumbbell' : 'on the thigh');
    } else if (M.hands === 'seat') {
      const seatX = M.seat ? Math.min(M.seat.x[1] - 10, 10) : 8;
      arm(side, s, [seatX, (M.seat ? M.seat.top : 40) + 4, s * 20], [-0.5, -0.4, s], 'on the handle');
    } else if (M.hands === 'bench') {
      arm(side, s, [-12, M.seat.top + 3, s * 15], [-1, 0, s * 0.3], 'on the bench');
    } else if (M.hands === 'front') {
      arm(side, s, [M.bench.x[1] + 6, M.bench.top - 10, s * 18], [-0.4, 1, s * 0.5], 'on the handle');
    } else if (M.hands === 'floor') {
      // Propped on the forearms: elbows on the floor ahead of the shoulders.
      const sh = v3.add(P.shoulderC, [0, 0, s * B.shoulderHalf]);
      const y = FLOOR.rest + 1;
      const elbow = [sh[0] + Math.sqrt(Math.max(0, B.upperArm * B.upperArm - (sh[1] - y) ** 2)), y, s * B.shoulderHalf];
      const hand = v3.add(elbow, [B.forearm - 2, 0, -s * 4]);
      const handTrue = v3.add(elbow, v3.mul(v3.unit(v3.sub(hand, elbow)), B.forearm));
      Object.assign(P, { [`${side}Shoulder`]: sh, [`${side}Elbow`]: elbow, [`${side}Hand`]: handTrue });
      rests.push({ name: `${side} elbow`, at: elbow }, { name: `${side} hand`, at: handTrue });
    } else if (M.kind === 'kick') {
      // Forearms on the rest ahead of the chest pad, hands on its handles.
      arm(side, s, v3.add(P.shoulderC, [24, -30, s * 11]), [-0.3, -1, s * 0.3], 'on the handle');
    } else if (M.kind === 'hack') {
      // Hands on the handles at the shoulder pads.
      arm(side, s, v3.add(v3.add(P.shoulderC, v3.add(v3.mul(front, 12), v3.mul(spine, -4))), [0, 0, s * (B.shoulderHalf + 4)]), v3.add(v3.mul(spine, -1), [0, 0, s * 0.6]), 'on the handle');
    }
  }
  if (M.kind === 'calf' && M.kneePad) {
    // The knee pad on the lower thighs, and the hands on its handles.
    const u = v3.unit(v3.sub(P.nearKnee, P.nearHip));
    const n = [-u[1], u[0], 0];
    const centre = v3.add(v3.sub(P.nearKnee, v3.mul(u, 10)), v3.mul(n, 11));
    st.kneePad = { centre: [centre[0], centre[1], 0], u, n };
    for (const [side, s] of [['near', 1], ['far', -1]]) {
      const sh = v3.add(P.shoulderC, [0, 0, s * B.shoulderHalf]);
      const target = v3.add(st.kneePad.centre, v3.add(v3.mul(n, 5), [-2, 0, s * 22]));
      const a = reach(sh, target, B.upperArm, B.forearm, [0.3, -0.5, s]);
      Object.assign(P, { [`${side}Shoulder`]: sh, [`${side}Elbow`]: a.mid, [`${side}Hand`]: a.end });
      contacts.push({ name: `${side} hand on the pad`, at: a.end, target });
    }
  }
  if (M.kind === 'calf' && !M.stand && !M.kneePad) {
    // The dumbbells, across the thighs under the hands.
    for (const side of single ? ['near'] : ['near', 'far']) held.push({ id: single ? 'dumbbell-v1' : 'dumbbell-pair-v1', hand: P[`${side}Hand`], center: P[`${side}Hand`], axis: [0, 0, 1], half: 8 });
  }
  if (M.kind === 'calf' && M.stand && !M.pads && eq.includes('dumbbell-pair-v1')) {
    for (const side of ['near', 'far']) held.push({ id: 'dumbbell-pair-v1', hand: P[`${side}Hand`], center: P[`${side}Hand`], axis: [1, 0, 0] });
  }
  if (M.kind === 'calf' && M.stand && M.pads) st.pads = { centre: v3.add(P.shoulderC, v3.mul(spine, 4)), spine };
  if (M.kind === 'hack') st.pads = { centre: v3.add(P.shoulderC, v3.mul(spine, 4)), spine, front };
  st.torso = torso;
  return st;
}

/** The fixed points of a leg machine in the picture, for the fit check. */
function legsCorners(rig, st, P) {
  const S = project(rig);
  return legsGeometry(st, P).map((p) => S(p));
}
/** Corners of every box a leg machine draws (world points). */
function legsGeometry(st, P) {
  const out = [];
  for (const b of legsBoxes(st, P)) {
    const [a, bb, c] = b.axes.map((v, k) => v3.mul(v3.unit(v), b.size[k]));
    for (const i of [0, 1]) for (const jj of [0, 1]) for (const k of [0, 1]) out.push(v3.add(b.o, v3.add(v3.mul(a, i), v3.add(v3.mul(bb, jj), v3.mul(c, k)))));
  }
  if (st.roller) for (const s of [-1, 1]) out.push(v3.add(st.roller.centre, [st.roller.r, st.roller.r, s * 18]), v3.add(st.roller.centre, [-st.roller.r, -st.roller.r, s * 18]));
  if (st.band) out.push(v3.add(st.band.anchor, [-6, 10, 0]), [st.band.anchor[0] - 6, 0, 6]);
  return out;
}
const X3 = [1, 0, 0];
const Y3 = [0, 1, 0];
const Z3 = [0, 0, 1];
const LEG_PAD = { top: '#4a5563', front: '#363f4b', side: '#2f3742' };
const LEG_METAL = { top: '#8c96a1', front: '#6d7782', side: '#5b646e' };
/**
 * The boxes a leg machine is drawn from, each with its layer: `back` behind the far leg,
 * `over` over the near leg and torso but under the near arm, `front` over everything.
 */
function legsBoxes(st, P) {
  const { M, id } = st;
  const out = [];
  const box = (layer, o, axes, size, fill = LEG_METAL) => out.push({ layer, o, axes, size, fill });
  const seatBox = (x, top, half = 15) => {
    box('back', [x[0], top - 7, -half], [X3, Y3, Z3], [x[1] - x[0], 7, half * 2], LEG_PAD);
    box('back', [(x[0] + x[1]) / 2 - 3, 0, -3], [X3, Y3, Z3], [6, top - 7, 6]);
  };
  // A back pad along the torso, behind it.
  const backPad = (len = 50, from = 6) => {
    const along = angDir(st.torso);
    const behind = angDir(st.torso - 90);
    box('back', v3.add(v3.add(P.hip, v3.mul(along, from)), v3.add(v3.mul(behind, 12), [0, 0, -15])), [along, behind, Z3], [len, 7, 30], LEG_PAD);
    return { along, behind };
  };
  if (M.kind === 'kick') {
    // The standing platform, an upright in front, the chest pad along the torso and the
    // forearm rest under the forearms; the foot plate square to the sole.
    const spine = angDir(st.torso);
    const front = angDir(st.torso + 90);
    box('back', [M.stand.x - 18, 0, -18], [X3, Y3, Z3], [40, M.stand.top, 36]);
    const rest = v3.add(P.nearElbow, [-4, -5, 0]);
    box('back', [rest[0] + 30, 0, -5], [X3, Y3, Z3], [8, rest[1] + 2, 10]);
    box('back', v3.add(P.hip, v3.add(v3.mul(spine, 22), v3.add(v3.mul(front, 11), [0, 0, -14]))), [spine, front, Z3], [28, 6, 28], LEG_PAD);
    box('back', [rest[0] - 2, rest[1] - 4, -16], [X3, Y3, Z3], [38, 5, 32], LEG_PAD);
    const k = st.kick;
    box('front', v3.add(k.sole, v3.add(v3.mul(k.along, -10), [0, 0, -9])), [k.along, k.g, Z3], [28, 3, 18]);
  }
  if (M.kind === 'press') {
    const { u, p, s, from, to } = st.plate;
    seatBox(M.seat.x, M.seat.top, 16);
    const bp = backPad(id === 'leg-press-45-v1' ? 56 : 52, 2);
    // The footplate, square to the track; the carriage under it on its rails.
    const o = v3.add(v3.add(v3.mul(u, s), v3.mul(p, from)), [0, 0, -M.plate.half]);
    box('back', o, [u, p, Z3], [4, to - from, M.plate.half * 2]);
    if (id === 'leg-press-v1') {
      // A rail along the floor from under the seat to beyond the plate, the plate's post.
      box('back', [M.seat.x[0] - 34, 0, -4], [X3, Y3, Z3], [s + 30 - M.seat.x[0] + 34, 6, 8]);
      box('back', [s + 4, 0, -3], [X3, Y3, Z3], [6, Math.max(8, P.hip[1] + M.lift + from - 2), 6]);
      // The weight stack behind the seat.
      box('back', [M.seat.x[0] - 34, 0, -9], [X3, Y3, Z3], [16, 104, 18]);
      box('back', v3.add(v3.add(P.hip, v3.mul(bp.along, 54)), v3.add(v3.mul(bp.behind, 19), [0, 0, -3])), [bp.behind, v3.mul(bp.along, -1), Z3], [Math.max(4, -(P.hip[0] + bp.along[0] * 54 + bp.behind[0] * 19) + M.seat.x[0] - 34 + 16), 6, 6]);
    } else {
      // Rails up the 45-degree frame from the floor; a horn with plates on the sled.
      // The rail from the floor by the seat up past the sled's highest point.
      const s0 = st.stopS - 30;
      const s1 = st.stopS + 80;
      const at = (sv, pv) => v3.add(v3.mul(u, sv), v3.mul(p, pv));
      box('back', v3.add(at(s0, st.railP - 5), [0, 0, -4]), [u, p, Z3], [s1 - s0, 5, 8]);
      const low = at(s0, st.railP - 5);
      const high = at(s1, st.railP - 5);
      box('back', [M.seat.x[0] - 22, 0, -4], [X3, Y3, Z3], [high[0] + 6 - M.seat.x[0] + 22, 5, 8]);
      box('back', [high[0], 0, -3], [X3, Y3, Z3], [6, high[1], 6]);
      if (low[1] > 5) box('back', [low[0], 0, -3], [X3, Y3, Z3], [5, low[1], 6]);
      // The sled's carriage on the rail, under the plate.
      box('back', v3.add(at(s + 2, st.railP), [0, 0, -10]), [u, p, Z3], [18, Math.max(4, from - st.railP), 20]);
      // Safety stops: arms on the rail at the sled's lowest point.
      box('back', v3.add(at(st.stopS, st.railP - 5), [0, 0, -12]), [u, p, Z3], [4, 10, 24], { top: '#e0875a', front: '#c9744a', side: '#b8683f' });
      st.horn = v3.add(at(s + 10, to - 6), [0, 0, 0]);
    }
  } else if (M.kind === 'hack') {
    const rail = st.rail;
    const front = angDir(M.rail + 90);
    const behind = v3.mul(front, -1);
    // The platform and the frame's rails, from behind the heels up past the shoulders.
    box('back', [M.feet - 22, 0, -22], [X3, Y3, Z3], [48, M.platform, 44]);
    const base = v3.add([M.feet - 18, M.platform, 0], v3.mul(behind, 2));
    const railFoot = v3.add(P.hip, v3.add(v3.mul(behind, 18), v3.mul(rail, -(P.hip[1] - M.platform) / rail[1])));
    void base;
    box('back', v3.add(railFoot, [0, 0, -22]), [rail, behind, Z3], [(st.railTop - railFoot[1]) / rail[1], 5, 6]);
    box('back', v3.add(railFoot, [0, 0, 16]), [rail, behind, Z3], [(st.railTop - railFoot[1]) / rail[1], 5, 6]);
    // The carriage's back pad, along the back, and the shoulder pads over the shoulders.
    box('back', v3.add(v3.add(P.hip, v3.mul(behind, 12)), v3.add(v3.mul(rail, -6), [0, 0, -15])), [rail, behind, Z3], [64, 6, 30], LEG_PAD);
    const sp = st.pads;
    for (const z of [-1, 1]) box(z > 0 ? 'over' : 'back', v3.add(v3.add(sp.centre, v3.mul(front, -2)), [0, 0, z > 0 ? 6 : -20]), [front, rail, Z3], [12, 7, 14], LEG_PAD);
  } else if (M.kind === 'knee') {
    if (M.seat) seatBox(M.seat.x, M.seat.top, id === 'bench-leg-extension-v1' ? 13 : 16);
    if (M.back) backPad(46, 6);
    if (M.bench) {
      // The lying curl's pad: a hump under the hips, lower under the chest.
      box('back', [M.bench.x[0], M.bench.top - 7, -15], [X3, Y3, Z3], [M.bench.x[1] - M.bench.x[0], 7, 30], LEG_PAD);
      for (const x of [M.bench.x[0] + 10, M.bench.x[1] - 14]) box('back', [x, 0, -3], [X3, Y3, Z3], [6, M.bench.top - 7, 6]);
      // The handles' post under the front of the bench.
      box('back', [M.bench.x[1] + 2, 0, -3], [X3, Y3, Z3], [5, M.bench.top - 8, 6]);
    }
    if (M.thighPad) {
      const k = P.nearKnee;
      box('over', [k[0] - 18, k[1] + 7, -16], [X3, Y3, Z3], [14, 7, 32], LEG_PAD);
    }
    if (M.stack) box('back', [M.seat.x[0] - 34, 0, -9], [X3, Y3, Z3], [16, 110, 18]);
    if (st.roller) {
      // The lever's frame post under the pivot.
      const k = st.pivot;
      if (M.seat) box('back', [k[0] - 2, 0, -3], [X3, Y3, Z3], [5, M.seat.top - 8, 6]);
    }
    if (st.band) box('back', [st.band.anchor[0] - 6, 0, -6], [X3, Y3, Z3], [8, st.band.anchor[1] + 8, 12]);
  } else if (M.kind === 'calf') {
    const top = M.block.top;
    const ball = M.block.ball;
    if (M.stand) {
      box('back', [ball - 8, 0, -22], [X3, Y3, Z3], [28, top, 44], M.pads ? LEG_METAL : LEG_PAD);
      if (M.pads) {
        // The frame behind, and the shoulder pads on their carriage.
        box('back', [-34, 0, -4], [X3, Y3, Z3], [8, 204, 8]);
        box('back', [-34, 0, -4], [X3, Y3, Z3], [ball + 20 + 34, 4, 8]);
        const c = st.pads.centre;
        box('back', [-30, c[1] - 6, -3], [X3, Y3, Z3], [c[0] + 30 - 4, 6, 6]);
        for (const z of [-1, 1]) box(z > 0 ? 'over' : 'back', [c[0] - 8, c[1] + 1, z > 0 ? 6 : -20], [X3, Y3, Z3], [16, 7, 14], LEG_PAD);
      }
    } else {
      const seat = st.seatedBlock ? { x: [-80, 18], top: M.seatTop } : { x: [-18, 18], top: M.seatTop };
      seatBox(seat.x, seat.top, 14);
      box('back', [ball - 6, 0, -22], [X3, Y3, Z3], [24, top, st.single ? 22 : 44], LEG_METAL);
      if (st.kneePad) {
        const kp = st.kneePad;
        box('over', v3.add(kp.centre, [-8, -2, -18]), [X3, Y3, Z3], [16, 7, 36], LEG_PAD);
        // The lever from the pad down to its pivot ahead of the feet, with a plate horn.
        box('back', [ball + 22, 0, -3], [X3, Y3, Z3], [6, 34, 6]);
      }
    }
  }
  return out;
}

function legsParts(rig, guide, st, P, layer) {
  const S = project(rig);
  const line = (a, b, w, col) => `<line x1="${r1(S(a)[0])}" y1="${r1(S(a)[1])}" x2="${r1(S(b)[0])}" y2="${r1(S(b)[1])}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
  let out = legsBoxes(st, P).filter((b) => b.layer === layer).map((b) => orientedBox(rig, b.o, b.axes, b.size, b.fill, b.fill === LEG_PAD ? '#202730' : '#454d56')).join('');
  const { M } = st;
  if (layer === 'back' && st.band) {
    // The far strand of the band, behind the far leg.
    out += line(st.band.anchor, v3.sub(P.farAnkle, v3.mul(st.shin, 4)), 3, C.band);
  }
  if (layer === 'front') {
    if (st.roller) {
      const k = v3.add(st.pivot, [0, 0, 20]);
      const c = v3.add(st.roller.centre, [0, 0, 20]);
      out += line(k, c, 5, '#6d7782');
      out += `<path d="${disc3d(rig, k, [0, 0, 1], 4)}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1"/>`;
      // A padded roller across both shins: its body, then its near end.
      const rc = st.roller.centre;
      const a = S(v3.add(rc, [0, 0, -18]));
      const b = S(v3.add(rc, [0, 0, 20]));
      out += `<line x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(b[0])}" y2="${r1(b[1])}" stroke="#202730" stroke-width="${st.roller.r * 2 + 2}" stroke-linecap="round"/><line x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(b[0])}" y2="${r1(b[1])}" stroke="#363f4b" stroke-width="${st.roller.r * 2}" stroke-linecap="round"/>`;
      out += `<path d="${disc3d(rig, v3.add(rc, [0, 0, 20]), [0, 0, 1], st.roller.r)}" fill="#4a5563" stroke="#202730" stroke-width="1"/>`;
    }
    if (st.band) out += line(st.band.anchor, v3.sub(P.nearAnkle, v3.mul(st.shin, 4)), 3, C.band);
    if (st.kick) {
      // The kickback lever from its pivot at the hip to the back of the foot plate.
      const plate = v3.add(st.kick.sole, v3.add(v3.mul(st.kick.g, 3), [0, 0, 11]));
      out += line(st.kick.pivot, plate, 4, '#6d7782');
      out += `<path d="${disc3d(rig, st.kick.pivot, [0, 0, 1], 4)}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1"/>`;
    }
    if (M.kind === 'press' && guide.equipment.includes('leg-press-45-v1') && st.horn) {
      // Plates on the sled's near horn.
      out += `<path d="${disc3d(rig, v3.add(st.horn, [0, 0, M.plate.half + 6]), [0, 0, 1], 11)}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1.2"/>`;
      out += `<path d="${disc3d(rig, v3.add(st.horn, [0, 0, M.plate.half + 6]), [0, 0, 1], 4)}" fill="${C.metalDark}" stroke="${C.metalEdge}" stroke-width="1"/>`;
    }
    if (M.kind === 'press' || (M.hands === 'seat')) {
      // The seat's near handle, under the near hand.
      const h = P.nearHand;
      out += line(v3.add(h, [-6, 0, 0]), v3.add(h, [6, 0, 0]), 3.2, C.handle);
    }
    if (st.kneePad) {
      const kp = st.kneePad;
      const ball = M.block.ball;
      out += line(v3.add(kp.centre, [6, 0, 20]), [ball + 25, 34, 20], 5, '#6d7782');
      out += `<path d="${disc3d(rig, [ball + 25, 34, 20], [0, 0, 1], 4)}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1"/>`;
    }
  }
  return out ? `<g class="g-machine">${out}</g>` : '';
}

/** The pilot's foot outline, pointing forward (+1) or back (-1) from the ankle. */
const footShape = (a, dir, fill, tilt = 0, flip = 1) => {
  // tilt turns the foot toes-down about the ankle, in degrees (a lifted heel, #324).
  // flip -1 puts the sole on the other side (a foot seen toes down from behind, #346).
  const c = Math.cos(rad(tilt));
  const n = Math.sin(rad(tilt));
  return shape(smooth([[-5, -3], [3, -4], [BODY.foot - 2, -1.5], [BODY.foot, 2.5], [2, 3], [-6, 2.5]].map(([x, y0]) => { const y = y0 * flip; return [a[0] + dir * (x * c - y * n), a[1] + x * n + y * c]; })), fill);
};
/** A foot posed freely (#346): toes along `fd`, the sole toward `sn` (world directions). */
const footFree = (a, fd, sn, fill) => {
  const d = [fd[0], -fd[1]];
  const dir = d[0] < -1e-6 ? -1 : 1;
  const tilt = (Math.atan2(d[1], dir * d[0]) * 180) / Math.PI;
  // Where the drawing would put the sole, and where it belongs.
  const c = Math.cos(rad(tilt));
  const n = Math.sin(rad(tilt));
  const drawn = [dir * -n, c];
  const flip = drawn[0] * sn[0] + drawn[1] * -sn[1] < 0 ? -1 : 1;
  return footShape(a, dir, fill, tilt, flip);
};
const fistAt = (elbow, hand, fill) => {
  const [n] = normal(elbow, hand);
  return shape(smooth([off(hand, n, 4.6), off(along(elbow, hand, 1.12), n, 2.6), off(along(elbow, hand, 1.12), n, -2.6), off(hand, n, -4.6), off(along(elbow, hand, 0.9), n, -3.4), off(along(elbow, hand, 0.9), n, 3.4)]), fill);
};

/**
 * Whether a body-side-v1 guide is drawn as solid parts (#305): from a turned camera, or with
 * the whole body turned onto its side (lie), the flat side-on cut-outs would be seen edge on.
 */
export const bodySolid = (guide) => guide.rig === 'body-side-v1' && (!!BODY_TURNED[guide.camera] || (guide.poses || []).some((p) => p.joints && p.joints.lie));

/**
 * body-side-v1 drawn as solid parts (#305): every limb, the pelvis, waist and chest as
 * rounded solids along their bones and the head as a ball, drawn back to front by their
 * depth toward the camera, so any turn of the body or the camera reads.
 */
function renderBodySolid(guide, pose, { id, arrowDir, label }) {
  const rig = RIGS3D[guide.rig];
  const { P, held, feet, j } = pose3d(rig, pose, guide);
  const S = project(rig);
  const s = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, S(v)]));
  const [vx, vy, vw, vh] = viewBoxOf(rig, guide);
  const mint = `url(#${id}-mint)`;
  const far = `url(#${id}-far)`;
  const deep = (...ps) => ps.reduce((a, p) => a + towardCamera(p), 0) / ps.length;
  // A limb is ordered by its middle and its nearer end, so a shin resting across a thigh
  // (a crossed ankle) is drawn over it.
  const limb = (a, b) => (deep(a, b) + Math.max(towardCamera(a), towardCamera(b))) / 2;
  const items = [];
  const add = (d, svg) => items.push([d, svg]);
  for (const side of ['far', 'near']) {
    const fill = side === 'near' ? mint : far;
    const bias = side === 'near' ? 0.5 : -0.5;
    const hip = P[`${side}Hip`];
    const knee = P[`${side}Knee`];
    const ankle = P[`${side}Ankle`];
    const { fd, sn } = feet[side];
    const heel = v3.add(ankle, v3.add(v3.mul(fd, -3), v3.mul(sn, 2.5)));
    const toe = v3.add(ankle, v3.add(v3.mul(fd, 17), v3.mul(sn, 3)));
    add(limb(hip, knee) + bias, shape(limbPath(S(hip), S(knee), 7.5, 5.4, { bulgeL: 1, bulgeR: 1 }), fill));
    add(limb(knee, ankle) + bias, [
      shape(limbPath(S(knee), S(ankle), 5.3, 3.4, { bulgeL: 1, bulgeR: 1, at: 0.3 }), fill),
      shape(limbPath(S(heel), S(toe), 3.8, 2.6), fill),
      ball(S(ankle), 3, fill),
      ball(S(knee), 4.6, fill),
    ].join(''));
    const sh = P[`${side}Shoulder`];
    const el = P[`${side}Elbow`];
    const hand = P[`${side}Hand`];
    add(limb(sh, el) + bias, shape(limbPath(S(sh), S(el), 5.6, 4.4, { bulgeL: 0.8, bulgeR: 0.8, at: 0.45 }), fill) + ball(S(sh), 5.6, fill));
    const fist = fistAt(S(el), S(hand), fill);
    const w = held.find((h) => h.id === 'dumbbell-v1' && h.owner === side);
    add(limb(el, hand) + bias, shape(limbPath(S(el), S(hand), 4.6, 3.1, { bulgeL: 0.6, bulgeR: 0.6, at: 0.3 }), fill) + ball(S(el), 3.8, fill) + (w ? dumbbell3d(rig, w.center, w.axis, { grip: `<g class="g-grip">${fist}</g>` }) : fist));
  }
  const bell = held.find((h) => h.id === 'kettlebell-v1');
  if (bell) add(deep(bell.center) - 1, kettlebell3d(rig, bell));
  // Pelvis, waist and chest along the spine (bent at the waist when the spine rounds).
  const low = P.waistTop || v3.add(P.hip, v3.mul(v3.sub(P.shoulderC, P.hip), 0.5));
  const lowDir = v3.unit(v3.sub(low, P.hip));
  const upDir = v3.unit(v3.sub(P.shoulderC, low));
  const onLow = (y) => v3.add(P.hip, v3.mul(lowDir, y));
  const onUp = (y) => v3.add(low, v3.mul(upDir, y - 27));
  add(deep(onLow(-4), onLow(12)), shape(limbPath(S(onLow(-4)), S(onLow(12)), 12, 10, { bulgeL: 0.5, bulgeR: 0.5 }), mint));
  add(deep(onLow(10), onUp(30)), shape(limbPath(S(onLow(10)), S(onUp(30)), 10, 10.5, { bulgeL: 0.6, bulgeR: 0.6 }), mint));
  add(deep(onUp(28), onUp(52)), shape(limbPath(S(onUp(28)), S(onUp(52)), 12, 13, { bulgeL: 1, bulgeR: 1.2, at: 0.6 }), mint));
  const headC = v3.add(P.neck, v3.mul(v3.unit(v3.sub(P.head, P.neck)), 10));
  add(deep(P.shoulderC, P.neck), shape(limbPath(S(P.shoulderC), S(P.neck), 4.5, 4), mint));
  const hc = S(headC);
  add(deep(headC), `<ellipse class="g-body" cx="${r1(hc[0])}" cy="${r1(hc[1])}" rx="9.5" ry="9.5" fill="${mint}" stroke="${C.edge}" stroke-width="1.3"/>`);
  if ((guide.equipment || []).includes('medicine-ball-v1')) {
    const c = medBallAt(j);
    // A hand resting on top of the ball is drawn over it.
    add(deep(c) - BODY_PROPS['medicine-ball-v1'].radius, medicineBall(rig, c));
  }
  items.sort((a, b) => a[0] - b[0]);
  const parts = [
    `<defs><linearGradient id="${id}-mint" gradientUnits="userSpaceOnUse" x1="${vx}" y1="${vy}" x2="${vx + vw * 0.8}" y2="${vy + vh}"><stop offset="0" stop-color="#b4ffdc"/><stop offset="0.45" stop-color="#6ef3b4"/><stop offset="1" stop-color="#2fd98a"/></linearGradient><linearGradient id="${id}-far" gradientUnits="userSpaceOnUse" x1="${vx}" y1="${vy}" x2="${vx + vw * 0.8}" y2="${vy + vh}"><stop offset="0" stop-color="#5fd6a0"/><stop offset="1" stop-color="#1e9a62"/></linearGradient></defs>`,
    `<path class="g-ground" d="M${solidShadow(rig, P).map(pt).join(' L')} Z" fill="${C.ground}"/>`,
    bodyPropParts(rig, guide, 'back', j),
    ...items.map((x) => x[1]),
    bodyPropParts(rig, guide, 'front', j),
    arrowDir ? arrowStraight(s[arrowOf(rig, guide).at || rig.arrowAt] || s.hip, arrowDir, arrowOf(rig, guide).dx) : '',
  ];
  const title = label ? `<title>${label.replace(/[<&]/g, '')}</title>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="guide-figure" viewBox="${vx} ${vy} ${vw} ${vh}" role="img"${label ? ` aria-label="${label.replace(/"/g, '&quot;')}"` : ''}>${title}${parts.join('')}</svg>`;
}

/**
 * The shadow of a solid body (#305): an oval on the floor under the middle of the body, seen
 * through the camera, so a hand or forearm on the floor toward the camera sits on it.
 */
function solidShadow(rig, P) {
  const S = project(rig);
  const pts = [P.hip, P.shoulderC, P.nearAnkle, P.farAnkle, P.nearHand, P.farHand];
  const xs = pts.map((p) => p[0]);
  const zs = pts.map((p) => p[2]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const rx = (Math.max(...xs) - Math.min(...xs)) / 2 + 16;
  const rz = Math.max(18, (Math.max(...zs) - Math.min(...zs)) / 2 + 12);
  return Array.from({ length: 24 }, (_, k) => { const a = (k / 24) * Math.PI * 2; return S([cx + rx * Math.cos(a), 0, cz + rz * Math.sin(a)]); });
}

/** A medicine ball (#305): a dark rubber ball with a seam, at its centre. */
function medicineBall(rig, c) {
  const S = project(rig);
  const p = S(c);
  const R = BODY_PROPS['medicine-ball-v1'].radius;
  return `<g class="g-ball"><circle cx="${r1(p[0])}" cy="${r1(p[1])}" r="${R}" fill="#4b5462" stroke="#1f252d" stroke-width="1.3"/><path d="M${r1(p[0] - R)} ${r1(p[1])} Q${r1(p[0])} ${r1(p[1] + R * 0.55)} ${r1(p[0] + R)} ${r1(p[1])}" fill="none" stroke="#c9a227" stroke-width="1.6"/><circle cx="${r1(p[0] - R * 0.35)}" cy="${r1(p[1] - R * 0.4)}" r="${r1(R * 0.28)}" fill="#8792a0" opacity="0.5"/></g>`;
}

function render3d(guide, pose, { id, arrowDir, label }) {
  if (guide.rig === 'standing-front-v1') return viewOf(guide, () => renderFront(guide, pose, { id, arrowDir, label }));
  if (bodySolid(guide)) return viewOf(guide, () => renderBodySolid(guide, pose, { id, arrowDir, label }));
  const rig = RIGS3D[guide.rig];
  const { P, held, feet, legs } = pose3d(rig, pose, guide);
  const S = project(rig);
  const s = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, S(v)]));
  const [vx, vy, vw, vh] = viewBoxOf(rig, guide);
  const bar = held.find((h) => h.id === 'barbell-v1' || h.id === 'barbell-back-v1' || h.id === 'ez-bar-v1');
  const ez = !!bar && bar.id === 'ez-bar-v1';
  const machine = held.find((h) => SEATED[h.id]);
  const MP = machine ? { ...P, handle: machine.center, handleKind: machine.kind, grip: machine.grip } : P;
  const mint = `url(#${id}-mint)`;
  const far = `url(#${id}-far)`;
  // The torso leans along the spine as it appears in the picture.
  const sp = [s.shoulderC[0] - s.hip[0], s.shoulderC[1] - s.hip[1]];
  const lean = (Math.atan2(sp[0], -sp[1]) * 180) / Math.PI;
  // A rounded spine (#327): pelvis and waist along the lower half, chest along the upper.
  const leanOf = (a, b) => (Math.atan2(b[0] - a[0], -(b[1] - a[1])) * 180) / Math.PI;
  const T = s.waistTop ? frame(s.hip, leanOf(s.hip, s.waistTop)) : frame(s.hip, lean);
  const TC = s.waistTop ? ((f) => ([x, y]) => f([x, y - B27]))(frame(s.waistTop, leanOf(s.waistTop, s.shoulderC))) : T;
  // body-side-v1 (#346) turns the head on its own from the line of the chest.
  const H = frame(s.neck, s.head ? leanOf(s.neck, s.head) : s.waistTop ? leanOf(s.waistTop, s.shoulderC) : lean);
  const eq = guide.equipment || [];
  const footDir = (side) => (guide.rig === 'hinge-bench-side-v1' && side === 'far' ? -1 : 1);
  const leg = (side, fill) => [
    shape(limbPath(s[`${side}Hip`], s[`${side}Knee`], side === 'far' ? 7 : 7.5, side === 'far' ? 5.2 : 5.4, { bulgeL: 0.9, bulgeR: 1.2 }), fill),
    shape(limbPath(s[`${side}Knee`], s[`${side}Ankle`], side === 'far' ? 5 : 5.3, side === 'far' ? 3.2 : 3.4, { bulgeL: 0.5, bulgeR: 1.6, at: 0.3 }), fill),
    feet && feet.free ? footFree(s[`${side}Ankle`], feet[side].fd, feet[side].sn, fill) : footShape(s[`${side}Ankle`], feet ? feet[side].dir : footDir(side), fill, feet ? feet[side].tilt : 0),
    ball(s[`${side}Ankle`], 3, fill),
    ball(s[`${side}Knee`], 4.6, fill),
  ].join('');
  const arm = (side, fill) => [
    shape(limbPath(s[`${side}Shoulder`], s[`${side}Elbow`], 5.6, 4.4, { bulgeL: 0.4, bulgeR: 1.3, at: 0.45 }), fill),
    ball(s[`${side}Shoulder`], 5.4, fill),
    shape(limbPath(s[`${side}Elbow`], s[`${side}Wrist`] || s[`${side}Hand`], 4.6, 3.1, { bulgeL: 0.9, bulgeR: 0.4, at: 0.3 }), fill),
    ball(s[`${side}Elbow`], 3.8, fill),
  ].join('');
  // With a wrist (#322), the fist points along the hand rather than the forearm.
  const fistBase = (side) => {
    const w = s[`${side}Wrist`];
    if (!w) return s[`${side}Elbow`];
    const h = s[`${side}Hand`];
    const d = Math.hypot(h[0] - w[0], h[1] - w[1]) || 1;
    return [h[0] - ((h[0] - w[0]) / d) * BODY.forearm, h[1] - ((h[1] - w[1]) / d) * BODY.forearm];
  };
  const weight = (side) => held.find((h) => h.id !== 'dumbbell-goblet-v1' && !ASSIST[h.id] && !SEATED[h.id] && !FRONT_CABLE_IDS.includes(h.id) && (h.hand === P[`${side}Hand`] || h.owner === side));
  const weights = (side) => {
    const h = weight(side);
    return h && h.id === 'kettlebell-v1' ? kettlebell3d(rig, h) : '';
  };
  const grip = (side, fill) => {
    const fist = fistAt(fistBase(side), s[`${side}Hand`], fill);
    const h = weight(side);
    // A dumbbell's fist wraps over the handle, in front of the far plate and behind
    // the near one, so the near plate is never drawn under the hand (#355, #366, #369).
    return h && h.id !== 'kettlebell-v1' ? dumbbell3d(rig, h.center, h.axis, { ...(h.half ? { half: h.half } : {}), ...(h.plate ? { plate: h.plate } : {}), grip: `<g class="g-grip">${fist}</g>` }) : fist;
  };
  const goblet = held.find((h) => h.id === 'dumbbell-goblet-v1');
  const swingBell = held.find((h) => h.id === 'kettlebell-two-hand-v1');
  const kbGoblet = held.find((h) => h.id === 'kettlebell-goblet-v1');
  const cable = held.find((h) => h.id === 'cable-low-v1');
  const highCable = held.find((h) => FRONT_CABLE_IDS.includes(h.id));
  const loose = held.find((h) => h.loose);
  const curlMachine = held.find((h) => ARM_MACHINES.includes(h.id));
  const assistDip = held.find((h) => ASSIST[h.id]);
  // A Smith bar on the bench rigs (#318): its rails stand at the bar, one each side.
  const supineSmith = (guide.rig === 'supine-barbell-v1' || guide.rig === 'seated-bench-v1') && eq.includes('smith-v1') && bar ? bar.center[0] : null;
  const nearGripZ = bar ? Math.abs(P.nearHand[2] - bar.center[2]) : 0;
  const parts = [
    `<defs><linearGradient id="${id}-mint" gradientUnits="userSpaceOnUse" x1="${vx}" y1="${vy}" x2="${vx + vw * 0.8}" y2="${vy + vh}"><stop offset="0" stop-color="#b4ffdc"/><stop offset="0.45" stop-color="#6ef3b4"/><stop offset="1" stop-color="#2fd98a"/></linearGradient><linearGradient id="${id}-far" gradientUnits="userSpaceOnUse" x1="${vx}" y1="${vy}" x2="${vx + vw * 0.8}" y2="${vy + vh}"><stop offset="0" stop-color="#5fd6a0"/><stop offset="1" stop-color="#1e9a62"/></linearGradient></defs>`,
    `<ellipse class="g-ground" cx="${r1(shadowX(s))}" cy="${r1(rig.origin[1] + 1)}" rx="${rig.shadow}" ry="3" fill="${C.ground}"/>`,
    guide.rig === 'grounded-side-v1' ? groundedFixtureParts(rig, guide) : '',
    guide.rig === 'body-side-v1' ? bodyPropParts(rig, guide, 'back', pose3d(rig, pose, guide).j) : '',
    legs ? legsParts(rig, guide, legs, P, 'back') : '',
    guide.rig === 'seated-bench-v1' ? seatParts(rig, guide) : eq.includes('flat-bench-v1') && guide.rig !== 'grounded-side-v1' && guide.rig !== 'body-side-v1' ? benchParts(rig, guide.rig === 'hinge-bench-side-v1' ? HINGE.bench : guide.rig === 'hip-thrust-side-v1' ? THRUST.bench.box : SUPINE.bench) : '',
    guide.rig === 'seated-bench-v1' && eq.includes('back-extension-v1') ? backExtensionParts(rig, P) : '',
    guide.rig === 'seated-bench-v1' && eq.includes('ab-crunch-v1') ? abCrunchParts(rig, P) : '',
    eq.includes('cable-low-v1') ? cableLowParts(rig, 'back') : '',
    highCable ? cableHighParts(rig, guide, 'back') : '',
    eq.includes('incline-bench-v1') && guide.rig.startsWith('supine-') ? inclineBenchParts(rig) : '',
    eq.includes('decline-bench-v1') ? declineBenchParts(rig) : '',
    supineSmith ? smithRail(rig, supineSmith, -1) : '',
    machine ? machineParts(rig, machine.id, MP, 'back') : '',
    assistDip ? assistDipParts(rig, assistDip, 'back') : '',
    bar ? barbellHalf(rig, bar.center, -1, ez ? { ez } : {}) : '',
    leg('far', far),
    cable ? cableLowParts(rig, 'front', cable) : '',
    weights('far'),
    curlMachine ? curlMachineParts(rig, curlMachine, -1) : '',
    arm('far', far),
    grip('far', far),
    guide.rig === 'seated-bench-v1' ? seatParts(rig, guide, 'pad') : '',
    assistDip ? assistDipParts(rig, assistDip, 'pad') : '',
    // A swung kettlebell travels between the legs, so the near leg covers it on the backswing.
    swingBell ? kettlebell3d(rig, swingBell) : '',
    leg('near', mint),
    machine ? machineParts(rig, machine.id, MP, 'pad') : '',
    shape(smooth([[-12, 4], [-12.5, -3], [-8, -9], [4, -10], [11, -4], [11.5, 3], [5, 6], [-6, 6]].map(T)), mint),
    shape(smooth([[-8, 20], [-9.5, 9], [-8, 3], [8, 3], [10, 10], [8, 20]].map(T)), mint),
    shape(smooth([[-10, 50], [-12.5, 40], [-10.5, 28], [-8, 17], [7, 17], [13, 26], [16.5, 38], [13.5, 50], [5, 58], [-6, 57]].map(TC)), mint),
    shape(limbPath(H([0, -6]), H([1.5, 3]), 4.6, 4), mint),
    shape(smooth([[-8, 5], [-10, 13], [-6, 21], [2, 23.5], [9, 19], [11, 11], [9.5, 4], [4, 0], [-3, 0]].map(H)), mint),
    legs ? legsParts(rig, guide, legs, P, 'over') : '',
    arm('near', mint),
    highCable ? cableHighParts(rig, guide, 'front', highCable) : '',
    // A goblet hold sits in front of the arm, cupped by the fists drawn over it.
    goblet ? dumbbell3d(rig, goblet.center, goblet.axis, { half: 9, plate: 8 }) : '',
    kbGoblet ? kettlebell3d(rig, kbGoblet) : '',
    loose ? dumbbell3d(rig, loose.center, loose.axis, { half: 9 }) : '',
    weights('near'),
    // The bar passes through the near hand, and the near plates are closer to the
    // camera than the hand, so: the bar up to the hand, then the hand, then the rest.
    bar ? barbellHalf(rig, bar.center, 1, { to: nearGripZ, ...(ez ? { ez } : {}) }) : '',
    machine ? machineParts(rig, machine.id, MP, 'front') : '',
    assistDip ? assistDipParts(rig, assistDip, 'front') : '',
    curlMachine ? curlMachineParts(rig, curlMachine, 0) : '',
    bar ? `<g class="g-fist">${grip('near', mint)}</g>` : grip('near', mint),
    curlMachine ? curlMachineParts(rig, curlMachine, 1) : '',
    supineSmith ? smithRail(rig, supineSmith, 1) : '',
    bar ? barbellHalf(rig, bar.center, 1, { from: nearGripZ, ...(ez ? { ez } : {}) }) : '',
    legs ? legsParts(rig, guide, legs, P, 'front') : '',
    guide.rig === 'body-side-v1' ? bodyPropParts(rig, guide, 'front', pose3d(rig, pose, guide).j) : '',
    guide.rig === 'seated-bench-v1' && eq.includes('ab-crunch-v1') ? abCrunchParts(rig, P, 'front') : '',
    arrowDir ? arrowStraight(s[arrowOf(rig, guide).at || rig.arrowAt] || s.hip, arrowDir, arrowOf(rig, guide).dx) : '',
  ];
  const title = label ? `<title>${label.replace(/[<&]/g, '')}</title>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="guide-figure" viewBox="${vx} ${vy} ${vw} ${vh}" role="img"${label ? ` aria-label="${label.replace(/"/g, '&quot;')}"` : ''}>${title}${parts.join('')}</svg>`;
}

/**
 * The standing figure seen from the front three-quarter (#362): the same mint mannequin,
 * with its pelvis, waist, chest and head drawn in the body's frontal plane. Arms and
 * weights are drawn in front of or behind the body by their depth.
 */
function renderFront(guide, pose, { id, arrowDir, label }) {
  const rig = RIGS3D[guide.rig];
  const j = { ...rig.defaults, ...pose };
  const { P, held } = pose3d(rig, pose, guide);
  const eq = guide.equipment || [];
  const S = project(rig);
  const s = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, S(v)]));
  const [vx, vy, vw, vh] = viewBoxOf(rig, guide);
  const mint = `url(#${id}-mint)`;
  const far = `url(#${id}-far)`;
  // The pelvis keeps the lean only; a side bend or twist (#327) turns the waist half way
  // and the chest, neck and head all the way.
  const chestF = frontFrame(j.torso, j.bend, j.twist);
  const waistF = frontFrame(j.torso, j.bend / 2, j.twist / 2);
  const pelvisF = frontFrame(j.torso, 0, 0);
  const { u } = chestF;
  const bodyIn = (F) => (x, y, z = 0) => S(v3.add(P.hip, v3.add(v3.mul(F.L, x), v3.add(v3.mul(F.u, y), v3.mul(F.f, z)))));
  const body = bodyIn(chestF);
  // The head keeps its face to the camera when the chest twists (#327), so it never thins.
  const faceL = frontFrame(j.torso, j.bend, 0).L;
  const head = (x, y) => S(v3.add(P.hip, v3.add(v3.mul(chestF.u, 72 + y), v3.mul(faceL, x))));
  const outline = (pts, F = chestF) => smooth(pts.map(([x, y]) => bodyIn(F)(x, y)));
  // Toes turned out in a wide stance (#324).
  const ct = Math.cos(rad(j.turnout));
  const st = Math.sin(rad(j.turnout));
  const hang = held.find((h) => h.id === 'dumbbell-goblet-v1');
  const kneel = guide.stance === 'kneel';
  const leg = (side, fill) => [
    shape(limbPath(s[`${side}Hip`], s[`${side}Knee`], 7.5, 5.4, { bulgeL: 1, bulgeR: 1 }), fill),
    shape(limbPath(s[`${side}Knee`], s[`${side}Ankle`], 5.3, 3.4, { bulgeL: 1, bulgeR: 1, at: 0.3 }), fill),
    // A foot pointing toward the camera, or, kneeling, away from it.
    shape(smooth([[-4.5, 0, -3], [4.5, 0, -3], [5, 0, 10], [0, 0, 17], [-5, 0, 10]].map(([x, y, z]) => [x, y, kneel ? -z : z]).map(([x, y, z]) => S(v3.add(P[`${side}Ankle`], [x * ct + (side === 'near' ? -1 : 1) * z * st, y - 2, z * ct - (side === 'near' ? -1 : 1) * x * st])))), fill),
    ball(s[`${side}Knee`], 4.6, fill),
  ].join('');
  const arm = (side, fill) => [
    shape(limbPath(s[`${side}Shoulder`], s[`${side}Elbow`], 5.6, 4.4, { bulgeL: 0.8, bulgeR: 0.8, at: 0.45 }), fill),
    ball(s[`${side}Shoulder`], 5.6, fill),
    shape(limbPath(s[`${side}Elbow`], s[`${side}Hand`], 4.6, 3.1, { bulgeL: 0.6, bulgeR: 0.6, at: 0.3 }), fill),
    ball(s[`${side}Elbow`], 3.8, fill),
  ].join('');
  const fist = (side, fill) => fistAt(s[`${side}Elbow`], s[`${side}Hand`], fill);
  const weightOf = (side) => held.find((h) => (h.id === 'dumbbell-v1' || h.id === 'dumbbell-pair-v1') && h.hand === P[`${side}Hand`]);
  const crossover = held.filter((h) => CROSSOVER_IDS.includes(h.id));
  const crossZ = crossoverZ(guide);
  const crossY = !crossover.length ? CROSSOVER.pulley : crossover[0].id === 'cable-crossover-low-v1' ? CROSSOVER.low : crossover[0].id === 'cable-crossover-high-v1' ? CROSSOVER.high : CROSSOVER.pulley;
  // Near column at -x (the figure's near side), far column at +x. Crossed cables run to
  // the opposite column.
  const crossPulley = (side) => [(side === 'near' ? -1 : 1) * (CROSSOVER.x - 6), crossY, crossZ];
  const crossColumns = () => ['far', 'near'].map((side) => {
    const x = (side === 'near' ? -1 : 1) * CROSSOVER.x;
    return `<g class="g-machine">${orientedBox(rig, [x - 5, 0, crossZ - 8], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [10, CROSSOVER.top, 16], { top: '#8c96a1', front: '#6d7782', side: '#5b646e' }, '#454d56')}<path d="${disc3d(rig, crossPulley(side), [0, 0, 1], 5)}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1"/></g>`;
  }).join('');
  const cableLine = (from, to, col = C.metalEdge, w = 1.4, grip = true) => {
    const a = S(from);
    const b = S(to);
    return `<g class="g-cable"><line x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(b[0])}" y2="${r1(b[1])}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>${grip ? `<circle cx="${r1(b[0])}" cy="${r1(b[1])}" r="3" fill="${C.handle}"/>` : ''}</g>`;
  };
  const crossLines = () => crossover.map((h) => cableLine(crossPulley(guide.cables === 'crossed' ? (h.side === 'near' ? 'far' : 'near') : h.side), h.hand)).join('');
  const lowSide = held.find((h) => h.id === 'cable-side-low-v1');
  const lowSideColumn = () => `<g class="g-machine">${orientedBox(rig, [CABLE_SIDE_LOW.x, 0, -8], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [10, CABLE_SIDE_LOW.top, 16], { top: '#8c96a1', front: '#6d7782', side: '#5b646e' }, '#454d56')}<path d="${disc3d(rig, CABLE_SIDE_LOW.pulley, [0, 0, 1], 5)}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1"/></g>`;
  const bands = held.filter((h) => ['band-floor-v1', 'band-behind-v1', 'band-hands-v1'].includes(h.id));
  // A band anchored behind the chest runs back past the body: the stretch in front of the
  // chest is drawn over it, the rest behind.
  const bandLines = (layer) => {
    if (!bands.length) return '';
    if (bands[0].id === 'band-behind-v1') {
      const chestZ = P.shoulderC[2] + 8;
      return bands.map((h) => {
        const a = h.hand;
        const t = a[2] > chestZ ? (a[2] - chestZ) / (a[2] - BAND_BEHIND[2]) : 0;
        const cut = v3.add(a, v3.mul(v3.sub(BAND_BEHIND, a), t));
        return layer === 'back' ? cableLine(BAND_BEHIND, cut, C.band, 2.6, false) : t > 0 ? cableLine(cut, a, C.band, 2.6, false) : '';
      }).join('');
    }
    if (layer === 'back') return '';
    if (bands[0].id === 'band-hands-v1') return cableLine(P.nearHand, P.farHand, C.band, 3, false);
    return bands.map((h) => cableLine(h.id === 'band-floor-v1' ? v3.add(P[`${h.side}Ankle`], [0, -2, 6]) : BAND_BEHIND, h.hand, C.band, 2.6, false)).join('');
  };
  const bandPost = () => (bands.length && bands[0].id === 'band-behind-v1' ? `<g class="g-machine">${orientedBox(rig, [BAND_BEHIND[0] - 4, 0, BAND_BEHIND[2] - 4], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [8, BAND_BEHIND[1] + 10, 8], { top: '#8c96a1', front: '#6d7782', side: '#5b646e' }, '#454d56')}</g>` : '');
  const pec = held.filter((h) => h.id === 'pec-deck-v1' || h.id === 'pec-deck-reverse-v1');
  const face = held.filter((h) => h.id === 'cable-face-v1');
  // The rope's two strands meet at a knot a little ahead of the hands, then one cable runs
  // on to the pulley.
  const faceParts = () => {
    if (!face.length) return '';
    const mid = v3.mul(v3.add(P.nearHand, P.farHand), 0.5);
    const knot = v3.add(mid, v3.mul(v3.unit(v3.sub(CABLE_FACE, mid)), 14));
    const post = cableLine([0, 0, CABLE_FACE[2] + 4], v3.add(CABLE_FACE, [0, 12, 4]), '#6d7782', 6, false);
    const pulley = `<path d="${disc3d(rig, CABLE_FACE, [1, 0, 0], 5)}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1"/>`;
    return `<g class="g-cable">${post}${pulley}${cableLine(CABLE_FACE, knot, C.metalEdge, 1.4, false)}${cableLine(knot, P.nearHand, '#c9b48a', 2.6, false)}${cableLine(knot, P.farHand, '#c9b48a', 2.6, false)}</g>`;
  };
  const padFill = { top: '#3a4450', front: '#2c343d', side: '#252c34' };
  const metal3 = { top: '#8c96a1', front: '#6d7782', side: '#5b646e' };
  const seatParts3 = () => {
    if (guide.stance !== 'seated') return '';
    const st = FRONT_SEAT.seat;
    const bench = eq.includes('flat-bench-v1');
    const z0 = bench ? -50 : st.z[0];
    return `<g class="g-bench">${orientedBox(rig, [-3, 0, (z0 + st.z[1]) / 2 - 3], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [6, FRONT_SEAT.top - 7, 6], metal3, '#454d56')}${orientedBox(rig, [st.x[0], FRONT_SEAT.top - 7, z0], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [st.x[1] - st.x[0], 7, st.z[1] - z0], padFill)}</g>`;
  };
  const pecFrame = () => {
    if (!pec.length) return '';
    const reverse = pec[0].id === 'pec-deck-reverse-v1';
    // The upright frame behind, its top beam carrying the two axles; for the regular deck
    // the back pad, drawn behind the body.
    const beam = orientedBox(rig, [-30, PEC_DECK.top - 6, -6], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [60, 6, 8], metal3, '#454d56');
    const post = orientedBox(rig, [-4, 0, -24], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [8, PEC_DECK.top, 8], metal3, '#454d56');
    const back = reverse ? '' : orientedBox(rig, [PEC_DECK.pad.x[0], PEC_DECK.pad.y[0], -17], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [PEC_DECK.pad.x[1] - PEC_DECK.pad.x[0], PEC_DECK.pad.y[1] - PEC_DECK.pad.y[0], 7], padFill);
    return `<g class="g-machine">${post}${beam}${back}</g>`;
  };
  // The reverse deck's chest pad, from the belly to just under the collarbones.
  const chestPad = () => (pec.length && pec[0].id === 'pec-deck-reverse-v1' ? `<g class="g-machine">${orientedBox(rig, [-10, 66, P.shoulderC[2] + 9], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [20, 34, 5], padFill)}</g>` : '');
  // Each lever: from the axle (above the shoulder, at handle height) to an upright handle.
  const pecLever = (side) => {
    const h = pec.find((x) => x.side === side);
    if (!h) return '';
    const top = [h.axle[0], PEC_DECK.top - 6, h.axle[2]];
    return `<g class="g-machine">${cableLine(top, h.axle, '#6d7782', 3, false)}${cableLine(h.axle, h.hand, '#8c96a1', 3.2, false)}${cableLine(v3.add(h.hand, [0, -7, 0]), v3.add(h.hand, [0, 7, 0]), C.handle, 3.5, false)}</g>`;
  };
  const sideCable = held.find((h) => h.id === 'cable-side-v1');
  const metal = { top: '#8c96a1', front: '#6d7782', side: '#5b646e' };
  const sideColumn = () => `<g class="g-machine">${orientedBox(rig, [CABLE_SIDE.x, 0, -8], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [10, CABLE_SIDE.top, 16], metal, '#454d56')}<path d="${disc3d(rig, CABLE_SIDE.pulley, [0, 0, 1], 5)}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1"/></g>`;
  const sideLine = () => {
    const a = S(CABLE_SIDE.pulley);
    const b = S(sideCable.hand);
    return `<g class="g-cable"><line x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(b[0])}" y2="${r1(b[1])}" stroke="${C.metalEdge}" stroke-width="1.4"/><circle cx="${r1(b[0])}" cy="${r1(b[1])}" r="3" fill="${C.handle}"/></g>`;
  };
  const bar = held.find((h) => h.id === 'barbell-v1');
  const barParts = () => {
    if (!bar) return '';
    const S2 = (d) => S(v3.add(bar.center, v3.mul(bar.axis, d)));
    const line = (a, b, w, col) => `<line x1="${r1(S2(a)[0])}" y1="${r1(S2(a)[1])}" x2="${r1(S2(b)[0])}" y2="${r1(S2(b)[1])}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
    const plate = (d, fill) => `<path class="g-metal" d="${disc3d(rig, v3.add(bar.center, v3.mul(bar.axis, d)), bar.axis, BAR.plate)}" fill="${fill}" stroke="${C.metalEdge}" stroke-width="1.1"/>`;
    return `<g class="g-barbell">${line(-BAR.plateIn, BAR.plateIn, 3.2, C.handle)}${plate(-BAR.plateOut, C.metalDark)}${plate(-BAR.plateIn, C.metal)}${plate(BAR.plateIn, C.metal)}${plate(BAR.plateOut, C.metalDark)}${line(-BAR.half, -BAR.plateIn + 2, 4.6, C.metalEdge)}${line(BAR.plateIn - 2, BAR.half, 4.6, C.metalEdge)}</g>`;
  };
  // The cable column (#327): beside, behind or (a low floor pulley) in front of the figure.
  const col = held.find((h) => h.id === 'cable-column-v1');
  const columnParts = () => {
    if (!col) return '';
    const [px, py, pz] = col.pulley;
    const box = columnBox(guide);
    const axis = Math.abs(pz) > 1 && Math.abs(px) < 30 ? [1, 0, 0] : [0, 0, 1];
    return `<g class="g-machine">${orientedBox(rig, box.at, [[1, 0, 0], [0, 1, 0], [0, 0, 1]], box.size, metal3, '#454d56')}<path d="${disc3d(rig, [px, py, pz], axis, 5)}" fill="${C.metal}" stroke="${C.metalEdge}" stroke-width="1"/></g>`;
  };
  const columnCable = () => {
    if (!col) return '';
    if (col.handle !== 'bar') return cableLine(col.pulley, col.hand);
    const a = S(v3.add(col.center, v3.mul(col.axis, -col.half)));
    const b = S(v3.add(col.center, v3.mul(col.axis, col.half)));
    return `${cableLine(col.pulley, col.center, C.metalEdge, 1.4, false)}<g class="g-barbell"><line x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(b[0])}" y2="${r1(b[1])}" stroke="${C.handle}" stroke-width="3.4" stroke-linecap="round"/></g>`;
  };
  // A loop band round both legs (#327), above the knees or at the ankles: the strand in
  // front of the legs over them, the one behind under them.
  const loop = eq.includes('band-loop-v1');
  const lerp3 = (a, b, k) => v3.add(a, v3.mul(v3.sub(b, a), k));
  const loopAt = (side) => (guide.band === 'ankles' ? lerp3(P[`${side}Knee`], P[`${side}Ankle`], 0.86) : lerp3(P[`${side}Hip`], P[`${side}Knee`], 0.8));
  const loopParts = (layer) => {
    if (!loop) return '';
    const a = loopAt('near');
    const b = loopAt('far');
    const r = guide.band === 'ankles' ? 4 : 6.5;
    const dz = layer === 'front' ? r : -r;
    return cableLine(v3.add(a, [-r * 0.7, 0, dz]), v3.add(b, [r * 0.7, 0, dz]), C.band, 2.6, false);
  };
  // The seated hip machine (#327): seat and back pad, and a lever under each thigh with
  // its pad at the knee (outside to push the knees apart, inside to squeeze them).
  const hipM = eq.includes('hip-machine-v1');
  const hipMachineBase = () => {
    if (!hipM) return '';
    const H = HIP_MACHINE;
    const back = frontFrame(H.back.lean, 0, 0);
    const at = v3.add(P.hip, v3.add(v3.mul(back.u, H.back.from), v3.mul(back.f, -16)));
    const pad = orientedBox(rig, v3.add(at, [-15, 0, 0]), [[1, 0, 0], back.u, back.f], [30, H.back.to - H.back.from, 7], padFill);
    const seat = orientedBox(rig, [-20, FRONT_SEAT.top - 7, P.hip[2] - 18], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [40, 7, 30], padFill);
    const post = orientedBox(rig, [-4, 0, P.hip[2] - 22], [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [8, FRONT_SEAT.top - 7, 8], metal3, '#454d56');
    const handles = [-1, 1].map((sd) => cableLine([sd * (H.handle[0] - 2), FRONT_SEAT.top - 4, H.handle[2] - 8], [sd * H.handle[0], H.handle[1], H.handle[2]], '#6d7782', 3, false)).join('');
    return `<g class="g-machine">${post}${pad}${seat}${handles}</g>`;
  };
  const hipMachineLever = (side) => {
    if (!hipM) return '';
    const sd = side === 'near' ? -1 : 1;
    const knee = P[`${side}Knee`];
    const ankle = P[`${side}Ankle`];
    const axle = [sd * BODY.hipHalf, FRONT_SEAT.top - 9, P.hip[2]];
    const outward = guide.pads === 'inside' ? -1 : 1;
    const out = v3.unit([knee[0] - axle[0], 0, knee[2] - axle[2]]);
    const side3 = [out[2] * sd, 0, -out[0] * sd];
    const padC = v3.add(knee, v3.mul(side3, outward * (HIP_MACHINE.pad + 1.5)));
    const under = [knee[0], axle[1], knee[2]];
    const pad = orientedBox(rig, v3.add(padC, v3.add(v3.mul(out, -8), v3.add([0, -7, 0], v3.mul(side3, -2)))), [out, [0, 1, 0], side3], [16, 14, 4], padFill);
    return `<g class="g-machine">${cableLine(axle, under, '#8c96a1', 3, false)}${cableLine(under, v3.add(padC, [0, -6, 0]), '#8c96a1', 2.6, false)}${cableLine(v3.add(ankle, v3.mul(side3, -5)), v3.add(ankle, v3.mul(side3, 5)), C.handle, 3, false)}${pad}</g>`;
  };
  // Depth toward the camera: arms whose elbow and hand are behind the body go first.
  const depth = (side) => (towardCamera(P[`${side}Elbow`]) + towardCamera(P[`${side}Hand`])) / 2 - towardCamera(P.shoulderC);
  // The side nearer the camera is drawn last and brighter.
  const closer = towardCamera([-1, 0, 0.01]) >= 0 ? 'near' : 'far';
  const farther = closer === 'near' ? 'far' : 'near';
  const sides = [farther, closer].sort((a, b) => depth(a) - depth(b));
  const armWith = (side) => {
    const fill = side === closer ? mint : far;
    const w = weightOf(side);
    // The fist sits between the dumbbell's plates: the far plate behind it, the near one in front (#355).
    return arm(side, fill) + (w ? dumbbell3d(rig, w.center, w.axis, { grip: `<g class="g-grip">${fist(side, fill)}</g>` }) : fist(side, fill));
  };
  // From a turned camera the flat cut-outs would be seen edge on, so the pelvis, torso and
  // head are drawn as rounded solids along the spine instead (#317).
  const solidBody = () => {
    const at = (y) => S(v3.add(P.hip, v3.mul(u, y)));
    const headC = S(v3.add(P.hip, v3.mul(u, 72)));
    return [
      shape(limbPath(at(-4), at(12), 12, 10, { bulgeL: 0.5, bulgeR: 0.5 }), mint),
      shape(limbPath(at(10), at(30), 10, 10.5, { bulgeL: 0.6, bulgeR: 0.6 }), mint),
      shape(limbPath(at(28), at(52), 12, 13, { bulgeL: 1, bulgeR: 1.2, at: 0.6 }), mint),
      shape(limbPath(at(53), at(62), 4.5, 4), mint),
      `<ellipse class="g-body" cx="${r1(headC[0])}" cy="${r1(headC[1])}" rx="9.5" ry="9.5" fill="${mint}" stroke="${C.edge}" stroke-width="1.3"/>`,
    ];
  };
  const behind = sides.filter((sd) => depth(sd) < -6);
  const before = sides.filter((sd) => depth(sd) >= -6);
  const parts = [
    `<defs><linearGradient id="${id}-mint" gradientUnits="userSpaceOnUse" x1="${vx}" y1="${vy}" x2="${vx + vw * 0.8}" y2="${vy + vh}"><stop offset="0" stop-color="#b4ffdc"/><stop offset="0.45" stop-color="#6ef3b4"/><stop offset="1" stop-color="#2fd98a"/></linearGradient><linearGradient id="${id}-far" gradientUnits="userSpaceOnUse" x1="${vx}" y1="${vy}" x2="${vx + vw * 0.8}" y2="${vy + vh}"><stop offset="0" stop-color="#5fd6a0"/><stop offset="1" stop-color="#1e9a62"/></linearGradient></defs>`,
    `<ellipse class="g-ground" cx="${r1(shadowX(s))}" cy="${r1(rig.origin[1] + 1)}" rx="${rig.shadow}" ry="3" fill="${C.ground}"/>`,
    sideCable ? sideColumn() : '',
    lowSide ? lowSideColumn() : '',
    crossover.length ? crossColumns() : '',
    bandPost(),
    bandLines('back'),
    pecFrame(),
    hipM ? hipMachineBase() : seatParts3(),
    col && col.pulley[2] <= 0 ? columnParts() : '',
    loopParts('back'),
    ...behind.map((sd) => pecLever(sd) + armWith(sd)),
    leg(farther, far),
    hipMachineLever(farther),
    leg(closer, mint),
    hipMachineLever(closer),
    loopParts('front'),
    ...(YAW > 30 ? solidBody() : [
    // Pelvis, waist and chest in the frontal plane, with mannequin seams.
    shape(outline([[-13, -7], [-14, 3], [-10, 10], [10, 10], [14, 3], [13, -7], [6, -10], [-6, -10]], pelvisF), mint),
    shape(outline([[-10, 11], [-11, 21], [-9, 28], [9, 28], [11, 21], [10, 11]], waistF), mint),
    shape(outline([[-11, 27], [-14, 37], [-17, 47], [-15, 53], [-6, 56], [6, 56], [15, 53], [17, 47], [14, 37], [11, 27]]), mint),
    shape(limbPath(body(0, 54), body(0, 62), 4.5, 4), mint),
    shape(smooth(Array.from({ length: 12 }, (_, k) => { const a = (k / 12) * Math.PI * 2; return head(Math.cos(a) * 8, Math.sin(a) * 10.5); })), mint),
    ]),
    barParts(),
    // The hanging dumbbell is in front of the hips, under the hands that hold it.
    hang ? dumbbell3d(rig, hang.center, hang.axis, { half: 9, plate: 8 }) : '',
    chestPad(),
    ...before.map((sd) => pecLever(sd) + armWith(sd)),
    // The cable crosses in front of the body to the near hand.
    sideCable ? sideLine() : '',
    lowSide ? cableLine(CABLE_SIDE_LOW.pulley, lowSide.hand) : '',
    crossLines(),
    col && col.pulley[2] > 0 ? columnParts() : '',
    columnCable(),
    bandLines('front'),
    faceParts(),
    arrowDir ? arrowStraight(s[rig.arrowAt] || s.hip, arrowDir, arrowOf(rig, guide).dx) : '',
  ];
  const title = label ? `<title>${label.replace(/[<&]/g, '')}</title>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="guide-figure" viewBox="${vx} ${vy} ${vw} ${vh}" role="img"${label ? ` aria-label="${label.replace(/"/g, '&quot;')}"` : ''}>${title}${parts.join('')}</svg>`;
}

/** The crossover's columns stand behind a split stance (#317), level with the body otherwise. */
const crossoverZ = (guide) => (guide && guide.stance === 'split' ? CROSSOVER.behind : 0);

/**
 * Where the movement arrow sits beside the hand, and whether the framing makes room for
 * it. The rig sets it; the wrist curls, the curl machine and the cable crossover (#322)
 * always frame it, and the crossover puts it inside the near hand, clear of the column.
 */
function arrowOf(rig, guide) {
  const eq = (guide && guide.equipment) || [];
  // body-side-v1 (#346): the guide says where the arrow goes, beside one of the body's points.
  if (guide && guide.rig === 'body-side-v1') return { dx: typeof guide.arrow_dx === 'number' ? guide.arrow_dx : rig.arrowDx, fit: true, at: guide.arrow_at || rig.arrowAt };
  if (eq.includes('cable-crossover-v1')) return { dx: 18, fit: true };
  // From the side-front the hands work across the picture; the arrow sits behind the back.
  if (guide && TURNED[guide.camera] > 30) return { dx: -26, fit: true };
  if (guide && guide.rig === 'legs-side-v1' && legMachineOf(guide)) return { ...LEGS[legMachineOf(guide)].arrow, fit: true };
  if (guide && guide.rig === 'seated-bench-v1' && (guide.rest === 'thighs' || eq.some((e) => ARM_MACHINES.includes(e)))) return { dx: rig.arrowDx ?? 20, fit: true };
  return { dx: rig.arrowDx ?? 20, fit: !!rig.arrowFit };
}

const shadowX = (s) => (s.nearAnkle[0] + s.hip[0]) / 2;

/** The bench's corners in the picture, for the fit check. */
function benchCorners(rig, b) {
  const S = project(rig);
  const out = [];
  for (const x of b.x) for (const y of [0, b.top]) for (const z of b.z) out.push(S([x, y, z]));
  return out;
}

/** Interpolate any rig's joints. */
function blend(rig, a, b, t) {
  const out = {};
  for (const k of Object.keys(rig.defaults)) {
    const x = a[k] ?? rig.defaults[k];
    const y = b[k] ?? rig.defaults[k];
    out[k] = x + (y - x) * t;
  }
  return rig.steps ? stepLift(rig, a, b, t, out) : out;
}

/**
 * Plays the whole loop in steps (every pose and nine frames between each pair)
 * and returns the worst contact drift and how far anything leaves the picture.
 * Also used by the checks to prove that weights follow the hands.
 */
export function checkLoop(guide, steps = 10, measuring = false) {
  return viewOf(guide, () => checkLoopIn(guide, steps, measuring));
}
function checkLoopIn(guide, steps, measuring) {
  const rig = RIGS3D[guide.rig];
  const S = project(rig);
  const [vx, vy, vw, vh] = measuring ? [-1e6, -1e6, 2e6, 2e6] : viewBoxOf(rig, guide);
  const res = { contact: 0, contactName: '', where: '', outside: 0, where2: '', handGap: 0, floor: 0, where3: '', sink: 0, sinkName: '', where4: '', frames: 0, box: [Infinity, Infinity, -Infinity, -Infinity] };
  const poses = guide.poses;
  // A held stretch (#348) plays into its last pose and stops: the way back is never shown.
  const moves = guide.play === 'hold' ? poses.length - 1 : poses.length;
  for (let k = 0; k < poses.length; k++) {
    for (let i = 0; i < (k < moves ? steps : 1); i++) {
      const t = i / steps;
      const pose = blend(rig, poses[k].joints, poses[(k + 1) % poses.length].joints, ease(t));
      const { P, contacts, held, rests, legs } = pose3d(rig, pose, guide);
      res.frames++;
      const where = `${poses[k].label} ${Math.round(t * 100)}% towards ${poses[(k + 1) % poses.length].label}`;
      for (const c of contacts) {
        const d = dist3(c.at, c.target);
        if (d > res.contact) Object.assign(res, { contact: d, contactName: c.name, where });
      }
      for (const r of rests || []) {
        const d = FLOOR.rest - r.at[1];
        if (d > res.sink) Object.assign(res, { sink: d, sinkName: r.name, where4: where });
      }
      for (const h of held) res.handGap = Math.max(res.handGap, h.reach !== undefined ? Math.abs(dist3(h.center, h.hand) - h.reach) : h.id === 'dumbbell-goblet-v1' ? Math.abs(dist3(h.center, h.hand) - Math.hypot(3, 10)) : dist3(h.center, h.hand));
      // Everything drawn: joints with their thickness, weights with their plates.
      const pts = Object.values(P).map((p) => [S(p), 9]);
      // The head reaches about 24 units past the neck.
      pts.push([S(v3.add(P.neck, v3.mul(v3.unit(v3.sub(P.neck, P.shoulderC)), 13))), 13]);
      for (const h of held) {
        const isBar = h.id === 'barbell-v1' || h.id === 'barbell-back-v1' || h.id === 'ez-bar-v1';
        const reachOut = isBar ? BAR.half : SEATED[h.id] ? h.grip + 10 : h.half ? h.half + 2.2 : 12;
        for (const e of [-1, 1]) pts.push([S(v3.add(h.center, v3.mul(v3.unit(h.axis), e * reachOut))), isBar ? BAR.plate + 1 : 10]);
        // Plates rest on the floor at most; they never sink into it.
        if (isBar && BAR.plate - h.center[1] > res.floor) Object.assign(res, { floor: BAR.plate - h.center[1], where3: where, floorWhat: "barbell's plates sink" });
        if (h.id.startsWith('kettlebell') && KETTLEBELL.radius - h.center[1] > res.floor) Object.assign(res, { floor: KETTLEBELL.radius - h.center[1], where3: where, floorWhat: 'kettlebell sinks' });
      }
      const machine = held.find((h) => SEATED[h.id]);
      if (machine && SEATED[machine.id].press) {
        const M = SEATED[machine.id];
        const { pivot } = leverOf(M);
        for (const z of [-M.grip - 9, M.grip + 9]) pts.push([S([pivot[0], pivot[1] + 4, z]), 6], [S([pivot[0], 0, z]), 1]);
        if (M.press === 'stack') { const x = M.pad === 'chest' ? M.pivot[0] + 28 : -52; pts.push([S([x, 150, 12]), 1], [S([x, 0, 12]), 1]); }
        pts.push([S([SEATED.seat.x[0] - 16, 0, 16]), 1], [S([SEATED.seat.x[1], 0, 16]), 1]);
      } else if (machine) {
        const M = SEATED[machine.id];
        pts.push([S([M.pulley[0], M.pulley[1], 0]), 8], [S([92, 0, 10]), 1], [S([78, 206, 4]), 1], [S([M.pulley[0] + 6, 80, 6]), 1]);
      }
      if (guide.rig === 'grounded-side-v1') for (const c of groundedFixtureCorners(rig, guide)) pts.push([c, 1]);
      if (guide.rig === 'body-side-v1') for (const c of bodyPropCorners(rig, guide, pose)) pts.push([c, 1]);
      if (legs) for (const c of legsCorners(rig, legs, P)) pts.push([c, 1]);
      const dip = held.find((h) => ASSIST[h.id]);
      if (dip) {
        const A = ASSIST[dip.id];
        for (const z of [-A.grip - 10, A.grip + 10]) pts.push([S([A.post - 4, A.top, z]), 1], [S([A.post - 4, 0, z]), 1], [S([A.post + 4, A.top, z]), 1]);
        pts.push([S([dip.knees[0] - A.pad.back, dip.knees[1] - 12, A.pad.half]), 1], [S([A.pivot[0] - 5, 0, 8]), 1]);
      }
      const geq = guide.equipment || [];
      if (CROSSOVER_IDS.some((e) => geq.includes(e))) { const z = crossoverZ(guide); for (const x of [-CROSSOVER.x - 5, CROSSOVER.x + 5]) pts.push([S([x, 0, z - 8]), 1], [S([x, CROSSOVER.top, z + 8]), 1], [S([x, 0, z + 8]), 1], [S([x, CROSSOVER.top, z - 8]), 1]); }
      if (geq.includes('cable-side-low-v1')) pts.push([S([CABLE_SIDE_LOW.x, 0, -8]), 1], [S([CABLE_SIDE_LOW.x + 10, CABLE_SIDE_LOW.top, 8]), 1], [S([CABLE_SIDE_LOW.x + 10, 0, 8]), 1]);
      if (geq.includes('cable-face-v1')) pts.push([S([0, 0, CABLE_FACE[2] + 4]), 3], [S(v3.add(CABLE_FACE, [0, 12, 4])), 6]);
      if (geq.includes('band-behind-v1')) pts.push([S(v3.add(BAND_BEHIND, [-4, 10, -4])), 1], [S([BAND_BEHIND[0] + 4, 0, BAND_BEHIND[2] + 4]), 1]);
      if (geq.includes('pec-deck-v1') || geq.includes('pec-deck-reverse-v1')) pts.push([S([-30, PEC_DECK.top, -20]), 1], [S([30, PEC_DECK.top, -12]), 1]);
      if (guide.rig === 'standing-front-v1' && guide.stance === 'seated') { const z0 = geq.includes("flat-bench-v1") ? -50 : FRONT_SEAT.seat.z[0]; for (const x of FRONT_SEAT.seat.x) for (const z of [z0, FRONT_SEAT.seat.z[1]]) pts.push([S([x, FRONT_SEAT.top, z]), 1], [S([x, 0, z]), 1]); }
      if (geq.includes('cable-column-v1')) { const b = columnBox(guide); for (const dx of [0, b.size[0]]) for (const dy of [0, b.size[1]]) for (const dz of [0, b.size[2]]) pts.push([S(v3.add(b.at, [dx, dy, dz])), 1]); }
      if (geq.includes('hip-machine-v1')) for (const x of [-30, 30]) for (const y of [0, 110]) for (const z of [-30, 56]) pts.push([S([x, y, z]), 1]);
      if ((guide.equipment || []).includes('cable-side-v1')) pts.push([S([CABLE_SIDE.x, 0, -8]), 1], [S([CABLE_SIDE.x + 10, CABLE_SIDE.top, 8]), 1], [S([CABLE_SIDE.x + 10, 0, 8]), 1]);
      if (FRONT_CABLE_IDS.some((e) => (guide.equipment || []).includes(e))) {
        const a = cableHighAnchor(rig, guide);
        if ((guide.equipment || []).includes('cable-low-front-v1')) pts.push([S([a[0] + 14, 110, 8]), 1], [S([a[0] + 14, 0, 8]), 1]);
        // The column is drawn full height even when its pulley is at waist height (#321).
        else if (!(guide.equipment || []).includes('band-floor-v1')) pts.push([S([a[0] + 14, 0, 8]), 1], [S([a[0] + 14, CABLE_HIGH.top + 8, 8]), 1], [S([a[0], CABLE_HIGH.top + 8, -8]), 1]);
      }
      if ((guide.equipment || []).includes('cable-low-v1')) pts.push([S([CABLE_LOW.x - 8, 0, -8]), 1], [S([CABLE_LOW.x - 8, CABLE_LOW.top, 8]), 1], [S([CABLE_LOW.x + 2, CABLE_LOW.top, 8]), 1]);
      if (guide.rig === 'seated-bench-v1' && (guide.equipment || []).includes('back-extension-v1')) {
        const along = v3.unit(v3.sub(P.shoulderC, P.hip));
        const behind = [-along[1], along[0], 0];
        for (const u of [30, 52]) for (const w of [10, 18]) pts.push([S(v3.add(P.hip, v3.add(v3.mul(along, u), v3.mul(behind, w)))), 2]);
        pts.push([S(v3.add(P.hip, [-16, -10, 0])), 4], [S(v3.add(P.nearAnkle, [7, 11, 14])), 6]);
      }
      if (guide.rig === 'seated-bench-v1' && (guide.equipment || []).includes('ab-crunch-v1')) {
        const a = abCrunch(P);
        pts.push([S([AB_CRUNCH.stack.x, AB_CRUNCH.stack.h, -10]), 1], [S([AB_CRUNCH.stack.x, 0, 10]), 1], [S(a.pad), 14], [S(v3.add(a.roller, [0, 0, 14])), 6], [S(v3.add(a.pivot, [0, 0, 20])), 5]);
      }
      if (guide.rig === 'seated-bench-v1') for (const c of seatCorners(rig, guide)) pts.push([c, 1]);
      else if ((guide.equipment || []).includes('flat-bench-v1') && guide.rig !== 'grounded-side-v1' && guide.rig !== 'body-side-v1') for (const c of benchCorners(rig, guide.rig === 'hinge-bench-side-v1' ? HINGE.bench : guide.rig === 'hip-thrust-side-v1' ? THRUST.bench.box : SUPINE.bench)) pts.push([c, 1]);
      if ((guide.equipment || []).includes('incline-bench-v1') && guide.rig.startsWith('supine-')) for (const c of inclineBenchCorners(rig)) pts.push([c, 1]);
      if ((guide.equipment || []).includes('decline-bench-v1')) for (const c of declineBenchCorners(rig)) pts.push([c, 1]);
      if ((guide.rig === 'supine-barbell-v1' || guide.rig === 'seated-bench-v1') && (guide.equipment || []).includes('smith-v1')) {
        const bar = held.find((h) => h.id === 'barbell-v1');
        if (bar) for (const z of [-SMITH.z - 3, SMITH.z + 3]) pts.push([S([bar.center[0], 0, z]), 1], [S([bar.center[0], SMITH.top, z]), 1]);
      }
      const sx = shadowX(Object.fromEntries(Object.entries(P).map(([k, v]) => [k, S(v)])));
      const arrow = arrowOf(rig, guide);
      if (arrow.fit && P[arrow.at || rig.arrowAt]) {
        const a = S(P[arrow.at || rig.arrowAt]);
        pts.push([[a[0] + arrow.dx, a[1] - 14], 6], [[a[0] + arrow.dx, a[1] + 14], 6]);
      }
      if (bodySolid(guide)) for (const p of solidShadow(rig, P)) pts.push([p, 1]);
      else pts.push([[sx - rig.shadow, rig.origin[1] + 1], 3], [[sx + rig.shadow, rig.origin[1] + 1], 3]);
      for (const [p, r] of pts) {
        res.box = [Math.min(res.box[0], p[0] - r), Math.min(res.box[1], p[1] - r), Math.max(res.box[2], p[0] + r), Math.max(res.box[3], p[1] + r)];
        const o = Math.max(vx - (p[0] - r), p[0] + r - (vx + vw), vy - (p[1] - r), p[1] + r - (vy + vh));
        if (o > res.outside) Object.assign(res, { outside: o, where2: where });
      }
    }
  }
  return res;
}
