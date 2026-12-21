import type { City, ExploreCarousels } from '@partiful-clone/shared'
import * as Location from 'expo-location'
import * as SecureStore from 'expo-secure-store'
import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { fetchCities, fetchExploreCarousels, type ExploreRequest } from './explore-api'
import { readExploreLocation, saveExploreLocation, type ExploreLocation, type ExploreLocationStorage } from './explore-location'

/** The device's own store, which survives app restarts. */
const deviceStorage: ExploreLocationStorage = {
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
}

/**
 * Explore's Cities, the kept choice of City or Near me, and the carousels for it, read each time the screen is focused.
 * With no choice kept, the first City shows.
 */
export function useExplore() {
  const { authorizedFetch } = useSession()
  const [cities, setCities] = useState<City[]>()
  const [kept, setKept] = useState<ExploreLocation>()
  const [isKeptLoaded, setIsKeptLoaded] = useState(false)
  const [carousels, setCarousels] = useState<ExploreCarousels>()
  const [message, setMessage] = useState<string>()

  // Read again on each focus, so a screen that stays mounted, like Home, follows a choice switched on Explore since.
  useFocusEffect(useCallback(() => {
    let isFocused = true
    void readExploreLocation(deviceStorage).then((location) => {
      if (!isFocused) return
      setKept(location)
      setIsKeptLoaded(true)
    })
    return () => { isFocused = false }
  }, []))

  // A kept City that is no longer seeded falls back to the first City, as if no choice were kept.
  const isKeptGone = kept?.kind === 'city' && cities !== undefined && !cities.some(({ id }) => id === kept.cityId)
  const usable = isKeptGone ? undefined : kept
  const location: ExploreLocation | undefined = usable ?? (cities?.[0] === undefined ? undefined : { kind: 'city', cityId: cities[0].id })

  useFocusEffect(useCallback(() => {
    let isFocused = true
    void fetchCities(API_URL, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) setCities(result.cities)
      else setMessage(result.message)
    })
    return () => { isFocused = false }
  }, [authorizedFetch]))

  const locationKey = location === undefined ? undefined : location.kind === 'city' ? location.cityId : NEAR_ME
  useFocusEffect(useCallback(() => {
    if (!isKeptLoaded || locationKey === undefined) return undefined
    let isFocused = true
    void (async () => {
      const request = await toRequest(locationKey === NEAR_ME ? { kind: 'near-me' } : { kind: 'city', cityId: locationKey })
      const result = typeof request === 'string' ? { isOk: false as const, message: request } : await fetchExploreCarousels(API_URL, request, authorizedFetch)
      if (!isFocused) return
      if (result.isOk) {
        setCarousels(result.carousels)
        setMessage(undefined)
      } else {
        setMessage(result.message)
      }
    })()
    return () => { isFocused = false }
  }, [authorizedFetch, isKeptLoaded, locationKey]))

  /** Switches Explore to a City or Near me and keeps the choice on this device. */
  const switchTo = useCallback((next: ExploreLocation) => {
    setKept(next)
    void saveExploreLocation(deviceStorage, next)
  }, [])

  return { cities, location, carousels, message, switchTo }
}

/** Stands for Near me where a City's id would be. */
const NEAR_ME = 'near-me'

const LOCATION_DENIED = 'Allow location access to see Events near you, or pick a City.'

/** The API request for a location; for Near me, the device's position, or the message to show if it can't be read. */
async function toRequest(location: ExploreLocation): Promise<ExploreRequest | string> {
  if (location.kind === 'city') return location
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync()
    if (!granted) return LOCATION_DENIED
    const { coords } = await Location.getCurrentPositionAsync({})
    return { kind: 'near-me', latitude: coords.latitude, longitude: coords.longitude }
  } catch {
    return LOCATION_DENIED
  }
}
