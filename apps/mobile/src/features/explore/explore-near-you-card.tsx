import { router } from 'expo-router'
import { useMemo } from 'react'
import { Pressable, Text } from 'react-native'
import MapView, { Marker, UrlTile } from 'react-native-maps'
import { eventStyles } from '@/features/events/event-styles'
import { OSM_TILES } from './explore-map'
import { cityRegion, eventPins } from './explore-pins'
import { useExplore } from './use-explore'

/**
 * Home's Explore Near You card: a still copy of the Explore Near You map, for the City or Near me kept on the device, with its
 * pins. Tapping it opens Explore.
 */
export function ExploreNearYouCard() {
  const { carousels } = useExplore()
  const pins = useMemo(() => eventPins(carousels?.trending ?? []), [carousels])
  return (
    <Pressable testID="home-explore-near-you" accessibilityRole="button" style={{ gap: 8 }} onPress={() => router.push('/explore')}>
      <Text style={eventStyles.cardTitle}>Explore Near You</Text>
      {carousels !== undefined && (
        <MapView
          key={carousels.city.id} pointerEvents="none" style={{ height: 140, borderRadius: 12 }} mapType="none"
          initialRegion={cityRegion(carousels.city)} scrollEnabled={false} zoomEnabled={false} rotateEnabled={false} pitchEnabled={false}
        >
          <UrlTile urlTemplate={OSM_TILES} maximumZ={19} tileSize={256} />
          {pins.map((pin) => <Marker key={pin.eventId} coordinate={pin} />)}
        </MapView>
      )}
      <Text style={eventStyles.hint}>See Public Events on the map. © OpenStreetMap contributors</Text>
    </Pressable>
  )
}
