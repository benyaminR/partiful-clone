import type { EventPage } from '@partiful-clone/shared'
import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { fetchEvent } from './event-api'

/** The Event with `id` as the signed-in User sees it, refetched each time the screen is focused. */
export function useEvent(id: string) {
  const { authorizedFetch } = useSession()
  const [event, setEvent] = useState<EventPage>()
  const [message, setMessage] = useState<string>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchEvent(API_URL, id, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) setEvent(result.event)
      else setMessage(result.message)
    })
    return () => { isFocused = false }
  }, [id, authorizedFetch]))

  return { event, setEvent, message, setMessage }
}
