/** What Explore is switched to: a City, or Near me, which shows the City nearest the device. */
export type ExploreLocation = { kind: 'city', cityId: string } | { kind: 'near-me' }

/** Where the choice is kept between app restarts. */
export interface ExploreLocationStorage {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
}

const EXPLORE_LOCATION_KEY = 'explore-location'

/** The choice kept on this device, or nothing for one never kept or unreadable. */
export async function readExploreLocation(storage: ExploreLocationStorage): Promise<ExploreLocation | undefined> {
  const text = await storage.getItem(EXPLORE_LOCATION_KEY)
  if (text === null) return undefined
  let kept: unknown
  try {
    kept = JSON.parse(text)
  } catch {
    return undefined
  }
  if (typeof kept !== 'object' || kept === null) return undefined
  const { kind, cityId } = kept as Record<string, unknown>
  if (kind === 'near-me') return { kind }
  if (kind === 'city' && typeof cityId === 'string') return { kind, cityId }
  return undefined
}

/** Keeps the choice on this device. */
export const saveExploreLocation = (storage: ExploreLocationStorage, location: ExploreLocation): Promise<void> =>
  storage.setItem(EXPLORE_LOCATION_KEY, JSON.stringify(location))
