import type { SearchEventResult } from '@partiful-clone/shared'
import { cityRegion, eventPins } from './explore-pins'

const result = (id: string, title: string, locationCoordinates: { latitude: number, longitude: number } | null) =>
  ({ event: { id, title, locationCoordinates }, viewerIsInterested: false }) as unknown as SearchEventResult

describe('eventPins', () => {
  it('pins each Event that has coordinates', () => {
    const pins = eventPins([result('a', 'Rooftop NYE', { latitude: 40.7, longitude: -74 })])

    expect(pins).toEqual([{ eventId: 'a', title: 'Rooftop NYE', latitude: 40.7, longitude: -74 }])
  })

  it('leaves out Events without coordinates', () => {
    expect(eventPins([result('a', 'Typed place', null)])).toEqual([])
  })

  it('pins an Event once even if it is in several carousels', () => {
    const same = result('a', 'Rooftop NYE', { latitude: 40.7, longitude: -74 })

    expect(eventPins([same, same])).toHaveLength(1)
  })
})

describe('cityRegion', () => {
  it('centres the map on the City', () => {
    expect(cityRegion({ id: 'c', name: 'Hamm', latitude: 51.68, longitude: 7.81 })).toMatchObject({ latitude: 51.68, longitude: 7.81 })
  })
})
