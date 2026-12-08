# Movement guide revisions and batches (#305)

How a guide gets added or fixed, from authoring to production. Since Mike's decision of
7 December 2026, **Claude owns the whole process**: rigs, poses, references, previews,
validation, revisions, release and issue closeout. There is no ChatGPT/Codex handoff, no
paid or automatic AI step, and no routine owner review. Mike is asked only about genuine
exceptions.

## Statuses

Each indexed guide has a **revision**: a fingerprint of its JSON file and its rendered
artwork (#304). Any change to either gives a new revision. In **Settings → Admin → Movement
guide review** (#277) a guide is:

| status | meaning | needs Mike? |
| --- | --- | --- |
| **Agent validated** | Claude inspected this exact revision and recorded it in `web/guides/validations.json` | no |
| **Pending review** | not validated at this revision, reopened by the admin, or flagged by someone (#282) | yes: these are the exceptions |
| **Good** / **Needs revision** | Mike's own decision on this revision | already decided |

A human decision on the current revision always wins over the agent's. A validation never
counts as Good, never names a person, and is never saved in the decisions table. Changing a
guide's poses or anything that changes its drawing leaves the old validation behind, so the
guide is Pending until it is inspected again.

## Authoring and validating a batch

1. Branch from `staging` (`chore/guides-<batch>` for guides, a separate branch for rig work).
2. If an exercise needs a capability the renderer lacks (support, grip, equipment, camera,
   rig), add it to `web/js/guides.js` with a sample in `docs/guides/samples/`, documented in
   `docs/movement-guides.md`. Don't draw a different exercise's mechanics instead.
3. Write each guide from its exercise-specific references (StrengthLog, ACE, NASM and the
   like) and the written cue in `web/private/src/Catalog.php`, add it to
   `web/guides/index.json`, then run the batch command:

   ```sh
   node docs/guides/batch.mjs <slug> [<slug> ...]
   ```

4. **Look at the output.** Render every sheet (`docs/guides/<slug>/sheet.svg`) and the
   frames between poses, and compare setup, grip, contacts, fixed joints, range, path and
   layering with the references and the cue. Passing the checks is technical only. Fix and
   look again until nothing is wrong.
5. Record the validation for exactly the guides you inspected:

   ```sh
   node docs/guides/validate.mjs --checks "What was compared" <slug> [<slug> ...]
   node docs/guides/validate.mjs --status
   ```

   Re-run `render-previews.mjs` (the batch command does) before recording, so the revision
   matches what the server computes. A shared renderer change alters many fingerprints: look
   at every affected guide again before re-recording it.
6. If a guide can't be drawn correctly yet, leave it out of the index and list it as
   blocked in the batch manifest and its issue, with the missing capability.

## Revision requests

**Needs revision** in the admin review files a GitHub issue (labels `bug`, `guide revision`).
Claude picks these up without waiting to be asked: reproduce the problem in the rendered
output, fix the guide or the renderer, re-inspect every guide the fix touches, record
fresh validations and ship it. The issue is closed after the fix is live in production. If
the request is ambiguous or needs Mike's judgment, comment on the issue with the evidence,
what was tried and a recommendation, and leave it Pending.

## Exceptions for Mike

Only these go to Mike: unresolved defects, form that references disagree on, a missing
capability that changes scope, or a decision only he can make. Report the exact slug, the
evidence (sheet or frame), what was tried and the proposed next step, in #305's checkpoint
and the final report.

## Delivery

- One PR into `staging` per batch (or per revision fix), separate from large rig changes.
  It has the guide JSON, regenerated previews, `web/guides/renders.json`,
  `web/guides/validations.json` and the index entries. Link batch and revision issues with
  `Refs #N`.
- Merge after **Checks** passes; fit-test deploys. Verify the guides there.
- Production goes through the normal release PR from `staging` into `main`. Animation-only
  releases have Mike's standing authorization; they still need passing checks and no known
  defects. Never bypass branch protection or deploy verification, and never release
  unrelated features under this authorization.
- Closeout follows CLAUDE.md: verify the production build, update the batch checklists, #1,
  #262/#263 and the board, and close only what is fully delivered. Track authored, validated,
  deployed, blocked and human-reviewed counts separately.

## Session checkpoint

Progress across sessions is kept in a checkpoint comment on #305: completed work, current
work, branches, open PRs, validation results, deploy status, blockers and the exact next
task. Update it after every batch and milestone; when resuming, read it, reconcile it with
the repository, and continue.
