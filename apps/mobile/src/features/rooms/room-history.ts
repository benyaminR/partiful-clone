import type { RoomHistory, RoomMessage } from '@partiful-clone/shared'

/**
 * The Room's history with a newly posted Room Message on top. A Room Message already in it is left alone, since its
 * poster gets it both as the post's answer and live.
 */
export function addRoomMessage(history: RoomHistory, posted: RoomMessage): RoomHistory {
  if (history.messages.some(({ id }) => id === posted.id)) return history
  return { ...history, messages: [posted, ...history.messages] }
}

/** The Room's history with the next, older page under the Room Messages it shows, each once, and that page's cursor. */
export function addOlderPage(history: RoomHistory, page: RoomHistory): RoomHistory {
  const shown = new Set(history.messages.map(({ id }) => id))
  return { messages: [...history.messages, ...page.messages.filter(({ id }) => !shown.has(id))], olderCursor: page.olderCursor }
}

/** The WebSocket URL of the Room's live Room Messages on the API at `apiUrl`. */
export const liveRoomUrl = (apiUrl: string, roomId: string): string => `${apiUrl.replace(/^http/, 'ws')}/rooms/${roomId}/live`
