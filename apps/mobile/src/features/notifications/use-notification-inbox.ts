import type { NotificationInbox } from '@partiful-clone/shared'
import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { fetchNotificationInbox } from './notification-api'

/** The signed-in User's Notification inbox, refetched each time the screen is focused. */
export function useNotificationInbox() {
  const { authorizedFetch } = useSession()
  const [inbox, setInbox] = useState<NotificationInbox>()
  const [message, setMessage] = useState<string>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchNotificationInbox(API_URL, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) {
        setInbox(result.inbox)
        setMessage(undefined)
      } else {
        setMessage(result.message)
      }
    })
    return () => { isFocused = false }
  }, [authorizedFetch]))

  return { inbox, setInbox, message, setMessage }
}
