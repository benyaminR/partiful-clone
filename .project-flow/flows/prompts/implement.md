Implement issue #{{item.id}} of spec #{{inputs.spec}} in this repository.

You are on the item branch of this issue, cut from the last green commit of `{{run.branch}}`.
This worktree is yours alone. Read the spec issue with `gh issue view {{inputs.spec}}`.

Where the issue is ambiguous, pick the reading that best fits the spec, and record the assumption
in your report. If the issue or the spec names a skill to use for this work, use it.

## Read first

- `docs/SPEC.md`: the product and technical spec. Its section 2 (domain rules) is the source of
  truth for Guest Status, Capacity, permissions, Visibility, Blocks and Opt-Outs.
- `GLOSSARY.md`: **names follow it.** Use its terms for types, functions, routes, tables, strings
  and test titles, and never one of its *Avoid* words. A new domain term goes into `GLOSSARY.md`
  in the same change. The review and a naming audit of the whole branch reject the rest.
- `docs/adr/`: decisions you must not undo (stack, every Guest is a signed-in User, mocked
  notifications and payments, no Organizations, custom-scheme links).
- `CLAUDE.md` and `AGENTS.md`, if they exist.

## The workspace contract

The gates depend on this layout. Keep it, and if your issue creates the workspace, build exactly it:

- A pnpm workspace: `apps/api` (Fastify), `apps/mobile` (Expo, Expo Router), `packages/shared`
  (zod schemas and shared types).
- Each of the three packages has `lint`, `typecheck` and `test` scripts. Commit `pnpm-lock.yaml`.
- One flat `eslint.config.js` at the root covers every package.
- `docker-compose.yml` at the root runs Postgres and RustFS (S3-compatible object storage) on their default ports.
- The API's tests need only that compose stack. **Each test run creates its own uniquely named
  Postgres database, migrates it, and drops it afterwards**: several worktrees run the suite at
  the same time against the same server, so tests never share a database. Defaults (connection
  URL, object-storage credentials) work with no `.env`.

## How to build it — test first

Use the `mattpocock-skills:tdd` skill and work its red → green loop.

**The seams are already agreed** (spec section 6). Do not invent a new one:

- **API behaviour**: integration tests through the HTTP routes (Fastify `inject`) against real
  Postgres. Domain rules are tested here.
- **Shared contracts**: unit tests of the zod schemas in `packages/shared`.
- **Mobile**: unit tests only for logic that is not plain rendering (hooks, formatters, state).
  Screens are verified by the Maestro smoke flows, not by your tests.

- Red before green, one vertical slice at a time, only enough code to pass the test in front of you.
- Expected values come from the issue's `## What to build`, its acceptance criteria and the spec —
  never recomputed the way your own code computes them.
- **Do not refactor as part of the loop.** A review session runs on this branch after you exit.

## You are not alone on this machine

Other Units of this spec build at the same time, each in its own worktree, each running its gate
against the same compose Postgres. Never wait for another run and never look for one. A failure
your change cannot explain is usually a test that shares state (a fixed database name, a fixed
port, a fixed object-storage bucket) or waits on a time instead of a condition: fix that, keep the
assertion, and say what you did in your report. Never stop or recreate the compose containers.

## The gate you must pass

Run the checks of the packages you changed, and fix what they report until they are green:

```
docker compose -p partiful-clone up -d --wait     # once, if the API's tests need it
pnpm --filter ./packages/shared run lint && pnpm --filter ./packages/shared run typecheck && pnpm --filter ./packages/shared run test
pnpm --filter ./apps/api run lint && pnpm --filter ./apps/api run typecheck && pnpm --filter ./apps/api run test
pnpm --filter ./apps/mobile run lint && pnpm --filter ./apps/mobile run typecheck && pnpm --filter ./apps/mobile run test
```

A change to `packages/shared` or to root config is a change to every package. While you work, run
single test files: `pnpm --filter ./apps/api run test -- <file>`.

Give each command a Bash `timeout` of three times its time. A command that reaches its timeout is
hung, not slow: read what it printed and find the cause. The shell is zsh on macOS: there is no
`timeout` command. The orchestrator runs the gate after you exit, and **its result is the only one
that counts** — do not report success you have not seen.

## An earlier attempt

Every attempt after the first runs in the same worktree, with the work of the attempt before it
already committed. Build on that work — do not delete it and start again. If the text below is not
empty, it is why the last attempt failed:

```
{{last_failure}}
```

## The issue

### #{{item.id}} — {{item.title}}

{{item.body}}

## What to return

A short report: what you built, which acceptance criteria you believe are met, any assumption you
made, and the gate result you last saw. End with `## Known gaps`: each criterion, rule or detail
you did not build or could not match, and why. Write `None.` if there is none. A machine reads
this text: no greeting, no sign-off.
