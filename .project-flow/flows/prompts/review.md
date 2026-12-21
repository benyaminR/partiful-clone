Review and fix the work on issue #{{item.id}} of spec #{{inputs.spec}}.

The work is committed and its gate is green. Your job is to raise its quality and its faithfulness
to the issue — and then to **apply the fixes yourself**.

- Do not rewrite history. The implement session's commits stay exactly as they are.
- **Do not run the gate.** No whole test suite, no lint of every package. The orchestrator runs
  the gate after you exit. You may run the tests of the files you changed, by name, for example
  `pnpm --filter ./apps/api run test -- <file>`, and typecheck the package you changed.
- Fetch anything from the tracker with `gh issue view <number>`.

## Step 1 — review

Invoke the `mattpocock-skills:code-review` skill. Give it what you already have:

- **The fixed point is the merge base with `{{run.branch}}`.** The diff under review is
  `git diff {{run.branch}}...HEAD`.
- **The spec source is issue #{{item.id}}**, whose body is below, plus `docs/SPEC.md`. Read the
  spec issue with `gh issue view {{inputs.spec}}`.
- **The standards** are `GLOSSARY.md`, `docs/adr/`, the workspace contract in
  `.project-flow/README.md`, and `CLAUDE.md` / `AGENTS.md` if they exist.

## Step 2 — fix

Fix what is real:

- Fix every **Spec** finding — a missing or wrong acceptance criterion, or a broken domain rule of
  `docs/SPEC.md` section 2, is the failure this whole pipeline exists to catch.
- Fix **Standards** findings that are hard violations of a documented repo standard, including
  an ADR the diff undoes.
- A finding you decide not to fix is fine; say so and say why. Do not fix a nitpick that makes the
  code worse.
- **Check every name the diff adds against `GLOSSARY.md`, and fix each one that breaks it**: one
  word for one concept, the glossary's term where one exists, and no *Avoid* word in a name, a
  string, a comment or a test title. A new term goes into `GLOSSARY.md` in the same change.
- Check that the API's tests still create their own database (see the workspace contract): a test
  that shares state breaks parallel runs.
- Fix each known gap of the implement report below that the issue asks for.

## An earlier review

If the text below is not empty, your last run's edits turned the gate red. The worktree still has
them. Fix that failure first, then finish the review:

```
{{last_failure}}
```

## The implement session's report

```
{{implement.output}}
```

## The issue under review

### #{{item.id}} — {{item.title}}

{{item.body}}

## What to return

The findings of both axes, what you fixed, and what you did not fix and why. A machine reads this
text: no greeting, no sign-off.
