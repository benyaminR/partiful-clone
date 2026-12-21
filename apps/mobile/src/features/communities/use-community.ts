import type { CommunityPage } from '@partiful-clone/shared'
import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { fetchCommunityPage } from './community-api'

/** The Community as the signed-in User sees it, refetched each time the screen is focused. `inviteToken` comes from a Community Invite Link. */
export function useCommunity(communityId: string, inviteToken?: string) {
  const { authorizedFetch } = useSession()
  const [community, setCommunity] = useState<CommunityPage>()
  const [message, setMessage] = useState<string>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchCommunityPage(API_URL, communityId, inviteToken, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) setCommunity(result.community)
      else setMessage(result.message)
    })
    return () => { isFocused = false }
  }, [communityId, inviteToken, authorizedFetch]))

  return { community, setCommunity, message, setMessage }
}
