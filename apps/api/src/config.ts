/** The API's settings, from the environment, with defaults that match docker-compose.yml. */
export interface Config {
  databaseUrl: string
  port: number
  /** Signs access tokens. The default is for local development only. */
  accessTokenSecret: string
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    databaseUrl: env.DATABASE_URL ?? 'postgres://partiful:partiful@localhost:5432/partiful',
    port: Number(env.API_PORT ?? 4000),
    accessTokenSecret: env.ACCESS_TOKEN_SECRET ?? 'local-development-access-token-secret',
  }
}
