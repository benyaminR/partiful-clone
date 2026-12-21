# Partiful Clone

> **Unofficial, non-commercial learning project.** Not affiliated with, endorsed by, or connected to Partiful. No Partiful assets are used.

A React Native (Expo) event-planning app with a local TypeScript backend, modelled on the features of Partiful: events with rich customization, RSVPs with capacity/waitlist/approvals, activity feeds and photo albums, communities with realtime rooms, a calendar, and discovery.

- [Product & technical spec](docs/SPEC.md)
- [Glossary (domain language)](GLOSSARY.md)
- [Architecture decision records](docs/adr/)
- [Build pipeline (project-flow)](.project-flow/README.md)

## Layout

| Path | What |
|---|---|
| `apps/api` | Fastify API, Drizzle (Postgres), Vitest integration tests |
| `apps/mobile` | Expo app (Expo Router), Jest (jest-expo) |
| `packages/shared` | zod schemas and types shared by the API and the app |
| `docker-compose.yml` | Postgres and RustFS (S3-compatible object storage) |

## Local setup

You need Node 22+, pnpm (`corepack enable pnpm`), Docker Desktop, and Xcode with the iOS Simulator.

```bash
pnpm install
```

Start Postgres and object storage, apply migrations and run the API on http://localhost:4000:

```bash
pnpm dev
```

Optionally, create demo data and the [test Users](#test-users):

```bash
pnpm seed
```

In a second terminal, start the app and press `i` to open it in the iOS Simulator:

```bash
pnpm mobile
```

The Home tab shows "API connected · database ok" when the app reaches the API. Every setting has a working default; see [.env.example](.env.example) to override one.

## Commands

| Command | What it does |
|---|---|
| `pnpm services` / `pnpm services:down` | Start / stop Postgres and object storage |
| `pnpm db:migrate` | Apply database migrations |
| `pnpm seed` | Create demo data: the test Users below, Cities (New York, Hamm), ~40 Public Events, Collections and a week of RSVP and Interested activity for Trending (safe to run again) |
| `pnpm --filter ./apps/api run db:generate` | Write a migration after changing `apps/api/src/schema.ts` |
| `pnpm smoke` | Run the Maestro smoke flows in the iOS Simulator (see [Smoke tests](#smoke-tests)) |
| `pnpm lint` / `pnpm typecheck` / `pnpm test` | Run a check across every package |

The API's tests need `pnpm services` running. Each test run creates its own database and object-storage bucket and drops both afterwards.

## Smoke tests

[Maestro](https://maestro.dev) flows in `apps/mobile/.maestro` cover the main journeys end to end:

- `event-journey.yaml`: sign up → create and publish an Event → a second User (seeded `grace`) RSVPs via the Event Link → Comment → Host Blast.
- `community-journey.yaml`: create a Community → post a Room Message in a Room (as seeded `ada`).

The flows drive the app by its bundle identifier and `partiful-clone://` links, which Expo Go has neither of, so they need a development build. With Maestro installed (`brew install maestro`) and the stack running and seeded (`pnpm dev`, `pnpm seed`), build and open the app in the iOS Simulator, and keep its Metro running:

```bash
pnpm --filter ./apps/mobile exec expo run:ios
```

Then, in another terminal, run:

```bash
pnpm smoke
```

Each run signs up a fresh User, so it can repeat against the same database. Run one flow with `maestro test apps/mobile/.maestro/community-journey.yaml`. The flows need the Simulator, so they are not part of `pnpm test`.

## Test Users

`pnpm seed` creates 20 Users. Each logs in with password **`partiful-test`** as `<name>@partiful-clone.test`:

`ada`, `grace`, `alan`, `linus`, `margaret`, `dennis`, `barbara`, `ken`, `radia`, `tim`, `hedy`, `edsger`, `frances`, `donald`, `katherine`, `john`, `annie`, `guido`, `sophie`, `yukihiro`

For example: `ada@partiful-clone.test` / `partiful-test`. Their profiles are already set up (e.g. Ada Lovelace), so they skip profile setup; `ada`, `grace`, `alan`, `linus` and `margaret` have phone numbers `+1 212 555 0101` to `0105` for contact matching.

## Scope notes

- Local development only — no deployment or hosting.
- Email + password auth (no phone/OTP).
- Notifications and payments are mocked.
