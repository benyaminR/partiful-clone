import Fastify, { type FastifyInstance } from 'fastify'
import websocket from '@fastify/websocket'
import { drizzle } from 'drizzle-orm/postgres-js'
import type { HealthResponse } from '@partiful-clone/shared'
import { registerActivityFeedRoutes } from './activity-feed-routes.ts'
import { sendDueAutoReminders } from './auto-reminders.ts'
import { registerBlastRoutes } from './blast-routes.ts'
import { registerCardRoutes } from './card-routes.ts'
import { registerCalendarSyncRoutes } from './calendar-sync-routes.ts'
import { registerCommunityRoutes, registerCommunityTabRoutes } from './community-routes.ts'
import { registerContactMatchingRoutes } from './contact-matching-routes.ts'
import { registerAuthRoutes } from './auth-routes.ts'
import { createGiphyGifSearch, type GifSearch } from './gif-search.ts'
import { registerGifRoutes } from './gif-routes.ts'
import { createNominatimLocationSearch, type LocationSearch } from './location-search.ts'
import { registerLocationRoutes } from './location-routes.ts'
import { createObjectStorage, type ObjectStorage } from './object-storage.ts'
import { sendDuePersonalReminders } from './personal-reminders.ts'
import { registerPhotoAlbumRoutes } from './photo-album-routes.ts'
import { registerProfileRoutes } from './profile-routes.ts'
import { registerRoomRoutes } from './room-routes.ts'
import { registerSearchRoutes } from './search-routes.ts'
import { closeRsvpsPastDeadline } from './rsvp-options.ts'
import { createScheduler } from './scheduler.ts'
import { readConfig } from './config.ts'
import { createLiveUpdates } from './live-updates.ts'
import { registerExploreRoutes } from './explore-routes.ts'
import { registerCalendarRoutes } from './calendar-routes.ts'
import { registerEventRoutes } from './event-routes.ts'
import { registerEventPreviewRoutes } from './event-preview-routes.ts'
import { registerInviteRoutes } from './invite-routes.ts'
import { registerMutualRoutes } from './mutual-routes.ts'
import { registerNotificationRoutes } from './notification-routes.ts'
import { isDatabaseReachable, type Sql } from './database.ts'
import { IMAGE_CONTENT_TYPES, MAX_IMAGE_BYTES } from './images.ts'
import * as schema from './schema.ts'

export interface AppDependencies {
  sql: Sql
  accessTokenSecret?: string
  objectStorage?: ObjectStorage
  locationSearch?: LocationSearch
  /** Where the GIF picker finds GIFs; `null` hides it. */
  gifSearch?: GifSearch | null
  /** The time the API runs at: when RSVP Deadlines pass and Auto-Reminders fall due. */
  clock?: () => Date
}

/** How often the scheduler runs its jobs by default. */
const SCHEDULER_INTERVAL_MS = 30_000

/** The Fastify app with every route and the scheduler's jobs, built over its dependencies so tests can inject their own. */
export function buildApp(
  {
    sql,
    accessTokenSecret = readConfig().accessTokenSecret,
    objectStorage = createObjectStorage(readConfig().objectStorage),
    locationSearch = createNominatimLocationSearch(readConfig().nominatim),
    gifSearch = createGifSearch(readConfig().giphyApiKey),
    clock = () => new Date(),
  }: AppDependencies,
  { logger = false, schedulerIntervalMs = SCHEDULER_INTERVAL_MS } = {},
): FastifyInstance {
  const app = Fastify({ logger })
  const db = drizzle(sql, { schema })

  app.get('/health', async (): Promise<HealthResponse> => ({
    status: 'ok',
    database: (await isDatabaseReachable(sql)) ? 'ok' : 'unreachable',
  }))

  // Images (profile photos, Community avatars, Covers, Photo Album photos, Blast images, Room Photos) arrive as their raw bytes, typed by their Content-Type.
  app.addContentTypeParser(IMAGE_CONTENT_TYPES, { parseAs: 'buffer', bodyLimit: MAX_IMAGE_BYTES }, (_request, body, done) => done(null, body))

  registerAuthRoutes(app, db, accessTokenSecret)
  registerEventRoutes(app, db, accessTokenSecret, objectStorage, clock)
  registerEventPreviewRoutes(app, db)
  registerPhotoAlbumRoutes(app, db, accessTokenSecret, objectStorage)
  registerBlastRoutes(app, db, accessTokenSecret, objectStorage)
  registerProfileRoutes(app, db, accessTokenSecret, objectStorage)
  registerCardRoutes(app, db, accessTokenSecret, objectStorage)
  registerCalendarSyncRoutes(app, db, accessTokenSecret)
  registerLocationRoutes(app, accessTokenSecret, locationSearch)
  registerNotificationRoutes(app, db, accessTokenSecret)
  registerMutualRoutes(app, db, accessTokenSecret)
  registerSearchRoutes(app, db, accessTokenSecret)
  registerExploreRoutes(app, db, accessTokenSecret)
  registerCalendarRoutes(app, db, accessTokenSecret)
  registerContactMatchingRoutes(app, db, accessTokenSecret)
  registerInviteRoutes(app, db, accessTokenSecret, clock)
  registerGifRoutes(app, accessTokenSecret, gifSearch)
  registerCommunityRoutes(app, db, accessTokenSecret, objectStorage)
  registerCommunityTabRoutes(app, db, accessTokenSecret, clock)

  // Live routes need the WebSocket plugin loaded first, so they are registered after it.
  const liveUpdates = createLiveUpdates()
  app.register(websocket)
  app.register(async (scope) => registerActivityFeedRoutes(scope, db, accessTokenSecret, liveUpdates, objectStorage))
  app.register(async (scope) => registerRoomRoutes(scope, db, accessTokenSecret, liveUpdates, objectStorage))

  // The scheduler runs while the app is ready, and stops with it.
  const scheduler = createScheduler({
    jobs: [closeRsvpsPastDeadline(db), sendDueAutoReminders(db), sendDuePersonalReminders(db)],
    intervalMs: schedulerIntervalMs,
    clock,
    onError: (job, error) => app.log.error({ err: error }, `Job failed: ${job.name}`),
  })
  app.addHook('onReady', async () => { scheduler.start() })
  app.addHook('onClose', async () => { await scheduler.stop() })

  return app
}

/** Giphy's GIFs with `giphyApiKey`, or none without a key. */
const createGifSearch = (giphyApiKey: string | null): GifSearch | null => giphyApiKey === null ? null : createGiphyGifSearch(giphyApiKey)
