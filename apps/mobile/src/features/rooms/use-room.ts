import { roomUpdateSchema, type Room, type RoomHistory, type RoomMessage, type RoomMessageRequest, type RoomPhoto } from '@partiful-clone/shared'
import { useFocusEffect } from 'expo-router'
import { useCallback, useRef, useState } from 'react'
import type { MentionableUser } from '@/features/activity-feed/mentions'
import { useSession } from '@/features/auth/session-provider'
import { fetchCommunityMembers } from '@/features/communities/community-api'
import { API_URL } from '@/features/health/api-url'
import type { PickedPhoto } from '@/features/profile/profile-api'
import { createRoom, fetchCommunityRooms, fetchRoomHistory, postRoomMessage, uploadRoomPhoto } from './room-api'
import { addOlderPage, addRoomMessage, liveRoomUrl } from './room-history'

/** React Native's WebSocket, which also takes the headers of its upgrade request. */
const ReactNativeWebSocket = WebSocket as unknown as new (url: string, protocols: undefined, options: { headers: Record<string, string> }) => WebSocket

/** The Community's Rooms, read each time the screen is focused; Owners and Admins make more. */
export function useCommunityRooms(communityId: string) {
  const { authorizedFetch } = useSession()
  const [rooms, setRooms] = useState<Room[]>()
  const [message, setMessage] = useState<string>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    void fetchCommunityRooms(API_URL, communityId, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) setRooms(result.rooms)
      else setMessage(result.message)
    })
    return () => { isFocused = false }
  }, [communityId, authorizedFetch]))

  /** Makes a Room named `name`; gives the message to show if the API refused it. */
  const create = useCallback(async (name: string): Promise<string | undefined> => {
    const result = await createRoom(API_URL, communityId, { name }, authorizedFetch)
    if (!result.isOk) return result.message
    setRooms((current) => current === undefined ? current : [...current, result.room])
    return undefined
  }, [communityId, authorizedFetch])

  return { rooms, message, create }
}

/** The Room's history, newest first, read when the screen is focused and kept live over a WebSocket while it is. */
export function useRoomHistory(roomId: string) {
  const { authorizedFetch, stage } = useSession()
  const accessToken = stage.status === 'signed-in' ? stage.session.accessToken : undefined
  const [history, setHistory] = useState<RoomHistory>()
  const [message, setMessage] = useState<string>()
  const [isLoadingOlder, setIsLoadingOlder] = useState(false)

  // Room Messages the open socket has sent: a load may answer with a history read before they were posted, so each load adds them.
  const received = useRef<RoomMessage[]>([])

  const load = useCallback(async (isCurrent: () => boolean) => {
    const result = await fetchRoomHistory(API_URL, roomId, undefined, authorizedFetch)
    if (!isCurrent()) return
    if (result.isOk) setHistory(received.current.reduce(addRoomMessage, result.history))
    else setMessage(result.message)
  }, [roomId, authorizedFetch])

  // A renewed session reopens the socket with the new access token. Once it is open, the history is read, so a
  // Room Message posted before the socket opened still shows.
  useFocusEffect(useCallback(() => {
    if (accessToken === undefined) return undefined
    let isOpen = true
    received.current = []
    const socket = new ReactNativeWebSocket(liveRoomUrl(API_URL, roomId), undefined, { headers: { authorization: `Bearer ${accessToken}` } })
    socket.onopen = () => { void load(() => isOpen) }
    socket.onerror = () => { void load(() => isOpen) }
    socket.onmessage = ({ data }) => {
      const update = roomUpdateSchema.safeParse(parseJson(data))
      if (!update.success) return
      received.current = [...received.current, update.data.message]
      setHistory((current) => current === undefined ? current : addRoomMessage(current, update.data.message))
    }
    return () => {
      isOpen = false
      socket.close()
    }
  }, [roomId, accessToken, load]))

  /** Reads the next, older page of the history, if there is one. */
  const loadOlder = useCallback(async () => {
    const before = history?.olderCursor
    if (before === undefined || before === null || isLoadingOlder) return
    setIsLoadingOlder(true)
    const result = await fetchRoomHistory(API_URL, roomId, before, authorizedFetch)
    setIsLoadingOlder(false)
    if (result.isOk) setHistory((current) => current === undefined ? current : addOlderPage(current, result.history))
    else setMessage(result.message)
  }, [roomId, history?.olderCursor, isLoadingOlder, authorizedFetch])

  /** Posts the viewer's Room Message; gives the message to show if the API refused it. */
  const post = useCallback(async (request: RoomMessageRequest): Promise<string | undefined> => {
    const result = await postRoomMessage(API_URL, roomId, request, authorizedFetch)
    if (!result.isOk) return result.message
    setHistory((current) => current === undefined ? current : addRoomMessage(current, result.message))
    return undefined
  }, [roomId, authorizedFetch])

  /** Uploads a photo as a Room Photo for the viewer's next Room Message; gives it, or the message to show if the API refused it. */
  const uploadPhoto = useCallback(async (photo: PickedPhoto): Promise<{ photo: RoomPhoto } | { message: string }> => {
    const result = await uploadRoomPhoto(API_URL, roomId, photo, authorizedFetch)
    return result.isOk ? { photo: result.photo } : { message: result.message }
  }, [roomId, authorizedFetch])

  return { history, message, isLoadingOlder, loadOlder, post, uploadPhoto }
}

/** Whom the viewer may @mention in a Room Message: the other Community Members. None if the API can't say. */
export function useMentionableMembers(communityId: string): MentionableUser[] {
  const { authorizedFetch, stage } = useSession()
  const viewerId = stage.status === 'signed-in' ? stage.session.user.id : undefined
  const [users, setUsers] = useState<MentionableUser[]>([])

  useFocusEffect(useCallback(() => {
    let isFocused = true
    void fetchCommunityMembers(API_URL, communityId, authorizedFetch).then((result) => {
      if (isFocused && result.isOk) setUsers(result.members.filter(({ id }) => id !== viewerId).map(({ id, displayName }) => ({ id, displayName })))
    })
    return () => { isFocused = false }
  }, [communityId, viewerId, authorizedFetch]))

  return users
}

function parseJson(data: unknown): unknown {
  try {
    return JSON.parse(String(data))
  } catch {
    return undefined
  }
}
