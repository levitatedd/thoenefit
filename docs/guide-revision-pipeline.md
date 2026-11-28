# Movement guide revisions and batches (#305)

How a guide gets fixed or added, from feedback to production. There is no paid or
automatic AI step: people choose the work, and guides ship through the normal release flow.

## Feedback and pickup

- The admin reviews guides in **Settings → Admin → Movement guide review** (#277). New or
  changed guides arrive there as **Pending** by themselves, because each guide's revision is a
  fingerprint of its file and its drawing (#304).
- **Needs revision** saves the note and files a GitHub issue labelled `bug` and
  `guide revision`, which the Project board shows in its **Guide Revisions** column.
  People using the app can also flag a guide (#282); flags put it back in the queue.
- **Pickup is manual.** Mike checks the Guide Revisions column from time to time and
  chooses what to work on. Nothing polls it, and nothing hands issues to a model.
- **Good** is the owner's feedback on that revision. It is not a release gate or a deploy
  trigger, and only Mike saves it: nobody marks a guide Good on his behalf.

## Who does what

- **Rig work** (Claude): a capability the shared renderer is missing (a support, grip,
  equipment or camera) lands in its own PR with a tested sample in `docs/guides/samples/`
  and the contract in `docs/movement-guides.md`.
- **Guide authoring** (Codex or ChatGPT): exercise-specific pose JSON, references and
  previews, using a supported rig and the family samples. Batches come from the issues
  under #262 and #263; once a batch's rig is ready, its guides need no further Claude pass.
  Each guide still has to match its own exercise, equipment, support, grip, range, written
  cue and references. Don't copy one generic movement onto exercises it doesn't fit.

## Checking a batch

Run the batch command (see **Checking a batch** in `docs/movement-guides.md`):

```sh
node docs/guides/batch.mjs <slug> [<slug> ...]
node docs/guides/batch.mjs --manifest batch.json
```

It checks the slugs, the index, every guide's format, contacts, grips and framing, then
regenerates the previews and fingerprints and runs the full guide suite. It exits non-zero
on any failure. Passing it is technical only: comparing poses with the references and
looking at every sheet are still done by hand.

For a single-guide revision PR, the scope guard confirms it changes only that guide's JSON,
its previews and the fingerprint manifest:

```sh
node .github/scripts/guide-revision-scope.mjs <base-sha> <candidate-sha> <exercise-slug>
```

Use full commit SHAs. It checks file scope only; the guide suite checks the guide itself.

## Delivery

- One PR into `staging` per ready batch (or per revision), separate from rig changes. It has
  the guide JSON, the regenerated previews and `web/guides/renders.json`, the index entries,
  and a short handoff: exact slugs, checks run, limitations and blockers. Link revision
  issues with `Refs #N`.
- Merge after the **Checks** job passes; fit-test deploys, and the guides appear in the
  admin queue as Pending.
- Production goes through the normal release PR from `staging` into `main`. Animation-only
  batches have Mike's standing authorization to release after the technical and source
  checks; they don't wait for each pose's review. Never copy guide files to production
  outside the release flow, and never bypass branch protection or deploy verification.
- Closeout follows CLAUDE.md: verify the production build, then update #1 and close the
  delivered issues. Track authored, integrated, checked, deployed and admin-reviewed as
  separate states: a prepared rig or sample is not a shipped guide.
