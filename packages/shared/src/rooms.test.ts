import { describe, expect, it } from 'vitest'
import { createRoomRequestSchema, roomHistoryQuerySchema, roomHistorySchema, roomMessageRequestSchema, roomSchema, roomUpdateSchema } from './rooms.ts'

const roomId = '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'
const userId = '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'
const message = {
  id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
  roomId,
  author: { id: userId, displayName: 'ada' },
  text: 'Morning run at 7?',
  gif: null,
  photo: null,
  mentions: [],
  createdAt: '2027-01-16T00:00:00.000Z',
}

describe('roomSchema', () => {
  it('accepts a Room with whether only Admins post in it and whether the viewer may', () => {
    const room = { id: roomId, communityId: userId, name: 'Announcements', onlyAdminsPost: true, viewerCanPost: false }

    expect(roomSchema.parse(room)).toEqual(room)
  })
})

describe('createRoomRequestSchema', () => {
  it('trims the name and refuses a blank one', () => {
    expect(createRoomRequestSchema.parse({ name: ' Long runs ' })).toEqual({ name: 'Long runs' })
    const blank = createRoomRequestSchema.safeParse({ name: '  ' })
    expect(blank.success).toBe(false)
    expect(blank.error?.issues[0]?.message).toBe('Give your Room a name')
  })
})

describe('roomMessageRequestSchema', () => {
  it('accepts text with a GIF, a Room Photo and Mentions', () => {
    const request = { text: 'Hi @bo', gifId: 'xT9IgG50Fb7Mi0prBC', photoId: userId, mentionedUserIds: [userId] }

    expect(roomMessageRequestSchema.parse(request)).toEqual(request)
  })

  it('accepts a Room Message of only a GIF', () => {
    expect(roomMessageRequestSchema.parse({ gifId: 'xT9IgG50Fb7Mi0prBC' })).toEqual({ text: '', gifId: 'xT9IgG50Fb7Mi0prBC' })
  })

  it('refuses an empty Room Message', () => {
    const empty = roomMessageRequestSchema.safeParse({ text: '   ' })
    expect(empty.success).toBe(false)
    expect(empty.error?.issues[0]?.message).toBe('Write something to post')
  })

  it('refuses text over 2000 characters', () => {
    expect(roomMessageRequestSchema.safeParse({ text: 'a'.repeat(2001) }).success).toBe(false)
  })
})

describe('roomHistoryQuerySchema', () => {
  it('reads the newest 50 Room Messages by default', () => {
    expect(roomHistoryQuerySchema.parse({})).toEqual({ limit: 50 })
  })

  it('reads a page of older Room Messages before a cursor', () => {
    expect(roomHistoryQuerySchema.parse({ before: message.id, limit: '2' })).toEqual({ before: message.id, limit: 2 })
  })

  it('refuses a page over 50 Room Messages', () => {
    expect(roomHistoryQuerySchema.safeParse({ limit: '51' }).success).toBe(false)
  })
})

describe('roomHistorySchema', () => {
  it('accepts a page of Room Messages, newest first, with the cursor of the older ones', () => {
    const history = { messages: [message], olderCursor: message.id }

    expect(roomHistorySchema.parse(history)).toEqual(history)
    expect(roomHistorySchema.parse({ messages: [], olderCursor: null })).toEqual({ messages: [], olderCursor: null })
  })
})

describe('roomUpdateSchema', () => {
  it('accepts a Room Message posted live', () => {
    expect(roomUpdateSchema.parse({ kind: 'Room Message posted', message })).toEqual({ kind: 'Room Message posted', message })
  })
})
