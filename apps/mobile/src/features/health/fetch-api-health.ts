import { healthResponseSchema } from '@partiful-clone/shared'

/** What the app knows about the API: reachable with its database state, or not reachable. */
export type ApiHealth =
  | { isReachable: true, database: 'ok' | 'unreachable' }
  | { isReachable: false }

/** Asks the API for `/health`. Any network error, bad status or malformed body means unreachable. */
export async function fetchApiHealth(apiUrl: string, fetcher: typeof fetch = fetch): Promise<ApiHealth> {
  try {
    const response = await fetcher(`${apiUrl}/health`)
    if (!response.ok) return { isReachable: false }
    const parsed = healthResponseSchema.safeParse(await response.json())
    return parsed.success ? { isReachable: true, database: parsed.data.database } : { isReachable: false }
  } catch {
    return { isReachable: false }
  }
}

/** One line a developer can read at a glance. */
export function describeApiHealth(health: ApiHealth | undefined): string {
  if (health === undefined) return 'Checking the API…'
  if (!health.isReachable) return 'API unreachable'
  return health.database === 'ok' ? 'API connected · database ok' : 'API connected · database unreachable'
}
