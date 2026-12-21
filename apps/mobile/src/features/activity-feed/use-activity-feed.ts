import { activityFeedUpdateSchema, type ActivityFeed, type Comment, type CommentPhoto, type CommentRequest } from '@partiful-clone/shared'
import { useFocusEffect } from 'expo-router'
import { useCallback, useRef, useState } from 'react'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import type { PickedPhoto } from '@/features/profile/profile-api'
import type { MentionableUser } from './mentions'
import { fetchActivityFeed, fetchMentionableUsers, postComment, replyToBlast, uploadCommentPhoto } from './activity-feed-api'
import { addBlastReply, addPostedComment, liveActivityFeedUrl } from './activity-feed-state'

/** React Native's WebSocket, which also takes the headers of its upgrade request. */
const ReactNativeWebSocket = WebSocket as unknown as new (url: string, protocols: undefined, options: { headers: Record<string, string> }) => WebSocket

/** The Event's Activity Feed, read each time the screen is focused and kept live over a WebSocket while it is. */
export function useActivityFeed(eventId: string) {
  const { authorizedFetch, stage } = useSession()
  const accessToken = stage.status === 'signed-in' ? stage.session.accessToken : undefined
  const [feed, setFeed] = useState<ActivityFeed>()
  const [message, setMessage] = useState<string>()

  // Comments the open socket has sent: a load may answer with a feed read before they were posted, so each load adds them.
  const received = useRef<Comment[]>([])

  const load = useCallback(async (isCurrent: () => boolean) => {
    const result = await fetchActivityFeed(API_URL, eventId, authorizedFetch)
    if (!isCurrent()) return
    if (result.isOk) setFeed(received.current.reduce(addPostedComment, result.feed))
    else setMessage(result.message)
  }, [eventId, authorizedFetch])

  useFocusEffect(useCallback(() => {
    let isFocused = true
    void load(() => isFocused)
    return () => { isFocused = false }
  }, [load]))

  // A renewed session reopens the socket with the new access token. Once it is open, the feed is read again, so a
  // Comment posted between the first read and the socket opening still shows.
  useFocusEffect(useCallback(() => {
    if (accessToken === undefined) return undefined
    let isOpen = true
    received.current = []
    const socket = new ReactNativeWebSocket(liveActivityFeedUrl(API_URL, eventId), undefined, { headers: { authorization: `Bearer ${accessToken}` } })
    socket.onopen = () => { void load(() => isOpen) }
    socket.onmessage = ({ data }) => {
      const update = activityFeedUpdateSchema.safeParse(parseJson(data))
      if (!update.success) return
      received.current = [...received.current, update.data.comment]
      setFeed((current) => current === undefined ? current : addPostedComment(current, update.data.comment))
    }
    return () => {
      isOpen = false
      socket.close()
    }
  }, [eventId, accessToken, load]))

  /** Posts the viewer's Comment or reply; gives the message to show if the API refused it. */
  const post = useCallback(async (request: CommentRequest): Promise<string | undefined> => {
    const result = await postComment(API_URL, eventId, request, authorizedFetch)
    if (!result.isOk) return result.message
    setFeed((current) => current === undefined ? current : addPostedComment(current, result.comment))
    return undefined
  }, [eventId, authorizedFetch])

  /** Uploads a photo as a Comment Photo for the viewer's next Comment; gives it, or the message to show if the API refused it. */
  const uploadPhoto = useCallback(async (photo: PickedPhoto): Promise<{ photo: CommentPhoto } | { message: string }> => {
    const result = await uploadCommentPhoto(API_URL, eventId, photo, authorizedFetch)
    return result.isOk ? { photo: result.photo } : { message: result.message }
  }, [eventId, authorizedFetch])

  /** Posts the viewer's reply to a Blast; gives the message to show if the API refused it. */
  const replyToBlastPost = useCallback(async (blastId: string, text: string): Promise<string | undefined> => {
    const result = await replyToBlast(API_URL, eventId, blastId, { text }, authorizedFetch)
    if (!result.isOk) return result.message
    setFeed((current) => current === undefined ? current : addBlastReply(current, result.comment))
    return undefined
  }, [eventId, authorizedFetch])

  return { feed, message, post, uploadPhoto, replyToBlast: replyToBlastPost }
}

/** Whom the viewer may @mention in a Comment on the Event, read once they may comment; none if the API can't say. */
export function useMentionableUsers(eventId: string, canComment: boolean): MentionableUser[] {
  const { authorizedFetch } = useSession()
  const [users, setUsers] = useState<MentionableUser[]>([])

  useFocusEffect(useCallback(() => {
    if (!canComment) return undefined
    let isFocused = true
    void fetchMentionableUsers(API_URL, eventId, authorizedFetch).then((result) => { if (isFocused && result.isOk) setUsers(result.users) })
    return () => { isFocused = false }
  }, [eventId, canComment, authorizedFetch]))

  return users
}

function parseJson(data: unknown): unknown {
  try {
    return JSON.parse(String(data))
  } catch {
    return undefined
  }
}
