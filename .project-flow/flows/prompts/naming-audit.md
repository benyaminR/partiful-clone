Do a hard naming audit of the run branch `{{run.branch}}`, spec #{{inputs.spec}}.

Every Unit is merged and green, and each Unit's review checked its own names. You are the only
reader who sees the names of all Units together, so the audit is relentless: every name, string,
comment and test title that the branch adds. Read the spec issue with `gh issue view {{inputs.spec}}`.

**Change no code.** This is a report only. The rules are `GLOSSARY.md` (its terms and its *Avoid*
words), plus `CLAUDE.md` and `AGENTS.md` if they exist.

## What to audit

`git diff {{run.base}}...{{run.branch}}` is the change. Read it area by area: `packages/shared`,
`apps/api` (routes, schema, jobs, WebSocket messages), `apps/mobile` (screens, hooks, copy),
tooling, tests. Done when you have read every added line of each area.

1. **The shape of each name**: functions start with their verb, booleans start with `is`, `has`
   or `can`, and the name states the effect.
2. **The words.** Each GLOSSARY *Avoid* word, in a name, a string, user-facing copy, a comment, a
   test title, a log line or a route. Copy says "Guest", never "attendee"; "Event", never "party".
3. **One concept, one word, across the Units**, and one name for one thing — across the zod
   schema, the database table, the route and the screen.
4. **New concepts with no term** in `GLOSSARY.md`.
5. **A name that does not match its value or its body.**

Keep the **wire names** (JSON fields, database tables and columns, routes, deep-link paths,
WebSocket message types) in the report, but mark each one: a rename there needs a migration or a
change on both sides of the API.

## What to return

Markdown, for the pull request body. Start with `## Naming audit`. Then two lists, each with one
bullet for each finding, or `None found.`:

- `### Must fix` — a break of a rule above.
- `### Should fix` — a name that is correct but unclear.

Each bullet: `file:line`, the name, the rule it breaks, the name to write, and `(wire)` for a wire
name. Group the bullets that are one rename across files.
