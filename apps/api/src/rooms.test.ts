import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { communityPageSchema, communityRoomsSchema, notificationInboxSchema, roomHistorySchema, roomMessageSchema, roomPhotoSchema, roomSchema, roomUpdateSchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'
import { createObjectStorage } from './object-storage.ts'

const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql, objectStorage: createObjectStorage(inject('objectStorage')) })

afterAll(async () => {
  await app.close()
  await sql.end()
})

type AuthorizationHeaders = Record<string, string>

async function signUpUser() {
  const email = `user-${randomUUID()}@example.com`
  const answer = await app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email, password: 'correct-horse', acceptedTerms: true } })
  const session = sessionSchema.parse(answer.json())
  return { user: session.user, displayName: email.slice(0, email.indexOf('@')), headers: { authorization: `Bearer ${session.accessToken}` } }
}

async function createCommunity(headers: AuthorizationHeaders, visibility: 'Public' | 'Private' = 'Public') {
  const answer = await app.inject({ method: 'POST', url: '/communities', headers, payload: { name: 'Brooklyn Runners', visibility } })
  return communityPageSchema.parse(answer.json())
}

const listRooms = (headers: AuthorizationHeaders, communityId: string) =>
  app.inject({ method: 'GET', url: `/communities/${communityId}/rooms`, headers })

async function roomsOf(headers: AuthorizationHeaders, communityId: string) {
  return communityRoomsSchema.parse((await listRooms(headers, communityId)).json()).rooms
}

describe('GET /communities/:id/rooms', () => {
  it('gives a new Community the Rooms Announcements, where only Admins post, and General', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)

    const answer = await listRooms(owner.headers, community.id)

    expect(answer.statusCode).toBe(200)
    expect(communityRoomsSchema.parse(answer.json()).rooms).toMatchObject([
      { communityId: community.id, name: 'Announcements', onlyAdminsPost: true, viewerCanPost: true },
      { communityId: community.id, name: 'General', onlyAdminsPost: false, viewerCanPost: true },
    ])
  })

  it('lets a Member post in General but not in Announcements', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const member = await signUpUser()
    await app.inject({ method: 'POST', url: `/communities/${community.id}/join`, headers: member.headers, payload: {} })

    expect(await roomsOf(member.headers, community.id)).toMatchObject([
      { name: 'Announcements', viewerCanPost: false },
      { name: 'General', viewerCanPost: true },
    ])
  })

  it('shows a Public Community\'s Rooms to a User who is not a Community Member, who may post in none', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const viewer = await signUpUser()

    expect(await roomsOf(viewer.headers, community.id)).toMatchObject([
      { name: 'Announcements', viewerCanPost: false },
      { name: 'General', viewerCanPost: false },
    ])
  })

  it('hides a Private Community\'s Rooms from a User who is not a Community Member', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers, 'Private')
    const viewer = await signUpUser()

    expect((await listRooms(viewer.headers, community.id)).statusCode).toBe(404)
  })

  it('needs a signed-in User', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)

    expect((await listRooms({}, community.id)).statusCode).toBe(401)
  })
})

const joinCommunity = (headers: AuthorizationHeaders, communityId: string) =>
  app.inject({ method: 'POST', url: `/communities/${communityId}/join`, headers, payload: {} })

async function joinAsAdmin(owner: AuthorizationHeaders, communityId: string) {
  const admin = await signUpUser()
  await joinCommunity(admin.headers, communityId)
  await app.inject({ method: 'PUT', url: `/communities/${communityId}/members/${admin.user.id}`, headers: owner, payload: { role: 'Admin' } })
  return admin
}

async function joinAsMember(communityId: string) {
  const member = await signUpUser()
  await joinCommunity(member.headers, communityId)
  return member
}

const createRoom = (headers: AuthorizationHeaders, communityId: string, payload: object) =>
  app.inject({ method: 'POST', url: `/communities/${communityId}/rooms`, headers, payload })

describe('POST /communities/:id/rooms', () => {
  it('lets the Owner make a Room where every Community Member posts, listed after the default Rooms', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)

    const answer = await createRoom(owner.headers, community.id, { name: ' Long runs ' })

    expect(answer.statusCode).toBe(201)
    const room = roomSchema.parse(answer.json())
    expect(room).toMatchObject({ communityId: community.id, name: 'Long runs', onlyAdminsPost: false, viewerCanPost: true })
    const member = await joinAsMember(community.id)
    expect((await roomsOf(member.headers, community.id)).map(({ name, viewerCanPost }) => ({ name, viewerCanPost }))).toEqual([
      { name: 'Announcements', viewerCanPost: false },
      { name: 'General', viewerCanPost: true },
      { name: 'Long runs', viewerCanPost: true },
    ])
  })

  it('lets an Admin make a Room', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const admin = await joinAsAdmin(owner.headers, community.id)

    expect((await createRoom(admin.headers, community.id, { name: 'Race day' })).statusCode).toBe(201)
  })

  it('refuses a Member who makes a Room', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const member = await joinAsMember(community.id)

    const answer = await createRoom(member.headers, community.id, { name: 'Race day' })

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'not_a_community_admin', message: 'Only the Owner and Admins can make Rooms' })
    expect(await roomsOf(owner.headers, community.id)).toHaveLength(2)
  })

  it('refuses a second Room of the same name', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)

    const answer = await createRoom(owner.headers, community.id, { name: 'General' })

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'room_name_taken', message: 'This Community already has a Room of that name' })
  })

  it('refuses a Room without a name', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)

    const answer = await createRoom(owner.headers, community.id, { name: ' ' })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Give your Room a name' })
  })
})

async function roomNamed(headers: AuthorizationHeaders, communityId: string, name: string) {
  return (await roomsOf(headers, communityId)).find((room) => room.name === name)!
}

const postRoomMessage = (headers: AuthorizationHeaders, roomId: string, payload: object) =>
  app.inject({ method: 'POST', url: `/rooms/${roomId}/messages`, headers, payload })

async function inboxOf(headers: AuthorizationHeaders) {
  return notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers })).json()).notifications
}

/** The first bytes of a PNG file: enough for the API, which stores images as they come. */
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

const uploadRoomPhoto = (headers: AuthorizationHeaders, roomId: string, contentType = 'image/png') =>
  app.inject({ method: 'POST', url: `/rooms/${roomId}/photos`, headers: { ...headers, 'content-type': contentType }, payload: PNG_BYTES })

describe('POST /rooms/:id/messages', () => {
  it('posts a Member\'s Room Message in General, signed with their name', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const member = await joinAsMember(community.id)
    const general = await roomNamed(member.headers, community.id, 'General')

    const answer = await postRoomMessage(member.headers, general.id, { text: ' Morning run at 7? ' })

    expect(answer.statusCode).toBe(201)
    expect(roomMessageSchema.parse(answer.json())).toMatchObject({
      roomId: general.id,
      author: { id: member.user.id, displayName: member.displayName },
      text: 'Morning run at 7?',
      gif: null,
      photo: null,
      mentions: [],
    })
  })

  it('posts a Room Message of only a GIF', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const general = await roomNamed(owner.headers, community.id, 'General')

    const answer = await postRoomMessage(owner.headers, general.id, { gifId: 'l0MYt5jPR6QX5pnqM' })

    expect(answer.statusCode).toBe(201)
    expect(answer.json()).toMatchObject({ text: '', gif: { id: 'l0MYt5jPR6QX5pnqM', url: 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif' } })
  })

  it('refuses a Member who posts in Announcements', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const member = await joinAsMember(community.id)
    const announcements = await roomNamed(member.headers, community.id, 'Announcements')

    const answer = await postRoomMessage(member.headers, announcements.id, { text: 'Hello all' })

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'only_admins_post', message: 'Only the Owner and Admins post in this Room' })
  })

  it('lets the Owner and Admins post in Announcements', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const admin = await joinAsAdmin(owner.headers, community.id)
    const announcements = await roomNamed(owner.headers, community.id, 'Announcements')

    expect((await postRoomMessage(owner.headers, announcements.id, { text: 'Race on Sunday' })).statusCode).toBe(201)
    expect((await postRoomMessage(admin.headers, announcements.id, { text: 'Bibs at 8' })).statusCode).toBe(201)
  })

  it('refuses a User who is not a Community Member, even in a Public Community', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const viewer = await signUpUser()
    const general = await roomNamed(viewer.headers, community.id, 'General')

    const answer = await postRoomMessage(viewer.headers, general.id, { text: 'Hi' })

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'not_in_community', message: 'Join the Community to read and post in its Rooms' })
  })

  it('answers 404 for a Room of a Private Community the User is not in, and for a Room that does not exist', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers, 'Private')
    const general = await roomNamed(owner.headers, community.id, 'General')
    const viewer = await signUpUser()

    const hidden = await postRoomMessage(viewer.headers, general.id, { text: 'Hi' })
    expect(hidden.statusCode).toBe(404)
    expect(hidden.json()).toEqual({ error: 'room_not_found', message: 'This Room does not exist' })
    expect((await postRoomMessage(owner.headers, randomUUID(), { text: 'Hi' })).statusCode).toBe(404)
  })

  it('refuses an empty Room Message', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const general = await roomNamed(owner.headers, community.id, 'General')

    const answer = await postRoomMessage(owner.headers, general.id, { text: ' ' })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Write something to post' })
  })

  it('notifies each Community Member the Room Message mentions', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const member = await joinAsMember(community.id)
    const general = await roomNamed(member.headers, community.id, 'General')

    const answer = await postRoomMessage(member.headers, general.id, { text: `Join us @${owner.displayName}`, mentionedUserIds: [owner.user.id, owner.user.id] })

    expect(answer.statusCode).toBe(201)
    expect(answer.json()).toMatchObject({ mentions: [{ id: owner.user.id, displayName: owner.displayName }] })
    expect(await inboxOf(owner.headers)).toMatchObject([
      { kind: 'Mention', eventId: null, communityId: community.id, text: `${member.displayName} mentioned you in General of Brooklyn Runners` },
    ])
  })

  it('refuses a Mention of a User who is not a Community Member, without notifying them', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const outsider = await signUpUser()
    const general = await roomNamed(owner.headers, community.id, 'General')

    const answer = await postRoomMessage(owner.headers, general.id, { text: `Hi @${outsider.displayName}`, mentionedUserIds: [outsider.user.id] })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'cannot_mention', message: 'Mention only other Community Members' })
    expect(await inboxOf(outsider.headers)).toEqual([])
  })
})

describe('POST /rooms/:id/photos', () => {
  it('stores a Member\'s Room Photo, which their Room Message then shows', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const member = await joinAsMember(community.id)
    const general = await roomNamed(member.headers, community.id, 'General')

    const uploaded = await uploadRoomPhoto(member.headers, general.id)

    expect(uploaded.statusCode).toBe(201)
    const photo = roomPhotoSchema.parse(uploaded.json())
    const message = roomMessageSchema.parse((await postRoomMessage(member.headers, general.id, { photoId: photo.id })).json())
    expect(message.photo).toEqual({ url: photo.url })
    const image = await app.inject({ method: 'GET', url: photo.url })
    expect(image.statusCode).toBe(200)
    expect(image.headers['content-type']).toBe('image/png')
    expect(image.rawPayload).toEqual(PNG_BYTES)
  })

  it('refuses a Room Photo someone else uploaded', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const member = await joinAsMember(community.id)
    const general = await roomNamed(member.headers, community.id, 'General')
    const photo = roomPhotoSchema.parse((await uploadRoomPhoto(owner.headers, general.id)).json())

    const answer = await postRoomMessage(member.headers, general.id, { photoId: photo.id })

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual({ error: 'room_photo_not_found', message: 'This Room Photo does not exist' })
  })

  it('refuses a Member who uploads to Announcements', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const member = await joinAsMember(community.id)
    const announcements = await roomNamed(member.headers, community.id, 'Announcements')

    expect((await uploadRoomPhoto(member.headers, announcements.id)).statusCode).toBe(403)
  })

  it('refuses a file that is not an image', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const general = await roomNamed(owner.headers, community.id, 'General')

    expect((await uploadRoomPhoto(owner.headers, general.id, 'text/plain')).statusCode).toBe(415)
  })
})

const readRoomHistory = (headers: AuthorizationHeaders, roomId: string, query: Record<string, string> = {}) =>
  app.inject({ method: 'GET', url: `/rooms/${roomId}/messages`, headers, query })

async function historyOf(headers: AuthorizationHeaders, roomId: string, query: Record<string, string> = {}) {
  const history = roomHistorySchema.parse((await readRoomHistory(headers, roomId, query)).json())
  return { texts: history.messages.map(({ text }) => text), olderCursor: history.olderCursor }
}

describe('GET /rooms/:id/messages', () => {
  it('pages through the Room\'s history, newest Room Messages first', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const member = await joinAsMember(community.id)
    const general = await roomNamed(member.headers, community.id, 'General')
    for (const text of ['one', 'two', 'three', 'four', 'five']) await postRoomMessage(owner.headers, general.id, { text })

    const newest = await historyOf(member.headers, general.id, { limit: '2' })
    expect(newest.texts).toEqual(['five', 'four'])
    const older = await historyOf(member.headers, general.id, { limit: '2', before: newest.olderCursor! })
    expect(older.texts).toEqual(['three', 'two'])
    const oldest = await historyOf(member.headers, general.id, { limit: '2', before: older.olderCursor! })
    expect(oldest).toEqual({ texts: ['one'], olderCursor: null })
  })

  it('gives the whole history of a short Room in one page, with no older page', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const general = await roomNamed(owner.headers, community.id, 'General')
    const posted = roomMessageSchema.parse((await postRoomMessage(owner.headers, general.id, { text: `Hi @${owner.displayName}` })).json())

    const answer = await readRoomHistory(owner.headers, general.id)

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toEqual({ messages: [posted], olderCursor: null })
  })

  it('refuses a page before a Room Message of another Room', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const general = await roomNamed(owner.headers, community.id, 'General')
    const announcements = await roomNamed(owner.headers, community.id, 'Announcements')
    const elsewhere = roomMessageSchema.parse((await postRoomMessage(owner.headers, announcements.id, { text: 'Race on Sunday' })).json())

    const answer = await readRoomHistory(owner.headers, general.id, { before: elsewhere.id })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toMatchObject({ error: 'invalid_request' })
  })

  it('keeps each Room\'s Room Messages to itself', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const general = await roomNamed(owner.headers, community.id, 'General')
    const announcements = await roomNamed(owner.headers, community.id, 'Announcements')
    await postRoomMessage(owner.headers, announcements.id, { text: 'Race on Sunday' })

    expect(await historyOf(owner.headers, general.id)).toEqual({ texts: [], olderCursor: null })
  })

  it('refuses a User who is not a Community Member', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const general = await roomNamed(owner.headers, community.id, 'General')
    const viewer = await signUpUser()

    const answer = await readRoomHistory(viewer.headers, general.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'not_in_community', message: 'Join the Community to read and post in its Rooms' })
  })

  it('refuses a page over 50 Room Messages', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const general = await roomNamed(owner.headers, community.id, 'General')

    expect((await readRoomHistory(owner.headers, general.id, { limit: '51' })).statusCode).toBe(400)
  })
})

/** Opens the Room's live socket, as the Room screen does while it is open. */
const openRoom = (headers: AuthorizationHeaders, roomId: string) => app.injectWS(`/rooms/${roomId}/live`, { headers })

/** What the socket receives next, parsed as a Room update. */
const nextUpdate = (socket: Awaited<ReturnType<typeof openRoom>>) =>
  new Promise((resolve) => socket.once('message', (data) => resolve(roomUpdateSchema.parse(JSON.parse(String(data))))))

describe('GET /rooms/:id/live', () => {
  it('sends every new Room Message to the Community Members who have the Room open', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const member = await joinAsMember(community.id)
    const general = await roomNamed(member.headers, community.id, 'General')
    const ownerSocket = await openRoom(owner.headers, general.id)
    const memberSocket = await openRoom(member.headers, general.id)

    const ownerReceives = nextUpdate(ownerSocket)
    const memberReceives = nextUpdate(memberSocket)
    const message = roomMessageSchema.parse((await postRoomMessage(member.headers, general.id, { text: 'Morning run at 7?' })).json())

    expect(await ownerReceives).toEqual({ kind: 'Room Message posted', message })
    expect(await memberReceives).toEqual({ kind: 'Room Message posted', message })

    ownerSocket.terminate()
    memberSocket.terminate()
  })

  it('sends nothing about another Room', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const general = await roomNamed(owner.headers, community.id, 'General')
    const announcements = await roomNamed(owner.headers, community.id, 'Announcements')
    const socket = await openRoom(owner.headers, general.id)
    const received: unknown[] = []
    socket.on('message', (data) => received.push(JSON.parse(String(data))))

    await postRoomMessage(owner.headers, announcements.id, { text: 'Elsewhere' })
    const message = roomMessageSchema.parse((await postRoomMessage(owner.headers, general.id, { text: 'Here' })).json())
    await expect.poll(() => received).toEqual([{ kind: 'Room Message posted', message }])

    socket.terminate()
  })

  it('refuses a socket without a signed-in User', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const general = await roomNamed(owner.headers, community.id, 'General')

    await expect(openRoom({}, general.id)).rejects.toThrow('Unexpected server response: 401')
  })

  it('refuses a socket of a User who is not a Community Member', async () => {
    const owner = await signUpUser()
    const community = await createCommunity(owner.headers)
    const general = await roomNamed(owner.headers, community.id, 'General')
    const viewer = await signUpUser()

    await expect(openRoom(viewer.headers, general.id)).rejects.toThrow('Unexpected server response: 403')
    await expect(openRoom(viewer.headers, randomUUID())).rejects.toThrow('Unexpected server response: 404')
  })
})
