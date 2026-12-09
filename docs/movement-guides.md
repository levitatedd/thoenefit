# Movement guides

The illustrated movement guides under an exercise's **Form cues** (#256). The
dumbbell curl is the pilot (#259) and the reference for every guide after it.

## How it works

- One **rig** (a jointed figure with fixed limb lengths, camera and style) is
  drawn in code by `web/js/guides.js`. Every guide uses it, so bodies,
  proportions and the mint style never drift between exercises.
- A **guide** is a small JSON file in `web/guides/` that lists **poses** as joint
  angles. The app draws each pose from the rig and animates by moving every joint
  angle evenly from one pose to the next. Limbs never stretch, and equipment
  moves with the hand, because positions are always worked out from the angles.
- `web/guides/index.json` maps a built-in exercise **slug** to its guide file.
  Only exercises listed there get a guide. Custom exercises never do; everyone
  keeps the written cues.
- Guides are fetched when someone opens an exercise that has one. The service
  worker keeps every file the app fetches, so a guide seen once works offline
  until the next deploy clears the saved copies. Nothing is preloaded, so the
  size of the library never slows the app down.

Guides are **JSON only**: no SVG drawing, no images. New equipment or a new rig (for
example lying on a bench) is added to `web/js/guides.js` first, with a sample, then
becomes available to guides. Claude does both (#305).

## Rigs at a glance

| rig | for | camera | equipment | sample to start from |
| --- | --- | --- | --- | --- |
| `standing-side-v1` | standing, arms only | free text | `dumbbell-v1` | `web/guides/dumbbell-curl.json` |
| `grounded-side-v1` | standing, both feet planted (squats, standing holds) | `side` | `dumbbell-goblet-v1` or `dumbbell-v1` | `docs/guides/samples/goblet-squat.json` |
| `supine-bench-v1` | lying face up on a flat bench, feet on the floor | `front-three-quarter` | `flat-bench-v1`, `dumbbell-pair-v1` | `docs/guides/samples/dumbbell-bench-press.json` |
| `hinge-bench-side-v1` | hinged over a bench, braced on one hand and knee | `side-three-quarter` | `flat-bench-v1`, `dumbbell-v1` | `docs/guides/samples/one-arm-dumbbell-row.json` |
| `grounded-side-v1` with a barbell | curls, deadlifts, presses (`barbell-v1`), back squats (`barbell-back-v1`) | `side` | `barbell-v1` or `barbell-back-v1` | `barbell-curl`, `deadlift`, `overhead-press`, `back-squat` in `docs/guides/samples/` |
| `grounded-side-v1` with two dumbbells | RDLs, carries, any standing lift with a dumbbell in each hand | `side` | `dumbbell-pair-v1` | `docs/guides/samples/dumbbell-rdl.json` |
| `supine-barbell-v1` | lying face up on a flat, incline or decline bench with a barbell, free or on a Smith machine | `front-three-quarter` | `flat-bench-v1`, `incline-bench-v1` or `decline-bench-v1`, `barbell-v1`, optional `smith-v1` | `docs/guides/samples/barbell-bench-press.json` |
| `standing-front-v1` | standing, facing the camera; arms out to the side or rotating; wide-stance squats; flies and rear-delt raises (split or seated); torso twists, cable columns, band walks and hip machines (#327) | `front-three-quarter`, `side-front-three-quarter` or `front` | `dumbbell-v1`, `dumbbell-pair-v1`, `barbell-v1` or `dumbbell-goblet-v1` (one dumbbell hanging in both hands) | `dumbbell-lateral-raise` and six more in `docs/guides/samples/` |
| `seated-side-v1` | seated at a cable or pressing machine | `side` | `lat-pulldown-v1`, `seated-row-v1` a pressing machine (#318) or a row machine (#321) | `lat-pulldown`, `seated-cable-row` in `docs/guides/samples/` |
| `support-side-v1` | held up by the hands on fixed handles (#318) | `side` | `assisted-dip-v1`, `assisted-pullup-v1` (#321) | `web/guides/assisted-dip.json` |
| `hip-thrust-side-v1` | upper back on a bench or the floor, feet planted, load across the hips | `side` | `flat-bench-v1` or `floor-v1`, plus `barbell-v1` or `dumbbell-v1` | `barbell-hip-thrust`, `barbell-glute-bridge` in `docs/guides/samples/` |
| `legs-side-v1` | leg machines and calf raises (#325): leg presses, hack squat, leg curls, leg extensions, standing and seated calf raises; glute kickback machine (#327) | `side` | one of `leg-press-v1`, `leg-press-45-v1`, `hack-squat-v1`, `leg-curl-v1`, `lying-leg-curl-v1`, `band-leg-curl-v1`, `leg-extension-v1`, `bench-leg-extension-v1`, `calf-machine-v1`, `seated-calf-v1`, `calf-block-v1`, `glute-kickback-v1` | `leg-press`, `leg-curl`, `machine-calf-raise` in `web/guides/` |
| `body-side-v1` | bodyweight: standing on one or both feet, kneeling, lying or sitting on the floor, braced on a 45-degree bench, floor core work, push-ups and dips, bars, held stretches (#344 to #348); turned views, side planks, rotations and one-hand loads (#305) | `side`, `front-three-quarter`, `front`, `above` | `dumbbell-v1`, `kettlebell-v1`, `medicine-ball-v1`, `step-box-v1`, `flat-bench-v1`, `hyperextension-v1`, `decline-bench-v1`, `stability-ball-v1`, `dip-bars-v1`, `pullup-bar-v1`, `rack-bar-v1`, `captains-chair-v1`, `wall-v1`, cardio machines (#350), or none | `glute-bridge`, `pistol-squat`, `back-extension` in `web/guides/` |

All four draw the same mint mannequin with the same limb lengths. The sample
files are **rig samples, not final poses**: they prove contacts, grips and fit.
Copy the one for your setup, then write the real poses against the references.

## The rig: `standing-side-v1`

Standing figure seen from its right side, facing right (towards +x). It is
drawn as a mint mannequin: tapered limbs with a slight muscle curve, ball joints
at the shoulder, elbow, knee and ankle, a chest, waist and hip block that lean
together with `torso`, an egg-shaped head on a short neck, shaped feet, and a
closed fist on whatever is held. The far leg is drawn a little behind and darker.
All of it is worked out from the joint positions, so poses never need to know
about the drawing.

| | |
| --- | --- |
| viewBox | `44 30 168 202` (x, y, width, height) |
| ground | y = 224 |
| hip (root of the figure) | (118, 132) |
| lengths | torso 54, neck 9, upper arm 34, forearm 30, thigh 44, shin 44, foot 20 |

Joint angles, in degrees:

| joint | meaning | allowed |
| --- | --- | --- |
| `torso` | lean from straight up; positive leans forward | -15 to 45 |
| `shoulder` | upper arm from straight down; positive swings forward | -40 to 100 |
| `elbow` | bend; 0 is a straight arm | 0 to 150 |
| `wrist` | tilt of what is held; 0 is in line with the forearm | -30 to 30 |
| `hip` | thigh from straight down; positive forward | -30 to 100 |
| `knee` | bend; 0 is a straight leg | 0 to 140 |
| `supination` | grip turn: 0 palm facing the thigh, 1 palm up, -1 palm down (drawn like palm up; turning between them shows the dumbbell rotating, #368) | -1 to 1 |

A joint left out of a pose is 0. The near arm (the one shown working) holds the
equipment.

### Equipment

| id | drawn as |
| --- | --- |
| `dumbbell-v1` | A dumbbell in the near hand, handle square to the forearm. At `supination` 0 the handle is side on (a plate at each end); at 1 it is end on (one round plate); it turns smoothly between. |

## Shared-figure rigs (#261)

The three newer rigs pose the figure in 3D and draw it through a fixed camera.
Things that touch the floor or a bench are **contacts**: fixed points that the
legs or arms are solved to reach, so they stay put while everything else moves,
at every pose and every frame between poses. The checks fail a guide whose
contact drifts more than 0.05 units or whose figure or equipment leaves the
picture at any point in the loop.

World units: x forward (the figure faces +x, or its head is at −x when lying
down), y up from the floor (y = 0), z towards the camera. Lengths are the same as
the pilot: torso 54, neck 9, upper arm 34, forearm 30, thigh 44, shin 44, foot 20;
shoulders 26 apart, hips 14 apart.

### Cameras

A point (x, y, z) is drawn at screen (origin x + x + z·kx, origin y − y + z·ky).
The camera is fixed per rig; `camera` in the guide must be its id.

| id | kx | ky | what it shows |
| --- | --- | --- | --- |
| `side` | 0.35 | 0.22 | Right side, a touch from above so a goblet dumbbell's plates show |
| `front-three-quarter` | 0.36 | 0.26 | From the feet end and above, so both arms of a lying figure show |
| `side-three-quarter` | −0.32 | 0.38 | From the near side and above, so the bench and both braced limbs show |

### `grounded-side-v1`

Standing, facing right. Built up from the ankles at (0, 4, ±7), which never move.
viewBox `44 40 168 196`, origin (118, 224). Arrows sit 24 units behind the hips.

| joint | meaning | allowed | default |
| --- | --- | --- | --- |
| `shin` | shin lean from straight up; positive brings the knees forward | -10 to 45 | 0 |
| `knee` | bend; 0 is a straight leg. The thigh's angle is `shin − knee`, so bending sends the hips back and down | 0 to 150 | 0 |
| `torso` | lean from straight up; positive leans forward | -10 to 75 | 0 |
| `shoulder` | upper arm from the line of the torso; positive forward, 180 straight overhead. For arms hanging straight down while hinged, use minus the torso angle | -90 to 180 | 0 |
| `elbow` | bend; 0 is a straight arm | 0 to 160 | 0 |
| `supination` | `dumbbell-v1` grip turn: 0 palm facing the thigh, 1 palm up | 0 to 1 | 0 |
| `crunch` | rounds the upper back forward over the waist (#327): the lower half of the spine turns by a quarter of it and the upper half by three quarters, the arms turning with the chest. Kneeling cable crunch: `"stance": "kneel"` with `cable-high-v1`, whose pulley then sits in front of the head. On `seated-bench-v1`, `ab-crunch-v1` is a seated ab crunch machine (stack, lever, roller pad on the chest; no load). Samples: `cable-crunch`, `ab-crunch-machine` | 0 to 60 | 0 |

Arm angles follow the torso, so a hold at the chest stays at the chest as the
torso leans. Contacts: near and far foot on the floor.

With one dumbbell (`dumbbell-v1`) the near arm works and the far arm hangs relaxed at
the side, still through the loop (#315); the guide is framed to fit, so a press
overhead isn't cut off. Sample: `single-arm-dumbbell-press`.

#### Lunges, split squats and step-ups on the standing rig (#324)

A guide with `"stance": "split"` places each foot instead of building the legs up
from planted ankles (`shin`, `knee` and `stagger` are not used):

- `front` and `back` are where the near and far feet are (0 is under the hips).
- `lift` raises the near foot (a step, or mid-stride); `rearLift` raises the far foot
  (mid-stride, or onto a bench).
- `toes` lifts the rear heel in degrees, the ball of the foot staying put; `laces` (0
  or 1) lays the rear foot top-down on a bench with the toes pointing back.
- `drop` lowers the hips from standing height (negative raises them, standing on a
  step) and `hipx` moves them forward. Both legs are solved to their feet: the front
  knee bends forward, the rear knee points down.
- `step-box-v1` draws a box under the near foot where it steps highest;
  `flat-bench-v1` draws a bench under the rear foot where the first pose puts it.
- `kettlebell-goblet-v1` holds one kettlebell by the horns at the chest.
- `smith-v1` also works with `barbell-back-v1`: the lean is solved so the bar stays
  over the rails, so the `torso` value is only a starting point.

A forward lunge moves the near foot (`front`); a reverse lunge moves the far foot
(`back`). Add a pose mid-stride with the moving foot lifted so it doesn't slide.
Samples: `dumbbell-reverse-lunge`, `dumbbell-lunge`, `bulgarian-split-squat`,
`dumbbell-step-up`, `smith-machine-split-squat`.

#### Cables and bands in front (#323)

- `cable-high-v1` stands a cable column just ahead of the first pose's hands, its pulley
  overhead; `band-high-v1` is the same with a band from a post. Without a `grip` the
  hands hold a rope together and `spread` (0 to 1) parts its ends; with a `grip` (width
  and palms, as for a barbell) they hold a short straight bar.
- Guides whose arms go past 120 degrees of `shoulder` (overhead extensions) are framed
  to fit.
- On `standing-front-v1`, `cable-side-v1` hangs a single handle in the near hand from a
  high pulley off the far side, so the cable crosses in front of the body; the far arm
  hangs relaxed. Samples: `single-arm-cable-side-extension`,
  `cable-lateral-triceps-extension`.
- If a later pose takes the hands more than 5 units further forward than the first
  (the kneeling band pulldown), the high anchor stands ahead of that furthest point
  instead (#321).
- `cable-mid-v1` and `band-mid-v1` (#321) anchor the cable or band level with the first
  pose's hands, 56 ahead of them: a waist- or chest-height row. Sample: `band-row`.
- `single-handle-v1` with any of these puts one handle in the near hand; the far arm
  hangs. Samples: `standing-cable-row`, `shotgun-row`.
- In a split stance the low pulley (`cable-low-front-v1`) stands further out, at x 96,
  clear of the front foot (#321). For a one-arm row, put the far foot forward
  (`back` positive, `front` negative): the foot opposite the working arm.
- `"stance": "kneel"` (#321) kneels tall: knees on the floor under the hips, shins flat
  behind and feet laid top down; only `hipx` moves the hips forward or back over the
  knees. Sample: `band-pulldown`.

#### Rows, shrugs and machines on the standing rig (#319)

- `torso` goes to 90 (back parallel to the floor) and `shoulder` to -180 to 180, so a
  row can pull the elbows back past the torso.
- `shrug` (0 to 6) lifts both shoulders along the spine; the arms and load rise with them.
- `stagger` (0 to 30) puts the far foot forward; the near leg sets the hips and the far
  leg is solved to its foot. With one dumbbell or kettlebell, `thigh-brace-v1` braces
  the free hand on top of the front thigh (`free hand on the thigh` contact).
- `incline-bench-v1` on this rig is a chest pad along the first pose's torso (chest-
  supported rows): `chest on the pad` and `stomach on the pad` contacts report the
  torso leaving it.
- `smith-v1` (with `barbell-v1`) stands Smith rails at the first pose's bar. The rails
  only let the bar move straight up and down: the arm joints set its height and the
  arms are solved to hold it on the rails, so the path is vertical at every frame.

Samples: `barbell-row`, `reverse-grip-barbell-row`, `pendlay-row` (bar on the floor at
the start), `dumbbell-bent-over-row`, `one-arm-unsupported-dumbbell-row`,
`kettlebell-row`, `chest-supported-row`, `barbell-shrug`, `dumbbell-shrug`,
`smith-machine-bent-over-row`, `smith-machine-behind-the-back-shrug`.

#### Hinges, swings and pull-throughs (#326)

- `kettlebell-two-hand-v1`: one kettlebell held by both hands together, hanging 12 beyond
  the hands along the line of the forearms, so it follows the arms through a swing
  (between the thighs on the backswing, out in front at the float). The checks report
  the bell sinking into the floor.
- `cable-low-v1`: a cable column behind the figure (x −72) with a low pulley; both hands
  hold a rope between the legs and the cable runs from the pulley to the hands. Pull the
  arms back (`shoulder` about −100 with the torso at 60) to take the hands through the legs.
- `kettlebell-v1` hanging at the side works as a suitcase deadlift: at the bottom, the bell
  centre about 9 up rests on the floor.
- `smith-v1` works for stiff-legged deadlifts: keep the hinge reachable from the rails
  (the bar can't move forward), for example `torso` 60, `knee` 14 with `shoulder` −20.

Samples: `kettlebell-swing`, `kettlebell-suitcase-deadlift`, `cable-pull-through`,
`smith-machine-stiff-legged-deadlift`. Romanian deadlifts and good mornings already
work with `barbell-v1`, `barbell-back-v1` or `dumbbell-pair-v1` (see `dumbbell-rdl`,
`deadlift`, `back-squat`).

`kettlebell-v1` (#316) is one kettlebell for the rack and press: the handle in the near
hand and the bell resting on the back of the forearm just below the wrist (9 behind,
5 down), drawn as a bell with its handle; the free arm hangs relaxed. With the forearm
pointing down (rows, carries, swings) the bell hangs 12 beyond the hand along the arm
instead (#319), moving smoothly between the two. Sample: `kettlebell-press`.
Other samples on this rig for #316: `barbell-front-raise`, `dumbbell-front-raise`,
`biceps-curl-to-shoulder-press`, `dumbbell-squat-to-shoulder-press`.

With `barbell-v1` the bar runs through both hands (shoulder width apart). With
`barbell-back-v1` the bar sits across the upper back below the neck and the arms
are solved to hold it with a wide grip, so `shoulder` and `elbow` are not used;
contacts add each hand on the bar. Barbell plates are bumper size (radius 20): the
checks report plates that sink into the floor, and a deadlift setup has the bar
centre about 20 units up. Barbell and dumbbell-pair guides are framed to fit their
own whole loop (see `viewBoxOf`), so an overhead press gets a taller picture than a
curl; the frame never changes while the guide plays.

### Straight-bar grips

A guide with `barbell-v1` held in the hands can set how the bar is gripped (#262):

```json
"grip": { "width": "wide", "palms": "up" }
```

| rig | `width` (half the distance between the hands) | `palms` |
| --- | --- | --- |
| `grounded-side-v1` | `shoulder` (13, the usual grip) or `wide` (24: the forearms angle out so the hands sit outside the shoulders) | `up` or `down` |
| `supine-barbell-v1` | `standard` (26, the usual bench grip), `medium` (19, a little wider than the shoulders) or `shoulder` (15, a close grip) | `down` or `up` |

`width` moves the hands, and each hand has a contact at its own grip point on the
bar, checked through the whole loop. `palms` records the grip for the review and
the checks but is not drawn: the written cue says which way the palms face. Leave
`grip` out to keep the rig's usual grip (the shipped barbell guides do). Fixtures:
`reverse-grip-barbell-curl`, `wide-grip-barbell-curl` and `close-grip-bench-press` in
`docs/guides/samples/`. On the bench the close grip is plain to see; on the side-on
curl a wide grip shows mostly as the far hand appearing beside the torso.

The near plates of any barbell are drawn in front of the near hand, since they are
closer to the camera, and the bar runs through the hand.

### `supine-barbell-v1`

The bench, back, hips and feet of `supine-bench-v1`, with both hands on one bar
26 units either side of the middle (a grip just outside the shoulders). The bar
moves on a fixed path from the lower chest to over the shoulders; the arms follow it.

| joint | meaning | allowed | default |
| --- | --- | --- | --- |
| `press` | where the bar is on its path: 0 touching the chest, 1 straight arms over the shoulders | 0 to 1 | 1 |
| `tuck` | how far the elbows point out from the body: 20 close to the ribs, 80 flared wide | 20 to 80 | 50 |

Contacts: back and hips on the bench, both feet on the floor, both hands on the bar.

Smith and decline (#318): with `smith-v1` the bar runs straight up the rails from the
chest point (`press` 0) to 43 higher (`press` 1), and the rails stand at the bar either
side. `decline-bench-v1` lies the body 18 degrees head-down, the knees hooked over the
high end and the ankles under its rollers (contact "foot under the rollers"). Samples:
`smith-bench-press`, `smith-machine-decline-press`.

### `standing-front-v1`

Standing, facing the camera, seen through the `front-three-quarter` camera (#362). For
arms that move out of the side view's plane: lateral raises, upright rows, rotations
and cross-body curls. The figure's right side (the near side, `near_` joints) is at -x,
on the left of the picture. Feet are planted at x ±9; guides are framed to fit, including
bodyweight guides with no equipment (#349: `arm-circles`, `torso-twists`).

| joint | meaning | allowed | default |
| --- | --- | --- | --- |
| `torso` | lean forward from straight up | -10 to 90 | 0 |
| `bend` | side bend of the chest over the waist (#327); positive toward the far side, negative toward the near side | -40 to 40 | 0 |
| `twist` | the chest turned over the hips about the spine (#327); positive turns toward the far side. The waist takes half of it and the hips stay square | -70 to 70 | 0 |
| `knee` | a soft bend; the shin tips forward by half of it | 0 to 30 | 0 |
| `stride` | split stance only: how far apart the feet are front to back | 0 to 40 | 0 |
| `near_foot`, `far_foot` | side-step stance only (#327): each foot's x on the floor | -60 to 30, -30 to 60 | -9, 9 |
| `spread` | `hip-machine-v1` only (#327): each thigh turned out from straight ahead | 0 to 45 | 0 |
| `near_flex`, `far_flex` | upper arm from hanging (0) forward: 90 straight ahead, 180 overhead | -40 to 180 | 0 |
| `near_abduct`, `far_abduct` | upper arm out to the side: 90 at shoulder height, 180 overhead; negative brings it across the body | -30 to 180 | 0 |
| `near_rotate`, `far_rotate` | the upper arm turned about its length: positive outward (external), negative inward. With the elbow bent this swings the forearm | -90 to 90 | 0 |
| `near_elbow`, `far_elbow` | bend; 0 is a straight arm. The forearm bends forward from a hanging arm, turned by flex, abduct and rotate | 0 to 150 | 0 |
| `near_palm`, `far_palm` | dumbbell handle: 0 front to back (neutral), 1 across (palms forward, up or toward the face) | 0 to 1 | 0 |
| `near_sweep`, `far_sweep` | (#348) the whole arm turned about the spine after the rest: positive carries it across the chest toward the other side, negative opens it out behind. Abduct cannot do this once the arm points forward | -60 to 120 | 0 |

The arm is turned in that order: flex (forward about the shoulder line), then abduct
(out about the line through the chest), then rotate. Loads, exactly one:
`dumbbell-v1` (the near hand; the far arm hangs relaxed), `dumbbell-pair-v1`, or
`barbell-v1` (the bar runs between the hands; keep both arms the same so it stays
level). The body (pelvis, waist, chest, head) is drawn in the frontal plane; arms
behind the body are drawn before it. Samples: `dumbbell-lateral-raise`,
`lateral-to-front-raise` (with a middle pose that keeps the arms at shoulder height),
`barbell-upright-row`, `cuban-rotation`, `arnold-press`, `cross-body-hammer-curl`,
`no-money-curl`.

Wide-stance squats (#324): with `"stance": "wide"` the feet are set wide and turned out
and the hips drop straight down, each knee bending out over its toes (`knee` is not
used). `width` (0 to 30) adds to the feet's half-spacing, `turnout` (0 to 45) turns the
toes out in degrees, and `drop` (0 to 50) lowers the hips. `dumbbell-goblet-v1` hangs
one dumbbell upright from both hands at arm's length in front of the hips; the arms are
solved to it, so their joints are not used. Sample: `dumbbell-sumo-squat`.

Cable crossover (#322): `cable-crossover-v1` puts a column on each side (x ±96) with its
pulley just above the shoulders (y 156) and a handle in each hand; each cable runs from
its pulley to the hand on that side. Pose both arms. For curls with the upper arms level
out to the sides, use `abduct` about 88 and `rotate` 90, so bending the elbow lifts the
forearm toward the ear. The arrow sits inside the near hand, clear of the column.
Sample: `overhead-cable-curl`.

Flies and rear delts (#317):

- `"stance": "split"` sets the feet `stride` apart front to back and drops the hips by
  `drop`; `knee` is not used. `"stance": "seated"` sits the figure on a bench end
  (`flat-bench-v1`) or a machine seat (`pec-deck-v1`, `pec-deck-reverse-v1`), knees
  apart and feet on the floor; it needs exactly one of those three.
- `cable-crossover-v1` and `cable-crossover-low-v1` (pulleys at y 18) hang a handle in
  each hand; in a split stance the columns stand a little behind the chest. With
  `"cables": "crossed"` each hand holds the opposite cable (rear-delt flies).
  `cable-crossover-high-v1` (#321) has the pulleys at the top (y 186).
- `"stance": "kneel"` (#321) kneels tall between the columns: knees on the floor, shins
  back away from the camera; `knee` is not used. Sample: `cable-crossover-pulldown`.
- `cable-side-low-v1` is one low pulley on the far side, its cable crossing in front
  of the body to the near hand (one-arm lateral raise).
- `band-behind-v1` anchors a band behind the chest; `band-hands-v1` stretches a band
  between the hands; `band-floor-v1` runs a band from under each foot.
- `pec-deck-v1` (back pad) and `pec-deck-reverse-v1` (chest pad) draw a frame, two
  levers on vertical axles and upright handles. The lever carries the arm: it keeps
  its first-pose shape and swings about the upright by the change in `flex`, so each
  handle stays on its lever's circle. Only `flex` changes between poses.
- `cable-face-v1` puts a pulley at eye level in front with a rope to both hands.
- `"camera": "side-front-three-quarter"` turns the view 40 degrees so hip hinges
  (bent-over and seated rear-delt raises) read; the body is drawn as solid shapes.

Samples: `cable-fly`, `pec-deck`, `face-pull`, `bent-over-reverse-fly`.

Twists, columns, band walks and hip machines (#327):

- `bend` and `twist` move the chest over a still pelvis: side bends, standing twists
  and wood chops. The head is drawn facing the camera so it never thins.
- `cable-column-v1` is one cable column. `"pulley": { "side", "height" }` places it:
  `near` or `far` beside the figure, `behind` (with `across`, -60 to 60, to move it
  sideways) or `front` (a floor pulley, height at most 30). The column is drawn behind
  the figure unless it stands in front. `"handle"`: `single` (near hand; the far arm
  hangs), `both` (both hands on one handle: the near arm's joints aim it, the handle
  sits as far out as both arms reach, and far arm joints are not used) or `bar` (a
  short straight bar between the posed hands). Samples: `cable-external-rotation`,
  `cable-internal-rotation-at-90`, `cable-wood-chop`, `cable-upright-row`.
- `"stance": "side-step"` walks: each foot sits at `near_foot` / `far_foot`, the hips
  midway and lowered by `drop`, sitting back by the same amount. A foot that moves
  between two poses lifts off the floor mid-move and lands again; the other stays
  planted. `band-loop-v1` with `"band": "knees"` or `"ankles"` draws a mini band round
  the legs. Samples: `mini-band-lateral-walk`, `band-side-step`.
- `hip-machine-v1` with `"stance": "seated"` seats the figure on an abductor/adductor
  machine: back pad, hands on the handles beside the seat (arm joints are not used),
  feet on pegs. `"pads": "outside"` (abductor) or `"inside"` (adductor) puts the knee
  pads on that side; `spread` swings both thighs out on the levers. Use
  `"camera": "front"`, a straight-on view turned 22 degrees the other way, so the
  thighs opening read. Samples: `hip-abductor-machine`, `hip-adductor-machine`.

### `seated-bench-v1`

Seated on a bench facing right, seen from the side (#320). Hips on the seat at (0, 52),
feet planted at (40, 4, ±10); the upper body and arms work as on `grounded-side-v1`
(arm angles from the line of the torso). Guides are framed to fit their loop.

| joint | meaning | allowed | default |
| --- | --- | --- | --- |
| `torso` | lean from straight up; positive forward, negative back against a pad | -60 to 45 | 0 |
| `shoulder` | upper arm from the line of the torso; positive forward | -90 to 180 | 0 |
| `elbow` | bend; 0 is a straight arm | 0 to 160 | 0 |
| `supination` | one dumbbell: 0 palm in (handle front to back), 1 palm up | 0 to 1 | 0 |
| `crunch` | rounds the upper back forward over the waist (#327); see `grounded-side-v1` | 0 to 60 | 0 |
| `wrist` | only with `"rest": "thighs"`: the hand bent up (positive) or down (negative) from the line of the forearm | -70 to 70 | 0 |

`equipment` names exactly one support and one load:

| support | what it is | what the checks hold |
| --- | --- | --- |
| `flat-bench-v1` | a flat bench running back from the hips, no backrest | hips on the bench, feet on the floor |
| `incline-bench-v1` | a seat and a back pad at the torso angle of the **first pose** (for example `torso` -45 for a 45-degree bench) | `back on the pad`: changing the torso later lifts the back off the pad and is reported |
| `preacher-bench-v1` | a sloped pad under the upper arms as they are in the **first pose** | each elbow and upper arm `on the preacher pad`: moving the upper arms off it is reported |

Loads: `dumbbell-v1` (near hand; the free arm hangs relaxed), `dumbbell-pair-v1`,
`barbell-v1` (straight-bar grips as on `grounded-side-v1`) or `ez-bar-v1`. A
concentration curl braces the elbow at the inner thigh; in the side view that is the
elbow touching the thigh (axis to axis about 12) with the upper arm still. Samples:
`seated-dumbbell-curl`, `concentration-curl`, `incline-dumbbell-curl`,
`incline-hammer-curl`, `ez-bar-preacher-curl`, and for seated presses against a nearly
upright pad (`torso` about -8): `seated-dumbbell-press`, `seated-barbell-shoulder-press`.

`back-extension-v1` (#326) is a seated back extension machine and the only support with
no load: a pad behind the upper back on a lever that follows the torso, and a roller in
front of the shins. The arms are free (cross them over the chest with `shoulder` about
40 and `elbow` about 140). Sample: `seated-back-extension-machine`.

`triceps-machine-v1` (#318) is the same machine for triceps extensions: the arms straighten
against the handle (sample `machine-triceps-extension`). `smith-v1` (#318) puts a barbell on
Smith rails: the bar stays where the first pose holds it front to back, the arm angles set
its height and the arms are solved to it (sample `smith-machine-shoulder-press`).

`curl-machine-v1` (#322) is a biceps curl machine, also with no other load: the preacher
pad under the upper arms as they are in the first pose, a lever each side pivoting at the
elbows, and a handle across between the hands. The checks hold the upper arms on the pad
and the elbows on the pivot. A steeper upper arm (`shoulder` about 30 with `torso` 15)
reads as a machine preacher curl; a flatter one (`shoulder` about 62) as a seated machine
curl. Samples: `machine-preacher-curl`, `machine-biceps-curl`.

Wrist curls (#322): with `"rest": "thighs"` on `flat-bench-v1` with `dumbbell-v1`, each
forearm lies along the top of its thigh with the wrist just past the knee. The lean is
solved so the upper arm reaches the elbow, and only `wrist` is posed (`torso`, `shoulder`,
`elbow` and `supination` are refused). The dumbbell is a light one with small plates so
the hand stays visible, and the framing shows the end of the bench, not all of it. The
side view cannot show which way the palm faces, so the captions say it. Samples:
`palms-up-dumbbell-wrist-curl`, `palms-down-dumbbell-wrist-curl`.

### `hip-thrust-side-v1`

Upper back on a support, feet planted, one load across the hips held by both hands
(#326). Seen from the side, head to the left.

| joint | meaning | allowed | default |
| --- | --- | --- | --- |
| `hips` | the line from the shoulders to the hips, in degrees: 0 level with the shoulders, negative hips down | -45 to 40 | 0 |

`equipment` names exactly one support and one load:

- `flat-bench-v1`: shoulders on the edge of a bench (hip thrusts). The top is `hips` 0 (a
  straight line from shoulders to knees); about -32 is the bottom.
- `floor-v1`: shoulders on the floor (glute bridges). `hips` 0 is the hips on the floor;
  about 24 is the top.
- `barbell-v1` lies across the hips, both hands on the bar; at the bottom of a bridge
  the plates rest on the floor. `dumbbell-v1` lies across the hips, held at both ends.

The legs are solved to the feet and the arms to the load, so the contacts are the upper
back on the support, both feet on the floor and both hands on the load. Samples:
`barbell-hip-thrust`, `hip-thrust`, `dumbbell-hip-thrust`, `barbell-glute-bridge`.

### EZ bar and dumbbell grips (#320)

`ez-bar-v1` (on `grounded-side-v1` and `seated-bench-v1`) is drawn with its bends and
the usual plates. `"grip": { "width": "standard" }` puts the hands on the outer angled
parts (15 either side), `"close"` on the inner bends (9); both sit on the bar line and
each hand has a contact on the bar. `palms` is `up` or `down`, described not drawn.
Samples: `ez-bar-curl`, `close-grip-ez-bar-curl`.

Paired dumbbells on `grounded-side-v1` and `seated-bench-v1` take
`"grip": { "palms": "neutral" }` (handles front to back, square to the forearm: a
hammer grip) or `"across"` (the usual palms-up handle). One dumbbell uses `supination`
instead. A waiter curl is the standing two-hand upright hold (`dumbbell-goblet-v1`)
curled from the thighs: sample `waiter-curl`.

### `legs-side-v1`

Leg machines and calf raises (#325), seen from the side, facing right (lying face
down, head to the right). The machine fixes the hips, the line of the torso and where
the hands go; the pose moves only the knee or the ankle. A separate rig, so adding it
changed no other guide's drawing.

| joint | meaning | allowed | default |
| --- | --- | --- | --- |
| `knee` | knee bend, 0 straight; the shin turns clockwise from the thigh, sitting or lying | 0 to 130 | 0 |
| `heel` | how far the heel rises about the ball of the foot; negative drops it into a stretch | -30 to 45 | 0 |

| equipment | kind | what moves |
| --- | --- | --- |
| `leg-press-v1` | press | Seated leg press: back pad reclined 28°, an upright footplate on a floor rail, weight stack behind the seat. The knee bend sets the hip-to-ankle distance; the plate follows the soles. |
| `leg-press-45-v1` | press | Plate-loaded sled on a 45° rail, seat reclined 62°, plates on the sled, safety stops fixed on the rail at the deepest usable bend. With `heel` (leg press calf raise) the knees stay put and the balls of the feet push the plate. |
| `hack-squat-v1` | hack | Feet fixed on the platform; the hips slide along the carriage's rail (32° back from vertical) to wherever the knee bend puts them; back pad and shoulder pads ride with the body; hands on the handles. |
| `leg-curl-v1` | knee | Seated: thigh pad over the knees, back pad, the roller behind the heels on a lever from the knee pivot. |
| `lying-leg-curl-v1` | knee | Face down on the pad, knees just past its end at the pivot, roller behind the heels, hands on the handles under the front. |
| `band-leg-curl-v1` | knee | Face down on the floor, propped on the forearms; a band from a low anchor behind the feet round the ankles; feet pointed so the toes stay off the floor. |
| `leg-extension-v1` | knee | Seated with a back pad and stack; the roller on the front of the shins above the ankles. |
| `bench-leg-extension-v1` | knee | Home gym: sitting at the end of a bench, hands on the bench behind; same roller. |
| `calf-machine-v1` | calf | Standing calf machine: balls of the feet on the block's edge, shoulder pads on a carriage from the frame, hands on handles. The body rises with the ankles. |
| `seated-calf-v1` | calf | Seated calf machine: footplate under the balls of the feet, the pad on the lower thighs rising with the knees, hands on the pad. |
| `calf-block-v1` | calf | A step under the balls of the feet. Standing, with `dumbbell-pair-v1` or nothing; seated on `flat-bench-v1`, with `dumbbell-pair-v1` resting across the knees, or `dumbbell-v1` for the single-leg version (near foot on the step, far foot flat on the floor). |

Contacts: the soles on the footplate or platform, the roller on the shins, the ball
of each working foot on its edge, the hands on their handles, pad or bench; on the
floor, the knees, forearms and toes stay out of it. Feet are drawn together from the
side; stance width is in the written cue.

Glute kickback machine (#327): `glute-kickback-v1` leans the figure forward on a chest
pad and forearm rest, the far foot on the platform. `hip` (-70 to 70, only on this
machine) swings the near thigh back (positive) or forward from hanging and `knee` sets
its bend; the sole stays on a plate whose lever turns about a pivot by the hip, so it
keeps its first-pose distance from it. `heel` is not used. Sample:
`glute-kickback-machine`.

### `body-side-v1`

The whole body from the side, facing right (#346), for bodyweight exercises that the
other rigs can't hold: single-leg work, kneeling, lying on the floor, a 45-degree back
extension. Every joint is posed, then the whole body is moved so one point of it (the
guide's `anchor`) sits at (`x`, `y`). Hands and feet named in `pins` are solved to their
targets (`near_hand_x`, `near_hand_y`, and so on), so they stay put while the rest moves.
A pinned hand or foot whose target moves between two poses lifts on the way, like a step.
Guides are framed to fit their loop.

| joint | meaning | allowed |
| --- | --- | --- |
| `trunk` | the line from the hips to the shoulders, from straight up; positive leans forward. 90 lies face down (head right), -90 face up (head left) | -180 to 180 |
| `crunch` | rounds (positive) or arches (negative) the spine | -45 to 80 |
| `head` | the head from the line of the chest; positive tucks the chin | -60 to 60 |
| `near_hip`, `far_hip` | the thigh from the line of the trunk (0 standing tall); positive forward | -60 to 170 |
| `near_knee`, `far_knee` | bend; the shin folds back | 0 to 165 |
| `near_ankle`, `far_ankle` | the foot from square to the shin; positive points the toes. A foot flat on the floor has ankle equal to the shin's lean | -40 to 90 |
| `near_shoulder`, `far_shoulder` | the upper arm from the line of the trunk (0 along it toward the hips); 90 straight out in front of the chest, 180 past the head | -120 to 230 |
| `near_elbow`, `far_elbow` | bend; the forearm folds forward | 0 to 160 |
| `twist` | turns the shoulders and arms about the spine (#347); positive brings the far shoulder forward | -60 to 60 |
| `roll` | turns the pelvis and free legs about the spine (#347): lying down, bent knees drop to one side, positive toward the viewer. Not with a pinned foot | -60 to 60 |
| `near_leg_out`, `far_leg_out` | a free leg turned out from the midline (negative crosses it), about the front of the pelvis. Not with a pinned foot | -40 to 70 |
| `near_arm_out`, `far_arm_out` | an arm turned out from the midline about the front of the chest | -40 to 180 |
| `x`, `y` | where the anchor sits | |
| `lie` | turns the whole body about the line of the trunk (#305); 90 puts a face-down body on its far side, chest to the camera (a side plank); -90 the other way | -180 to 180 |
| `z` | moves the whole body toward (positive) or away from the viewer | -120 to 120 |
| `near_leg_turn`, `far_leg_turn` | turns the shin about the line of the thigh, so a bent knee's shin swings across (figure four) | -90 to 90 |
| `near_leg_open`, `far_leg_open` | lets a bent hip's knee fall out (positive) or in, about the line of the spine | -30 to 90 |
| `near_arm_turn`, `far_arm_turn` | turns the forearm about the line of the upper arm, so a bent elbow's forearm swings out or in | -120 to 120 |
| `near_hand_z`, `far_hand_z` | depth of a `"grip"`-pinned hand | -120 to 120 |
| `near_hand_pin`, `far_hand_pin` | 1 holds a pinned hand on its target; lower lets it lift off toward its posed position (never below the target's height) and come back, as in a reach | 0 to 1 |
| `near_foot_z`, `far_foot_z` | depth of a pinned foot when the guide sets `"feet_depth": true` | -120 to 120 |
| `bell` | which hand holds `kettlebell-v1`: 0 near, 1 far; in between both hands share the handle | 0 to 1 |
| `ball_x`, `ball_z` | where `medicine-ball-v1` sits on the floor | -200 to 200, -120 to 120 |

- `anchor`: `hip`, `seat`, `shoulders`, `hands`, `elbows`, `knees`, `ankles`, or one side's
  `hand`, `knee`, `ankle`, `heel`, `ball` or `toe` (for example `near_ball`). Heel, ball and toe
  are on the sole, so y 0 is the floor; a knee's centre is on the floor at about y 5.
- `pins`: `near_hand`/`far_hand`: `"hand"` (a hand on the floor is at y 4);
  `near_foot`/`far_foot`: `"flat"` (sole level on the target, toes forward), `"ankle"`,
  `"heel"`, `"ball"` or `"toe"`. Every pose gives the pinned targets. Set the posed joints
  close to the solved shape: the knee and elbow bend toward the side the posed limb shows.
- Props: `step-box-v1` (40 deep, 24 high, from x = `place`), `flat-bench-v1` (120 long, top 44,
  centred on `place`) and `hyperextension-v1` (a 45-degree back extension: ankles under the
  roller at (0, 30), the pad in front of the upper thighs; the checks hold the thighs on it).
  `"place": { "flat-bench-v1": 150 }` moves a prop along x. `decline-bench-v1` (#347) is the
  decline bench of `supine-barbell-v1`: hips at (0, 66), the pad running down to the left at
  18 degrees (trunk -108 lies on it), ankles under the rollers at (40, 50).
  `stability-ball-v1` is a ball of radius 30 on the floor at x = `place`; with
  `"ball": "feet"` and a pinned near foot it rolls with the foot's target (centre at
  `near_foot_x`), and the foot rides it instead of stepping. `dip-bars-v1` (#345) is a pair of
  parallel bars 60 long centred on `place`, 104 high either side of the body; a hand on a bar
  is at y 108. The far bar is drawn behind the body and the near one over it.
  `pullup-bar-v1` (#344) is an overhead bar at y 226 (a hand on it is at y 228);
  `rack-bar-v1` is a bar racked at y 88 (hand at y 90) between two uprights drawn behind the
  body; `captains-chair-v1` has forearm pads with their top at y 138 (elbows at y 142,
  anchor `"elbows"`) and a back pad at x -22.
  `wall-v1` (#348) is a wall 200 high with its face at x = `place`: ahead of the figure when
  `place` is 0 or more, behind it otherwise; a hand pressed flat on it is at x = `place`.
  `"wall": "side"` stands it beside the body on the far side instead, its face at z -72
  where a far arm held straight out to the side reaches; `"wall": "door"` draws only the far
  side of a door frame (a jamb centred on `place` at z -73 to -81, with the header), because
  the near jamb would hide the body. Pins solve x and y only, so on a side wall or door frame
  pose the far arm directly and put the prop where the hand lands in every pose.
  Cardio machines (#350), each from x = `place`: `stationary-bike-v1` (saddle top at y 98,
  crank hub at (20, 30) with 17-long cranks, bars at (52, 112)), `elliptical-v1` (pedals and
  handle levers pivoting at (46, 150)), `treadmill-v1` (belt top at y 12, console in front),
  `stair-climber-v1` (stairs 20 high and 26 deep: the tread from x -26 to 0 is at y 20, the
  next at y 40) and `rower-v1` (rail at y 22, seat top 34 under the seat anchor, foot
  stretcher at x 92, flywheel in front). Their cranks, pedals, levers and the rowing handle
  and chain are drawn to the pinned foot and hand targets, so they move with the body: pin
  the balls of the feet on bike pedals, the feet flat on the elliptical, and the hands on
  the handle.
- Hands by the temples: pin the hands and set their targets just beside the head (about 30%
  of the way from the head toward the shoulders) in every pose, with the arms posed out
  wide (`near_shoulder` 40, `near_arm_out` 130) so the elbows bend out to the sides.
- Turned views (#305): `"camera": "front-three-quarter"` (40 degrees round toward the
  front), `"front"` (72 degrees, for a wide grip on a bar) or `"above"` (looking down on a
  body lying on the floor) draw every part as a solid in depth order, with a floor shadow
  under the whole body. Any pose with `lie` is drawn the same way. Pin a hand `"grip"` to
  hold it at `*_hand_z` as well as x and y; `"feet_depth": true` holds pinned feet at
  `*_foot_z` (otherwise a pinned foot stays under its hip).
- Loads (#305): `dumbbell-v1` in the near hand (the far hand stays free; the checks keep the
  dumbbell on or above the floor), `kettlebell-v1` hanging from the hand `bell` names
  (between 0 and 1 the hands must meet on the handle, so pass it only where they do), and
  `medicine-ball-v1`, a ball of radius 11 on the floor at (`ball_x`, `ball_z`): a hand on
  top of it is at y 26.
- `arrow_at` (`hip`, `shoulderC`, `nearHand`, `nearKnee` and so on) and `arrow_dx` move the arrow.
- The checks report any heel, toe, knee, hand, elbow, the head, hips or shoulders going into
  the floor.

Samples: `standing-bodyweight-calf-raise`, `single-leg-calf-raise` (step), `glute-bridge`,
`single-leg-glute-bridge`, `feet-elevated-glute-bridge` (bench), `single-leg-rdl`,
`pistol-squat`, `kneeling-squat`, `back-extension`; core (#347): `crunch`, `dead-bug`,
`oblique-crunch` (roll), `russian-twist` and `bicycle-crunch` (twist), `scissor-crossover-kick`
(leg out), `decline-oblique-crunch` (decline bench), `stability-ball-pike` (ball); push-ups and
dips (#345): `push-up` (anchored at the toes, hands pinned), `pike-push-up`, `bench-dip`
(anchored at the hands, heels pinned), `chest-dip` (bars), `plank-surrender` (hands stepping
between forearm and high plank); bars (#344): `pull-up` and `hanging-leg-raise` (anchored at
the hands on `pullup-bar-v1`), `inverted-row` (anchored at the heel, hands on `rack-bar-v1`),
`captain-s-chair-knee-raise` (anchored at the elbows). Turned views and loads (#305): `side-plank-leg-lift` (`lie` 90, anchored at the far ankle), `rotation-push-up` (grip pins, `feet_depth`, turning to `lie` 85), `alternating-medicine-ball-push-up`, `prone-pulldown` (`above`, `arm_turn`), `archer-pull-up` (`front`), `figure-four-glute-stretch` (`leg_turn`, `leg_open`), `bird-dog-row` (`dumbbell-v1`) and `alternating-single-arm-kettlebell-swing` (`bell`).; mobility and floor transitions (#349): `cat-cow` and
`single-leg-kickback` (anchored at the knees, hands pinned; the trunk tilts up so the
arms stay vertical, and `crunch` with a matching trunk tilt rounds or arches the back),
`superman`, `iron-cross` (roll), `mountain-climber` (anchored at the hands, ankles
pinned), `inchworm` (anchored at the toes, hands stepping out and back),
`lunge-with-twist` and `worlds-greatest-stretch` (anchored at the back toe, front foot
pinned), `leg-swings`, `walking-knee-hug` (hands pinned to the shin),
`stability-ball-knee-tuck` (ball under the shins) and `stability-ball-crunch` (back over
a fixed ball, hands by the temples); held stretches (#348, `"play": "hold"`): `childs-pose`
(anchored at the knees, a middle Fold pose so the arms reach forward before they land),
`cobra-stretch`, `seated-hamstring-stretch`, `kneeling-hip-flexor-stretch`,
`wall-calf-stretch` and `standing-quad-stretch` (`wall-v1` ahead), `doorway-chest-stretch`
(`"wall": "door"`) and `wall-biceps-stretch` (`"wall": "side"`, the chest turned away with
`twist`). On `standing-front-v1`: `cross-body-shoulder-stretch` (`near_sweep` carries the
straight arm across the chest) and `overhead-triceps-stretch`; cardio (#350):
`stationary-bike`, `elliptical`, `treadmill` and `stair-climber` are single-pose setup
pictures, `rowing-machine` loops catch, drive, finish and recovery (anchored at the seat,
ankles pinned to the stretcher, hands to the handle).

Bodyweight on the other rigs (#346): `grounded-side-v1` takes no equipment for squats and
split-stance lunges (`bodyweight-squat`, `reverse-lunge`, `bodyweight-step-up`);
`standing-front-v1` takes no load, and in a `side-step` stance `shift` moves the hips across
over one foot (`side-lunge`, with `"camera": "front"`).

### `seated-side-v1`

Seated on a machine seat facing right, hips at (0, 52, 0) on the seat; the legs
are solved to the machine's foot position and the arms to its handle. The handle
moves along the machine's own path, so the cable and pulley line up at every frame.

| joint | meaning | allowed | default |
| --- | --- | --- | --- |
| `torso` | lean from straight up; positive forward, negative back | -25 to 30 | 0 |
| `pull` | where the handle is on its path: 0 arms long, 1 the end of the pull | 0 to 1 | 0 |

| equipment | feet | handle path | grip |
| --- | --- | --- | --- |
| `lat-pulldown-v1` | floor at (42, 4), thighs under the pad | from overhead (8, 160) to the upper chest (16, 98) | wide bar, hands 32 either side |
| `seated-row-v1` | footplate at (64, 22) | from arms long (64, 82) to the stomach (18, 72) | close V handle, hands 4 either side |

Lat pulldown grips (#321): `"grip": { "width": ..., "palms": ... }` with width
`standard` (32), `wide` (40), `shoulder` (15) or `close` (a V handle, 4), and palms
`down`, `up` or `neutral`. Palms show only in the caption from the side. With
`single-handle-v1` the near hand holds one handle, pulled toward the near shoulder,
and the far hand rests on the thigh. Samples: `wide-grip-lat-pulldown`,
`close-grip-v-bar-pulldown`, `reverse-grip-pulldown`, `single-arm-lat-pulldown`.

Contacts: hips on the seat, both feet on the floor or footplate, both hands on the
handle. Leaning back too far at full reach puts the handle out of reach, and the
checks say so.

Pressing machines (#318) have no cable: each handle is on a lever, so it moves on an
arc about the lever's pivot, from its start to its end (`pull` 0 to 1). A back pad is
set along the first pose's torso, and the back stays on it (keep `torso` the same in
every pose). Stack machines draw a weight stack behind the seat; plate-loaded ones carry
plates on each lever. All have the feet on the floor at (42, 4).

| equipment | pivot | handle from, to | grip |
| --- | --- | --- | --- |
| `chest-press-v1`, `lever-chest-press-v1` | above and behind the head (-6, 196) | mid-chest (22, 100) to arms almost straight (54, 116) | 19 |
| `lever-incline-press-v1` | (-40, 186); use `torso` about -20 | upper chest (8, 108) up and forward to (34.5, 133) | 19 |
| `lever-decline-press-v1` | above the front (90, 170) | lower chest (18, 98) down and forward to (45, 79) | 19 |
| `shoulder-press-v1`, `lever-shoulder-press-v1` | behind the seat (-56, 130) | ear height (4, 120) to overhead (-7, 166) | 22 |
| `dip-machine-v1` | in front (56, 70) | beside the ribs (-4, 78) down to the hips (0.7, 45) | 20 |
| `row-machine-v1`, `lever-row-v1` | high in front (75, 200) | arms long (60, 82) back to the lower chest (29, 90) | 16 |

The rows (#321) have a chest pad instead of a back pad: it sits along the first pose's
torso, in front of the chest, on an arm from the machine's upright, and the chest stays
on it. Their weight stack stands in front of the machine.

Samples: `machine-chest-press`, `hammer-strength-incline-press`, `machine-shoulder-press`,
`machine-triceps-dip`, `machine-row`, `hammer-strength-iso-row`.

### `support-side-v1`

Held up by the hands (#318), seen from the side, facing right. The body is posed from
the hips and then moved as a whole so the hands sit on the fixed handles, so the hands
never drift. `assisted-dip-v1` is the assisted dip machine: dip handles at (0, 124), 22
either side, on a tall frame behind, and an assist pad under the knees on a lever that
rides with them. The feet hang behind the pad and must stay off the floor.
`assisted-pullup-v1` (#321) is the same machine with the handles at the top of the
frame, (10, 206), 24 either side, for the assisted pull-up.

| joint | meaning | allowed | default |
| --- | --- | --- | --- |
| `torso` | lean forward from straight up | -20 to 60 | 0 |
| `shoulder`, `elbow` | the arm, as on `grounded-side-v1`: shoulder from the line of the torso (negative behind), elbow bend | -90 to 180, 0 to 150 | 0 |
| `hip` | thighs forward from straight down | -20 to 120 | 0 |
| `knee` | shins back from the line of the thighs; 90 kneels | 0 to 150 | 0 |

Samples: `assisted-dip`, `assisted-pull-up`.

### `supine-bench-v1`

Lying face up on a flat bench, head to the left, feet planted. Hips at (0, 49, 0),
shoulders 54 to the left; legs are solved to the feet at (44, 4, ±9). Each arm is
posed on its own with a `near_` or `far_` joint. viewBox `18 70 240 166`, origin
(150, 222). Arrows sit beside the near hand.

| joint | meaning | allowed | default |
| --- | --- | --- | --- |
| `near_shoulder`, `far_shoulder` | upper arm from pointing straight up (0) out to the side (90 is level with the bench). Below 0 brings the arm in across the chest (squeeze press); past 95 the upper arm reaches the floor in a floor press | -25 to 110 | 0 |
| `near_elbow`, `far_elbow` | bend; 0 is a straight arm. With elbow equal to shoulder the forearm is vertical; past it the forearm points in toward the chest (Tate press) | 0 to 160 | 0 |
| `near_tuck`, `far_tuck` | upper arm swung from square to the body towards the hips | 0 to 70 | 0 |
| `near_over`, `far_over` | the whole arm turned back over the head, about the line across the shoulders: 0 pointing up, about 100 behind the head (pullovers, #319) | 0 to 160 | 0 |
| `near_fold`, `far_fold` | the forearm bent back toward the head from the upper arm (PJR pullover) | 0 to 150 | 0 |
| `near_sweep`, `far_sweep` | the whole arm turned about the line out of the chest, toward the hips (positive) or the head (negative). With `shoulder` about 85 and straight arms, the arms sweep from beside the hips to over the head (around the world, #316) | -90 to 90 | 0 |

Contacts: back and hips on the support, near and far foot on the floor.

#### Supports, one dumbbell and grips (#315)

Every lying guide (`supine-bench-v1`, `supine-barbell-v1`) names exactly one support in
`equipment`. The body is placed in the support's frame (hips, the line to the head, and
out of the chest), and the arms, tuck and bar path follow that frame, so the same joint
values mean the same thing on every support. Flat-bench guides draw exactly as before.

| support | body | feet | picture |
| --- | --- | --- | --- |
| `flat-bench-v1` | hips (0, 49), back level | (44, 4, ±9) | fixed viewBox |
| `incline-bench-v1` | hips on the seat at (0, 52), back along a 30-degree pad | (42, 4, ±10) | framed to fit the loop |
| `floor-v1` (supine-bench-v1 only) | hips (0, 10) on the floor, knees bent | (30, 4, ±10) | framed to fit the loop |

On the floor, elbows and hands can rest on it but not sink into it: the checks report
`the near elbow goes N units into the floor`. A floor-press bottom with the upper arms
on the floor is about `shoulder` 106, `elbow` 106, `tuck` 40.

Pullovers (#319) hold one dumbbell in both hands (`dumbbell-goblet-v1`, handle along the
forearms) or an EZ bar (`ez-bar-v1`, with `grip.width` `standard` or `close`, hands on its
bends). Bring the hands together with `shoulder` just below 0. Samples:
`dumbbell-pullover`, `ez-bar-pullover`, `ez-bar-pjr-pullover`.

`dumbbell-v1` instead of `dumbbell-pair-v1` puts one dumbbell in the near hand; the far
arm is still posed (for example resting on the floor beside the body). Use one or the
other, not both. A dumbbell grip is `"grip": { "palms": "neutral" }` (palms facing each
other, handles along the body) or `"across"` (the usual angle). Samples:
`dumbbell-floor-press`, `one-arm-dumbbell-floor-press`, `incline-dumbbell-press`,
`incline-barbell-press`, `dumbbell-squeeze-press` (neutral, dumbbells kept together),
`alternating-dumbbell-bench-press` (one arm still), `tate-press` (elbows flared, dumbbells
to the chest) and `reverse-grip-bench-press` (`medium`, palms up) in `docs/guides/samples/`.

### `hinge-bench-side-v1`

Braced on a flat bench, facing right: far knee on the bench at (−4, 47.5, −9),
far hand on the bench at (52, 47, −14), near foot on the floor at (−4, 4, 13). The
near leg and the far arm are solved to reach them; the near arm works. viewBox
`14 80 184 156`, origin (104, 222). Arrows sit beside the near hand.

| joint | meaning | allowed | default |
| --- | --- | --- | --- |
| `torso` | lean from straight up; 90 would be flat | 60 to 88 | 75 |
| `shoulder` | near upper arm from straight down (not from the torso); positive towards the head, negative back towards the hip | -90 to 60 | 0 |
| `elbow` | bend; 0 is a straight arm | 0 to 150 | 0 |

Below a torso of about 68 the far hand can't reach the bench, and the checks say
so. Contacts: far knee and far hand on the bench, near foot on the floor.

### Equipment and anchors

| id | rigs | where it sits |
| --- | --- | --- |
| `dumbbell-v1` | `standing-side-v1`, `grounded-side-v1`, `hinge-bench-side-v1`, `hip-thrust-side-v1` | Centred on the near hand. Standing: handle square to the forearm and turned by `supination`. Hinge rig: neutral grip, handle along x (front to back). Hip thrust: across the hips, held at both ends. |
| `dumbbell-goblet-v1` | `grounded-side-v1` | One dumbbell held upright at the chest by both hands: the forearms angle in so the hands meet, and the dumbbell's centre is the middle of the hands + (3, −10, 0). |
| `dumbbell-pair-v1` | `supine-bench-v1` | One dumbbell in each hand, handle along z (across the body), each moving only with its own arm. |
| `dumbbell-pair-v1` on `grounded-side-v1` | `grounded-side-v1` | One dumbbell in each hand, handle across the body (palms facing the thighs). |
| `barbell-v1` | `grounded-side-v1`, `supine-barbell-v1`, `hip-thrust-side-v1` | Bar along z through the middle of the hands; bumper plates at 34 to 44 either side. |
| `barbell-back-v1` | `grounded-side-v1` | Bar on the upper back, 7 behind and 3 below the shoulder line; hands solved to it. |
| `lat-pulldown-v1`, `seated-row-v1` | `seated-side-v1` | The machine: frame, seat, pad or footplate, pulley, cable and handle, all fixed. |
| `row-machine-v1`, `lever-row-v1` | `seated-side-v1` | Row machines (#321): handles on levers hanging from a pivot high in front, a chest pad, and a weight stack or plates. |
| `cable-mid-v1`, `band-mid-v1` | `grounded-side-v1` | A cable column or band post 56 ahead of the first pose's hands, the pulley or hook level with them (#321). |
| `assisted-pullup-v1` | `support-side-v1` | The assisted dip machine's frame and knee pad, with handles at the top (#321). |
| `cable-crossover-high-v1` | `standing-front-v1` | A column each side with its pulley at the top, y 186 (#321). |
| `kettlebell-two-hand-v1` | `grounded-side-v1` | One kettlebell in both hands: the hands meet and the bell hangs 12 beyond them along the forearms. |
| `cable-low-v1` | `grounded-side-v1` | Cable column and low pulley at x −72 behind the figure; the rope is at the middle of the hands. |
| `back-extension-v1` | `seated-bench-v1` | Seat, a pad behind the upper back on a lever that turns with the torso, and a shin roller. No load. |
| `flat-bench-v1` | `supine-bench-v1`, `hinge-bench-side-v1`, `supine-barbell-v1`, `hip-thrust-side-v1` | Fixed. Supine: x −118 to 16, z −13 to 13, pad top 39. Hinge: x −62 to 64, z −27 to 3, pad top 44. 7-unit pad on two legs. |

The weights are always placed from the hand in the same frame, so they can't lag
or float; the checks confirm the gap is 0.

## The guide file

Copy the sample for your rig (see **Rigs at a glance**), or
`docs/guides/template.json` and delete its `_help` block, which lists every rig,
camera, equipment id and joint range (the checks report a guide that still has
it). Fields:

- `format`: always `"thoenefit-movement-guide"`. `version`: 1.
- `exercise`: the built-in slug from `web/private/src/Catalog.php`, for example `dumbbell-curl`.
- `title`: the exercise name in sentence case, shown under "Show movement".
- `rig`, `camera`, `equipment`: as above. On the shared-figure rigs `camera` must
  be the rig's camera id and `equipment` lists only ids that rig supports.
- `timing`: `move_ms` (time to move between poses, 300 to 3000) and `hold_ms`
  (pause on each pose, 200 to 3000). A pose can set its own `hold_ms`.
- `play` (optional, #348): `"hold"` for a held stretch. The player opens on the last pose
  (the hold) and does not play by itself; Play shows the first pose, moves through to the
  last once and stops there. The checks skip the way back from the last pose to the first,
  which is never shown. Needs at least two poses; give the last one a long `hold_ms`.
- `poses`: 1 to 6, in order. The player loops back from the last to the first,
  so the last pose should lead naturally into the first. A single pose (#350) is shown as a
  still picture with its description and no controls. Each has:
  - `id`: lower case, unique in the file.
  - `label`: one or two words, at most 12 characters (it sits under a thumbnail).
  - `description`: one sentence, at most 160 characters, agreeing with the
    exercise's written cue. Screen readers read it, and it shows under the figure.
  - `joints`: the angles above.
  - `arrow`: `"up"`, `"down"` or `null`, showing the direction of the next
    movement: curved at the hand on `standing-side-v1`, straight beside the
    rig's arrow point on the others.
- `review`: `status` (`draft`, then `pilot-checked` or `reviewed`), `checked`
  (date), `checked_by`, `checks` (what was compared), `references` (at least one
  reputable source), `limitations`.
- `source.artwork`: where the drawing comes from. For guides made this way it is
  always the shared rig.

Then add the exercise to `web/guides/index.json`.

## Checking a guide

1. Run `node tests/guides.test.mjs`. It checks the format, that the slug exists,
   joint limits, labels and descriptions, the review record, that limbs keep
   their length through the whole loop, and that the SVG has no inline styles
   (the site's security policy blocks them). On the shared-figure rigs it also
   checks contacts, that weights stay in the hands, and that everything fits the
   picture, at each pose and 9 frames between each pair. Files in
   `docs/guides/samples/` are checked the same way.
2. Run `node docs/guides/render-previews.mjs` and look at
   `docs/guides/<exercise>/sheet.svg`: every pose side by side. Samples go to
   `docs/guides/samples/<exercise>/`. To preview only some files, pass them:
   `node docs/guides/render-previews.mjs docs/guides/samples/goblet-squat.json`.
3. Compare each pose with the references: setup and stance, grip, which joints
   move and which stay fixed, range at the top and bottom, and the path of the
   weight. Write what you checked in `review.checks`.
4. Open the exercise on fit-test: it plays, steps, and fits a 320px phone.

A guide is complete only after both the asset review and the in-app check pass.
Generated pictures are never the authority on form; the references are.

## Checking a batch

Check a batch of guides together with one command (#305):

```sh
node docs/guides/batch.mjs barbell-row dumbbell-bent-over-row
node docs/guides/batch.mjs --manifest batch.json
```

A manifest names the batch and records exercises that can't be drawn yet:

```json
{
  "batch": "#315 curls",
  "slugs": ["barbell-curl", "reverse-grip-barbell-curl", "zottman-curl"],
  "blocked": { "zottman-curl": "grip turns over mid-rep" }
}
```

It refuses unknown or duplicate slugs. For every exercise it finds the guide (listed in
`web/guides/index.json`, written but not listed, missing, or blocked) and runs the format,
contact, grip and framing checks (`problems()`). It then regenerates the previews for the
batch, which also refreshes `web/guides/renders.json` for the whole index (the `legacy`
baseline is kept), and runs the full guide suite. The report lists each exercise, its sheet,
any problems, the suite's result and coverage:

```
Movement guide batch: #315 curls
Requested 3: 2 indexed, 0 not indexed, 0 missing, 1 blocked

  ok    barbell-curl  indexed  docs/guides/barbell-curl/sheet.svg
  ok    reverse-grip-barbell-curl  indexed  docs/guides/reverse-grip-barbell-curl/sheet.svg
  BLOCK zottman-curl  blocked  (grip turns over mid-rep)

Previews: generated
Guide suite (tests/guides.test.mjs): passed (307 passed, 0 failed)
Coverage: 18 of 271 built-in exercises have a guide in web/guides/index.json
```

It exits 1 when anything fails (a problem, a missing or unlisted guide, the previews or
the suite) and 2 for a bad command line. Blocked exercises are reported, not failed. A pass
is technical only: still compare the poses with the references and look at every sheet.
The tests for the command itself are `node tests/guide-batch.test.mjs`.

## Review checklist

- [ ] Slug is the exact built-in exercise; never a merely similar movement.
- [ ] Setup position and stance match the written cue.
- [ ] Grip and hand position are right, including any turn during the lift.
- [ ] Joints that should stay fixed do (for example the upper arm in a curl).
- [ ] Range of motion at both ends matches the references.
- [ ] No swinging or momentum shown unless the exercise calls for it.
- [ ] Descriptions agree with the written cue and are one sentence each.
- [ ] `node tests/guides.test.mjs` passes; previews regenerated.
- [ ] Checked in the app at 320px and 402px.
- [ ] Sheet and in-between frames inspected; validation recorded with `docs/guides/validate.mjs`.

## The player

- Sits under the written **Form cues** on the exercise page, and in an
  exercise's ••• sheet during a workout.
- Plays on its own while at least 40% of it is on screen; pauses when scrolled
  away, when the app is hidden, and stops for good when the page or sheet closes.
- People who ask for reduced motion see a still pose; Play steps through poses
  without movement.
- A held stretch (`"play": "hold"`, #348) opens still on its held pose. Play moves from the
  setup into the hold once and stops.
- A single-pose guide (#350, cardio machine setups) is a still picture with its
  description: no Play, Previous, Next, status line or thumbnails.
- Previous, Next and the pose thumbnails pause it on the chosen pose. Thumbnails
  use the same mint selected style as Pick muscle groups (#194).
- The status line ("2 / 4 · Lift") is announced by screen readers when someone
  steps through poses, not on every turn of the loop.
- If a guide can't load (offline and never opened, or a broken file), nothing is
  shown and the written cues stand alone.

## Coverage

`node docs/guides/batch.mjs` and `node docs/guides/validate.mjs --status` report coverage
from `web/guides/index.json` and `web/guides/validations.json`; the batch issues under #262
and #263 track each exercise. Don't keep a handwritten count here, and don't call the library
complete while exercises remain without a guide or a documented exclusion.

## Render fingerprints and admin review

Regenerate `web/guides/renders.json` with `node docs/guides/render-previews.mjs` after changing poses or renderer code. A targeted preview run also refreshes fingerprints for the full index. The fingerprint covers pose SVGs and sampled in-between frames. The fixed `legacy` entries preserve existing file-only review revisions for unchanged launch artwork. Changes to guide data or its rendered fingerprint return that guide to admin review.

## Agent validation (#305)

After inspecting a guide's rendered sheet and in-between frames against its references and
written cue, record it:

```sh
node docs/guides/validate.mjs --checks "What was compared" <slug> [<slug> ...]
node docs/guides/validate.mjs --status
```

`web/guides/validations.json` stores, per slug, the revision that was inspected (worked out
exactly as `GuideReviews::guides()` does), the date, `by` (always the agent, ending in
`(agent)`), the checks and the references. A guide whose current revision is recorded shows as
**Agent validated** in the admin review and needs no action; it is not a Good decision. A
flag, a reopen, or any change to the file or the drawing puts it back in Pending. See
`docs/guide-revision-pipeline.md`.
