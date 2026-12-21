# TypeScript monorepo: Expo app, Fastify API, Postgres

The app is React Native via Expo (Expo Router), the API is Node + Fastify, data lives in Postgres via Drizzle ORM, and request/response contracts are zod schemas in a shared package — all in one pnpm workspace. One language end to end lets the app and API share types and validation, and `docker compose` (Postgres + an S3-compatible store for images: RustFS, since MinIO no longer publishes images) gives a one-command local setup, which matters because the project is local-only with no deployment target.

## Considered Options

- **Supabase (local)**: less code for auth/storage/realtime, but pushes domain rules (capacity, waitlist promotion, approvals, permissions) into RLS policies and SQL functions that are harder to test and read.
- **NestJS**: more structure than a single-developer local project needs.
