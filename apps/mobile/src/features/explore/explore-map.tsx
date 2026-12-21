import type { City, SearchEventResult } from '@partiful-clone/shared'
import { useMemo, useState } from 'react'
import { Text, View } from 'react-native'
import MapView, { Marker, UrlTile } from 'react-native-maps'
import { eventStyles } from '@/features/events/event-styles'
import { ExploreEventCard } from './explore-event-card'
import { cityRegion, eventPins } from './explore-pins'

/** OpenStreetMap's tiles, whose usage policy requires the attribution under every map that shows them. */
export const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

/**
 * The Explore Near You map: OpenStreetMap tiles with a pin for each Public Event in the City that has coordinates. Tapping a pin
 * previews the Event; tapping the preview opens its Event page. The tiles' usage policy requires the attribution under the map.
 */
export function ExploreMap({ city, results }: { city: City, results: SearchEventResult[] }) {
  const [selectedId, setSelectedId] = useState<string>()
  const pins = useMemo(() => eventPins(results), [results])
  const selected = results.find(({ event }) => event.id === selectedId)?.event
  return (
    <View testID="explore-map" style={{ gap: 8 }}>
      <Text style={eventStyles.cardTitle}>Explore Near You</Text>
      <MapView
        key={city.id} style={{ height: 280, borderRadius: 12 }} mapType="none" initialRegion={cityRegion(city)}
        onPress={() => setSelectedId(undefined)}
      >
        <UrlTile urlTemplate={OSM_TILES} maximumZ={19} tileSize={256} />
        {pins.map((pin) => (
          <Marker
            key={pin.eventId} testID={`explore-pin-${pin.eventId}`} coordinate={pin} title={pin.title}
            onPress={(press) => { press.stopPropagation(); setSelectedId(pin.eventId) }}
          />
        ))}
      </MapView>
      <Text style={eventStyles.hint}>© OpenStreetMap contributors</Text>
      {selected !== undefined && <ExploreEventCard testID="explore-map-preview" event={selected} />}
    </View>
  )
}
