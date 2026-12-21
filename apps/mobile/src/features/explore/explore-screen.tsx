import type { City, SearchEventResult } from '@partiful-clone/shared'
import { router } from 'expo-router'
import { FlatList, Pressable, ScrollView, Text, View } from 'react-native'
import { CoverImage } from '@/features/covers/cover-image'
import { eventTimeLabel } from '@/features/events/date-poll-input'
import { eventStyles } from '@/features/events/event-styles'
import type { ExploreLocation } from './explore-location'
import { ExploreMap } from './explore-map'
import { useExplore } from './use-explore'

/**
 * The Explore tab: the Location Switcher (the seeded Cities or Near me), then the City's Collection carousels and the
 * Trending carousel. The choice is kept on the device.
 */
export function ExploreScreen() {
  const { cities, location, carousels, message, switchTo } = useExplore()
  return (
    <ScrollView contentContainerStyle={eventStyles.scroll}>
      <Text style={eventStyles.title}>Explore</Text>
      <LocationSwitcher cities={cities} location={location} switchTo={switchTo} />
      {message !== undefined && <Text style={eventStyles.error}>{message}</Text>}
      {carousels !== undefined && (
        <>
          <Text style={eventStyles.hint}>Showing {carousels.city.name}</Text>
          {carousels.collections.map((collection) => (
            <Carousel key={collection.id} testID={`explore-collection-${collection.title}`} title={collection.title} results={collection.events} />
          ))}
          <ExploreMap city={carousels.city} results={carousels.trending} />
          <Carousel testID="explore-trending" title="Trending" results={carousels.trending} />
        </>
      )}
    </ScrollView>
  )
}

/** The Location Switcher: the seeded Cities and Near me, with the one Explore is switched to selected. */
function LocationSwitcher({ cities, location, switchTo }: {
  cities: City[] | undefined, location: ExploreLocation | undefined, switchTo: (next: ExploreLocation) => void
}) {
  const switcherCityId = location?.kind === 'city' ? location.cityId : undefined
  return (
    <View style={eventStyles.tabs}>
      {(cities ?? []).map((city) => {
        const isSelected = city.id === switcherCityId
        return (
          <Pressable
            key={city.id} testID={`explore-city-${city.name}`} accessibilityRole="tab" accessibilityState={{ selected: isSelected }}
            style={[eventStyles.tab, isSelected && eventStyles.tabSelected]} onPress={() => switchTo({ kind: 'city', cityId: city.id })}
          >
            <Text style={[eventStyles.tabText, isSelected && eventStyles.tabTextSelected]}>{city.name}</Text>
          </Pressable>
        )
      })}
      <Pressable
        testID="explore-near-me" accessibilityRole="tab" accessibilityState={{ selected: location?.kind === 'near-me' }}
        style={[eventStyles.tab, location?.kind === 'near-me' && eventStyles.tabSelected]} onPress={() => switchTo({ kind: 'near-me' })}
      >
        <Text style={[eventStyles.tabText, location?.kind === 'near-me' && eventStyles.tabTextSelected]}>Near me</Text>
      </Pressable>
    </View>
  )
}

function Carousel({ testID, title, results }: { testID: string, title: string, results: SearchEventResult[] }) {
  return (
    <View testID={testID} style={{ gap: 8 }}>
      <Text style={eventStyles.cardTitle}>{title}</Text>
      {results.length === 0 ? <Text style={eventStyles.hint}>Nothing here yet.</Text> : (
        <FlatList
          horizontal data={results} keyExtractor={({ event }) => event.id} contentContainerStyle={{ gap: 12 }}
          renderItem={({ item: { event } }) => (
            <Pressable
              testID={`${testID}-event-${event.id}`} accessibilityRole="button" style={[eventStyles.card, { width: 180 }]}
              onPress={() => router.push(`/e/${event.id}`)}
            >
              <CoverImage cover={event.cover} style={eventStyles.cardCover} />
              <Text style={eventStyles.cardTitle} numberOfLines={2}>{event.title}</Text>
              <Text style={eventStyles.hint}>{eventTimeLabel(event)}</Text>
            </Pressable>
          )}
        />
      )}
    </View>
  )
}
