import type { City, SearchEventResult } from '@partiful-clone/shared'

/** A pin on the Explore Near You map: one Public Event at its coordinates. */
export interface EventPin {
  eventId: string
  title: string
  latitude: number
  longitude: number
}

/** The pins for Events that have coordinates, one per Event. */
export function eventPins(results: SearchEventResult[]): EventPin[] {
  const pins = new Map<string, EventPin>()
  for (const { event } of results) {
    if (event.locationCoordinates === null || pins.has(event.id)) continue
    pins.set(event.id, { eventId: event.id, title: event.title, ...event.locationCoordinates })
  }
  return [...pins.values()]
}

/** The map area that shows a City around its centre. */
export const cityRegion = (city: City) => ({ latitude: city.latitude, longitude: city.longitude, latitudeDelta: 0.15, longitudeDelta: 0.15 })
