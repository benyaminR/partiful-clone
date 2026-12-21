import type { MyCommunities } from '@partiful-clone/shared'
import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { fetchMyCommunities } from './community-api'

/** The Communities the signed-in User owns and joined, refetched each time the screen is focused. */
export function useMyCommunities() {
  const { authorizedFetch } = useSession()
  const [communities, setCommunities] = useState<MyCommunities>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchMyCommunities(API_URL, authorizedFetch).then((result) => {
      if (isFocused && result.isOk) setCommunities(result.communities)
    })
    return () => { isFocused = false }
  }, [authorizedFetch]))

  return communities
}
