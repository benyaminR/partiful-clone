import type { NominatimSettings } from './location-search.ts'
import type { ObjectStorageSettings } from './object-storage.ts'

/** The API's settings, from the environment, with defaults that match docker-compose.yml. */
export interface Config {
  databaseUrl: string
  port: number
  /** Signs access tokens. The default is for local development only. */
  accessTokenSecret: string
  objectStorage: ObjectStorageSettings
  /** Where Location Suggestions come from (OpenStreetMap). */
  nominatim: NominatimSettings
  /** Giphy's API key, for the GIF picker; without one, the GIF picker is hidden. */
  giphyApiKey: string | null
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    databaseUrl: env.DATABASE_URL ?? 'postgres://partiful:partiful@localhost:5432/partiful',
    port: Number(env.API_PORT ?? 4000),
    accessTokenSecret: env.ACCESS_TOKEN_SECRET ?? 'local-development-access-token-secret',
    objectStorage: {
      endpoint: env.S3_ENDPOINT ?? 'http://localhost:9000',
      accessKey: env.S3_ACCESS_KEY ?? 'partiful',
      secretKey: env.S3_SECRET_KEY ?? 'partiful-secret',
      bucket: env.S3_BUCKET ?? 'partiful',
    },
    nominatim: readNominatimSettings(env),
    giphyApiKey: env.GIPHY_API_KEY || null,
  }
}

function readNominatimSettings(env: NodeJS.ProcessEnv): NominatimSettings {
  return {
    searchUrl: env.NOMINATIM_SEARCH_URL ?? 'https://nominatim.openstreetmap.org/search',
    userAgent: env.NOMINATIM_USER_AGENT ?? 'partiful-clone/0.0.0 (unofficial non-commercial learning clone; https://github.com/benyaminR/partiful-clone)',
  }
}
