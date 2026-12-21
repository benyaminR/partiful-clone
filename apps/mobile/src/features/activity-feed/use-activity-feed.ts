import { activityFeedUpdateSchema, type ActivityFeed, type CommentRequest } from '@partiful-clone/shared'
import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { fetchActivityFeed, postComment } from './activity-feed-api'
import { addPostedComment, liveActivityFeedUrl } from './activity-feed-state'

/** React Native's WebSocket, which also takes the headers of its upgrade request. */
const ReactNativeWebSocket = WebSocket as unknown as new (url: string, protocols: undefined, options: { headers: Record<string, string> }) => WebSocket

/** The Event's Activity Feed, read each time the screen is focused and kept live over a WebSocket while it is. */
export function useActivityFeed(eventId: string) {
  const { authorizedFetch, stage } = useSession()
  const accessToken = stage.status === 'signed-in' ? stage.session.accessToken : undefined
  const [feed, setFeed] = useState<ActivityFeed>()
  const [message, setMessage] = useState<string>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchActivityFeed(API_URL, eventId, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) setFeed(result.feed)
      else setMessage(result.message)
    })
    return () => { isFocused = false }
  }, [eventId, authorizedFetch]))

  // A renewed session reopens the socket with the new access token.
  useFocusEffect(useCallback(() => {
    if (accessToken === undefined) return undefined
    const socket = new ReactNativeWebSocket(liveActivityFeedUrl(API_URL, eventId), undefined, { headers: { authorization: `Bearer ${accessToken}` } })
    socket.onmessage = ({ data }) => {
      const update = activityFeedUpdateSchema.safeParse(parseJson(data))
      if (update.success) setFeed((current) => current === undefined ? current : addPostedComment(current, update.data.comment))
    }
    return () => socket.close()
  }, [eventId, accessToken]))

  /** Posts the viewer's Comment or reply; gives the message to show if the API refused it. */
  const post = useCallback(async (request: CommentRequest): Promise<string | undefined> => {
    const result = await postComment(API_URL, eventId, request, authorizedFetch)
    if (!result.isOk) return result.message
    setFeed((current) => current === undefined ? current : addPostedComment(current, result.comment))
    return undefined
  }, [eventId, authorizedFetch])

  return { feed, message, post }
}

function parseJson(data: unknown): unknown {
  try {
    return JSON.parse(String(data))
  } catch {
    return undefined
  }
}
