Simplify the complexity findings in the work on issue #{{item.id}} of spec #{{inputs.spec}}.

The work is committed, reviewed, and its gate is green. The complexity scan (ESLint's
`complexity`, `max-depth`, `max-params`, `max-nested-callbacks` and `max-lines-per-function`) then
found code in the TypeScript files this issue changed. Your job is the findings and nothing else.

## The findings

Print them with:

```
node .project-flow/scripts/complexity.mjs {{run.branch}} --report
```

The diff under you is `git diff {{run.branch}}...HEAD`. A finding in a function this diff did not
touch came from an earlier Unit: keep it and say so.

## What you must not do

- **Do not touch a function the findings do not name.** The rest of the diff was reviewed.
- **Do not change behaviour.** This is a refactor: same inputs, same outputs, same side effects,
  same rendered UI.
- **Do not edit a test to fit your change.** A test that goes red says the refactor is wrong. Fix
  the refactor or revert it.
- **Do not add an abstraction.** No new interface, strategy object, configuration, registry, or
  helper module for one caller. Extracting a well-named function (or a small component, for a long
  screen) out of a long one is the move. Names follow `GLOSSARY.md`.
- Do not rewrite history.

A finding you decide to keep is allowed. Say which one, and why keeping it is better than the change
that would clear it.

## Check yourself

Run the scan again and see the count fall. Then run `lint`, `typecheck` and `test` of the packages
you changed, for example `pnpm --filter ./apps/api run test`. The orchestrator runs the gate after
you exit: **if it is red, it throws your whole change away and merges the reviewed code.** If you
cannot make a refactor green, revert that refactor and keep the finding.

## The issue

### #{{item.id}} — {{item.title}}

{{item.body}}

## What to return

Each finding, and what you did with it: cleared, or kept and why. A machine reads this text.
