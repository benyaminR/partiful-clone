import type { City, SearchEventResult } from '@partiful-clone/shared'
import { router } from 'expo-router'
import { useMemo, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import MapView, { Marker, UrlTile } from 'react-native-maps'
import { CoverImage } from '@/features/covers/cover-image'
import { eventTimeLabel } from '@/features/events/date-poll-input'
import { eventStyles } from '@/features/events/event-styles'
import { cityRegion, eventPins } from './explore-pins'

const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

/**
 * The Explore Near You map: OpenStreetMap tiles with a pin for each Public Event in the City that has coordinates. Tapping a pin
 * previews the Event; tapping the preview opens its Event page.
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
      {selected !== undefined && (
        <Pressable
          testID="explore-map-preview" accessibilityRole="button" style={eventStyles.card} onPress={() => router.push(`/e/${selected.id}`)}
        >
          <CoverImage cover={selected.cover} style={eventStyles.cardCover} />
          <Text style={eventStyles.cardTitle} numberOfLines={2}>{selected.title}</Text>
          <Text style={eventStyles.hint}>{eventTimeLabel(selected)}</Text>
        </Pressable>
      )}
    </View>
  )
}
