import type { City } from '@partiful-clone/shared'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Pressable, Text } from 'react-native'
import MapView, { UrlTile } from 'react-native-maps'
import { useSession } from '@/features/auth/session-provider'
import { eventStyles } from '@/features/events/event-styles'
import { API_URL } from '@/features/health/api-url'
import { fetchCities } from './explore-api'
import { cityRegion } from './explore-pins'

const OSM_TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'

/** Home's Explore Near You card: a still map of the first City that opens Explore when tapped. */
export function ExploreNearYouCard() {
  const { authorizedFetch } = useSession()
  const [city, setCity] = useState<City>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    void fetchCities(API_URL, authorizedFetch).then((result) => {
      if (isFocused && result.isOk) setCity(result.cities[0])
    })
    return () => { isFocused = false }
  }, [authorizedFetch]))

  return (
    <Pressable testID="home-explore-near-you" accessibilityRole="button" style={{ gap: 8 }} onPress={() => router.push('/explore')}>
      <Text style={eventStyles.cardTitle}>Explore Near You</Text>
      {city !== undefined && (
        <MapView
          key={city.id} pointerEvents="none" style={{ height: 140, borderRadius: 12 }} mapType="none" initialRegion={cityRegion(city)}
          scrollEnabled={false} zoomEnabled={false} rotateEnabled={false} pitchEnabled={false}
        >
          <UrlTile urlTemplate={OSM_TILES} maximumZ={19} tileSize={256} />
        </MapView>
      )}
      <Text style={eventStyles.hint}>See Public Events on the map. © OpenStreetMap contributors</Text>
    </Pressable>
  )
}
