# project-flow for partiful-clone

[`flows/partiful-clone.yaml`](flows/partiful-clone.yaml) builds every Unit of a spec issue on one
run branch, then reviews the whole branch and opens one PR against `main`.

Per Unit (3 at a time): implement test-first → unit gate → review and fix → unit gate → simplify
(only when the complexity scan finds something) → merge into the run branch under a lock → full
gate → close the Unit's issue. A red gate after a merge undoes the merge and sends the Unit back
to implement. After the last Unit: spec review, naming audit and architecture review (reports
only), then the PR.

## Writing a spec and its Units

**Spec**: any open issue. Its body describes the feature or points to the spec doc
(see [#47](https://github.com/benyaminR/partiful-clone/issues/47)).

**Unit**: an open issue with the label **`ready-for-agent`** and these sections:

```md
## Parent

#47

## What to build

The end-to-end behaviour, from the user's point of view.

## Acceptance criteria

- [ ] …

## Blocked by

- #12
- #15
```

- The parent is either the `## Parent` section's first `#N`, **or** a native GitHub sub-issue
  link to the spec. #47's Units use sub-issues.
- `## Blocked by` lists the Units this one waits for, or says `None (can start immediately)`.
  A blocker that is open but not a Unit of the same spec stops discovery. Closed blockers are fine.
- Each Unit's issue is closed when it merges into the run branch.

## Commands

Run from the repo root. The flow needs Docker running, `pnpm` and `gh` (signed in).

```bash
project-flow start partiful-clone --spec 47 --dry-run   # walk every node, run only discovery
```

```bash
project-flow start partiful-clone --spec 47             # real run; --no-pr, --no-baseline
```

```bash
project-flow status                                     # the run's grid
```

```bash
project-flow logs --item 5 --follow                     # one Unit's log; no --item for the run
```

```bash
project-flow resume                                     # continue a stopped run
```

`project-flow stop` stops a run, and `project-flow runs` lists them.

## What the gates run

All checks run per package via `pnpm --filter ./<package> run <script>`:

| Group | Checks | Unit gate runs it when the Unit touched |
|---|---|---|
| shared | `lint`, `typecheck`, `test` of `packages/shared` | `packages/shared/**`, root config |
| api | `docker compose -p partiful-clone up -d --wait`, then `lint`, `typecheck`, `test` of `apps/api` | `apps/api/**`, `packages/shared/**`, `docker-compose.yml`, root config |
| mobile | `lint`, `typecheck`, `test` of `apps/mobile` | `apps/mobile/**`, `packages/shared/**`, root config |

Root config = `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `tsconfig*.json`,
`eslint.config.*`.

- **Unit gate**: only the groups whose paths the Unit changed.
- **Full gate**: all three groups. It runs as the baseline before any Unit, and after every merge.
- A check that fails with a Postgres connection error is retried once.
- The repo has no CI yet. When CI is added, make it run the full gate's checks.

The complexity scan ([`scripts/complexity.mjs`](scripts/complexity.mjs)) runs ESLint's
`complexity` (10), `max-depth` (4), `max-params` (4), `max-nested-callbacks` (3) and
`max-lines-per-function` (120) over the Unit's changed source files (tests excluded).

## The workspace contract

The gates assume this layout. Unit #1 (project skeleton) builds it; the implement prompt holds
every Unit to it:

- A pnpm workspace with `apps/api`, `apps/mobile` and `packages/shared`, each with `lint`,
  `typecheck` and `test` scripts.
- A committed `pnpm-lock.yaml`.
- One flat `eslint.config.js` at the root.
- A root `docker-compose.yml` with Postgres and RustFS (S3-compatible object storage).
- Each API test run creates and drops its own database, so parallel worktrees can share the one
  compose Postgres.

Until `package.json` exists, `install` does nothing and the baseline is skipped.
