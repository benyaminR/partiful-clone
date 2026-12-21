import type { RoomHistory, RoomMessage } from '@partiful-clone/shared'
import { addOlderPage, addRoomMessage, liveRoomUrl } from './room-history'

const roomId = '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'
const message = (id: string, text: string): RoomMessage => ({
  id, roomId, author: { id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' }, text, gif: null, photo: null, mentions: [], createdAt: '2027-01-16T00:00:00.000Z',
})
const one = message('1f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', 'one')
const two = message('2f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', 'two')
const three = message('3f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', 'three')

describe('addRoomMessage', () => {
  it('puts a newly posted Room Message on top, as the newest', () => {
    const history: RoomHistory = { messages: [two, one], olderCursor: null }

    expect(addRoomMessage(history, three)).toEqual({ messages: [three, two, one], olderCursor: null })
  })

  it('adds a Room Message only once, when both its post and its live update arrive', () => {
    const history: RoomHistory = { messages: [two, one], olderCursor: null }

    expect(addRoomMessage(addRoomMessage(history, three), three)).toEqual({ messages: [three, two, one], olderCursor: null })
  })
})

describe('addOlderPage', () => {
  it('puts the older page under the Room Messages shown, with its cursor for the next one', () => {
    const history: RoomHistory = { messages: [three], olderCursor: three.id }

    expect(addOlderPage(history, { messages: [two], olderCursor: two.id })).toEqual({ messages: [three, two], olderCursor: two.id })
  })

  it('skips Room Messages already shown and says when there is no older page', () => {
    const history: RoomHistory = { messages: [three, two], olderCursor: two.id }

    expect(addOlderPage(history, { messages: [two, one], olderCursor: null })).toEqual({ messages: [three, two, one], olderCursor: null })
  })
})

describe('liveRoomUrl', () => {
  it('is the WebSocket URL of the Room on the API', () => {
    expect(liveRoomUrl('http://localhost:3000', roomId)).toBe(`ws://localhost:3000/rooms/${roomId}/live`)
    expect(liveRoomUrl('https://api.example.com', roomId)).toBe(`wss://api.example.com/rooms/${roomId}/live`)
  })
})
