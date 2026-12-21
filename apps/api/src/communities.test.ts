import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { addableMutualsSchema, communityMembersSchema, communityPageSchema, eventSchema, myCommunitiesSchema, notificationInboxSchema, sessionSchema } from '@partiful-clone/shared'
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

const runners = { name: 'Brooklyn Runners', welcomeDescription: 'Welcome, runners!', visibility: 'Public', location: 'Brooklyn' }

const createCommunity = (headers: AuthorizationHeaders, payload: object = runners) =>
  app.inject({ method: 'POST', url: '/communities', headers, payload })

describe('POST /communities', () => {
  it('creates a Community whose creator is its Owner and only Community Member', async () => {
    const owner = await signUpUser()

    const answer = await createCommunity(owner.headers)

    expect(answer.statusCode).toBe(201)
    const community = communityPageSchema.parse(answer.json())
    expect(community).toMatchObject({
      name: 'Brooklyn Runners',
      avatarUrl: null,
      welcomeDescription: 'Welcome, runners!',
      visibility: 'Public',
      location: 'Brooklyn',
      memberCount: 1,
      viewerRole: 'Owner',
      link: `partiful-clone://c/${community.id}`,
    })
    expect(community.inviteLink).toMatch(new RegExp(`^partiful-clone://c/${community.id}\\?invite=[A-Za-z0-9_-]+$`))
  })

  it('makes a Community Private by default', async () => {
    const owner = await signUpUser()

    const community = communityPageSchema.parse((await createCommunity(owner.headers, { name: 'Book club' })).json())

    expect(community).toMatchObject({ visibility: 'Private', welcomeDescription: null, location: null })
  })

  it('refuses a Community without a name', async () => {
    const owner = await signUpUser()

    const answer = await createCommunity(owner.headers, { name: ' ' })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Give your Community a name' })
  })

  it('needs a signed-in User', async () => {
    expect((await createCommunity({})).statusCode).toBe(401)
  })
})

async function createCommunityOf(headers: AuthorizationHeaders, payload: object = runners) {
  return communityPageSchema.parse((await createCommunity(headers, payload)).json())
}

const viewCommunity = (headers: AuthorizationHeaders, communityId: string, inviteToken?: string) =>
  app.inject({ method: 'GET', url: `/communities/${communityId}`, headers, query: inviteToken === undefined ? {} : { invite: inviteToken } })

const inviteTokenOf = (community: { inviteLink: string | null }) => new URL(community.inviteLink!).searchParams.get('invite')!

describe('GET /communities/:id', () => {
  it('shows a Public Community to any User, without its Community Invite Link', async () => {
    const owner = await signUpUser()
    const stranger = await signUpUser()
    const community = await createCommunityOf(owner.headers)

    const answer = await viewCommunity(stranger.headers, community.id)

    expect(answer.statusCode).toBe(200)
    expect(communityPageSchema.parse(answer.json())).toEqual({ ...community, viewerRole: null, inviteLink: null })
  })

  it('hides a Private Community from a User who is not a Community Member', async () => {
    const owner = await signUpUser()
    const stranger = await signUpUser()
    const community = await createCommunityOf(owner.headers, { name: 'Book club' })

    const answer = await viewCommunity(stranger.headers, community.id)

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual({ error: 'community_not_found', message: 'This Community does not exist' })
  })

  it('shows a Private Community to a User who opened its Community Invite Link', async () => {
    const owner = await signUpUser()
    const invited = await signUpUser()
    const community = await createCommunityOf(owner.headers, { name: 'Book club' })

    const answer = await viewCommunity(invited.headers, community.id, inviteTokenOf(community))

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ name: 'Book club', memberCount: 1, viewerRole: null, inviteLink: null })
  })

  it('hides a Private Community behind a wrong invite token', async () => {
    const owner = await signUpUser()
    const stranger = await signUpUser()
    const community = await createCommunityOf(owner.headers, { name: 'Book club' })

    expect((await viewCommunity(stranger.headers, community.id, 'wrong')).statusCode).toBe(404)
  })

  it('answers 404 for a Community that does not exist', async () => {
    const viewer = await signUpUser()

    expect((await viewCommunity(viewer.headers, randomUUID())).statusCode).toBe(404)
    expect((await viewCommunity(viewer.headers, 'not-an-id')).statusCode).toBe(404)
  })
})

const joinCommunity = (headers: AuthorizationHeaders, communityId: string, payload: object = {}) =>
  app.inject({ method: 'POST', url: `/communities/${communityId}/join`, headers, payload })

describe('POST /communities/:id/join', () => {
  it('lets anyone join a Public Community as a Member', async () => {
    const owner = await signUpUser()
    const joiner = await signUpUser()
    const community = await createCommunityOf(owner.headers)

    const answer = await joinCommunity(joiner.headers, community.id)

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ memberCount: 2, viewerRole: 'Member', inviteLink: null })
  })

  it('lets a User join a Private Community through its Community Invite Link', async () => {
    const owner = await signUpUser()
    const invited = await signUpUser()
    const community = await createCommunityOf(owner.headers, { name: 'Book club' })

    const answer = await joinCommunity(invited.headers, community.id, { inviteToken: inviteTokenOf(community) })

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ memberCount: 2, viewerRole: 'Member' })
    expect((await viewCommunity(invited.headers, community.id)).json()).toMatchObject({ viewerRole: 'Member' })
  })

  it('refuses to let a User join a Private Community without its Community Invite Link', async () => {
    const owner = await signUpUser()
    const stranger = await signUpUser()
    const community = await createCommunityOf(owner.headers, { name: 'Book club' })

    const answer = await joinCommunity(stranger.headers, community.id)

    expect(answer.statusCode).toBe(404)
    expect((await viewCommunity(owner.headers, community.id)).json()).toMatchObject({ memberCount: 1 })
  })

  it('keeps the role of a Community Member who joins again', async () => {
    const owner = await signUpUser()
    const community = await createCommunityOf(owner.headers)

    const answer = await joinCommunity(owner.headers, community.id)

    expect(answer.json()).toMatchObject({ memberCount: 1, viewerRole: 'Owner' })
  })
})

const listMembers = (headers: AuthorizationHeaders, communityId: string) =>
  app.inject({ method: 'GET', url: `/communities/${communityId}/members`, headers })

const setRole = (headers: AuthorizationHeaders, communityId: string, userId: string, role: string) =>
  app.inject({ method: 'PUT', url: `/communities/${communityId}/members/${userId}`, headers, payload: { role } })

/** A Public Community with its Owner and two Users who joined it as Members, `first` before `second`. */
async function createCommunityWithMembers() {
  const owner = await signUpUser()
  const first = await signUpUser()
  const second = await signUpUser()
  const community = await createCommunityOf(owner.headers)
  await joinCommunity(first.headers, community.id)
  await joinCommunity(second.headers, community.id)
  return { owner, first, second, community }
}

describe('GET /communities/:id/members', () => {
  it('lists the Owner, then Admins, then Members, earliest joined first', async () => {
    const { owner, first, second, community } = await createCommunityWithMembers()
    await setRole(owner.headers, community.id, second.user.id, 'Admin')

    const answer = await listMembers(first.headers, community.id)

    expect(answer.statusCode).toBe(200)
    expect(communityMembersSchema.parse(answer.json()).members).toEqual([
      { id: owner.user.id, displayName: owner.displayName, role: 'Owner' },
      { id: second.user.id, displayName: second.displayName, role: 'Admin' },
      { id: first.user.id, displayName: first.displayName, role: 'Member' },
    ])
  })

  it('hides the Community Members of a Private Community from a User who is not one', async () => {
    const owner = await signUpUser()
    const stranger = await signUpUser()
    const community = await createCommunityOf(owner.headers, { name: 'Book club' })

    expect((await listMembers(stranger.headers, community.id)).statusCode).toBe(404)
  })
})

const rolesOf = async (headers: AuthorizationHeaders, communityId: string) =>
  communityMembersSchema.parse((await listMembers(headers, communityId)).json()).members.map(({ id, role }) => ({ id, role }))

const NOT_A_MANAGER = { error: 'not_a_community_admin', message: 'Only the Owner and Admins can manage Community Members' }

describe('PUT /communities/:id/members/:userId', () => {
  it('lets the Owner make a Member an Admin', async () => {
    const { owner, first, community } = await createCommunityWithMembers()

    const answer = await setRole(owner.headers, community.id, first.user.id, 'Admin')

    expect(answer.statusCode).toBe(200)
    expect(communityMembersSchema.parse(answer.json()).members).toContainEqual({ id: first.user.id, displayName: first.displayName, role: 'Admin' })
  })

  it('lets an Admin make a Member an Admin, and an Admin a Member again', async () => {
    const { owner, first, second, community } = await createCommunityWithMembers()
    await setRole(owner.headers, community.id, first.user.id, 'Admin')

    expect((await setRole(first.headers, community.id, second.user.id, 'Admin')).statusCode).toBe(200)
    expect((await setRole(first.headers, community.id, second.user.id, 'Member')).statusCode).toBe(200)

    expect(await rolesOf(owner.headers, community.id)).toEqual([
      { id: owner.user.id, role: 'Owner' }, { id: first.user.id, role: 'Admin' }, { id: second.user.id, role: 'Member' },
    ])
  })

  it('refuses a Member who changes a role', async () => {
    const { owner, first, second, community } = await createCommunityWithMembers()

    const answer = await setRole(first.headers, community.id, second.user.id, 'Admin')

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual(NOT_A_MANAGER)
    expect(await rolesOf(owner.headers, community.id)).toContainEqual({ id: second.user.id, role: 'Member' })
  })

  it('refuses a User who is not a Community Member', async () => {
    const { first, community } = await createCommunityWithMembers()
    const stranger = await signUpUser()

    const answer = await setRole(stranger.headers, community.id, first.user.id, 'Admin')

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual(NOT_A_MANAGER)
  })

  it('never changes the Owner\'s role', async () => {
    const { owner, first, community } = await createCommunityWithMembers()
    await setRole(owner.headers, community.id, first.user.id, 'Admin')

    const answer = await setRole(first.headers, community.id, owner.user.id, 'Member')

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'community_owner', message: 'The Owner stays the Owner' })
    expect(await rolesOf(owner.headers, community.id)).toContainEqual({ id: owner.user.id, role: 'Owner' })
  })

  it('refuses to make anyone a second Owner', async () => {
    const { owner, first, community } = await createCommunityWithMembers()

    const answer = await setRole(owner.headers, community.id, first.user.id, 'Owner')

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Choose Admin or Member' })
  })

  it('answers 404 for a User who is not a Community Member', async () => {
    const { owner, community } = await createCommunityWithMembers()
    const stranger = await signUpUser()

    const answer = await setRole(owner.headers, community.id, stranger.user.id, 'Admin')

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual({ error: 'not_a_community_member', message: 'This User is not a Community Member' })
  })
})

const removeMember = (headers: AuthorizationHeaders, communityId: string, userId: string) =>
  app.inject({ method: 'DELETE', url: `/communities/${communityId}/members/${userId}`, headers })

describe('DELETE /communities/:id/members/:userId', () => {
  it('lets the Owner remove a Member', async () => {
    const { owner, first, second, community } = await createCommunityWithMembers()

    const answer = await removeMember(owner.headers, community.id, first.user.id)

    expect(answer.statusCode).toBe(200)
    expect(communityMembersSchema.parse(answer.json()).members.map(({ id }) => id)).toEqual([owner.user.id, second.user.id])
  })

  it('lets an Admin remove another Admin', async () => {
    const { owner, first, second, community } = await createCommunityWithMembers()
    await setRole(owner.headers, community.id, first.user.id, 'Admin')
    await setRole(owner.headers, community.id, second.user.id, 'Admin')

    expect((await removeMember(first.headers, community.id, second.user.id)).statusCode).toBe(200)
    expect(await rolesOf(owner.headers, community.id)).toEqual([{ id: owner.user.id, role: 'Owner' }, { id: first.user.id, role: 'Admin' }])
  })

  it('refuses a Member who removes another Community Member', async () => {
    const { owner, first, second, community } = await createCommunityWithMembers()

    const answer = await removeMember(first.headers, community.id, second.user.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual(NOT_A_MANAGER)
    expect(await rolesOf(owner.headers, community.id)).toHaveLength(3)
  })

  it('lets a Member leave the Community', async () => {
    const { owner, first, community } = await createCommunityWithMembers()

    expect((await removeMember(first.headers, community.id, first.user.id)).statusCode).toBe(200)
    expect((await viewCommunity(first.headers, community.id)).json()).toMatchObject({ memberCount: 2, viewerRole: null })
    expect(await rolesOf(owner.headers, community.id)).not.toContainEqual(expect.objectContaining({ id: first.user.id }))
  })

  it('never removes the Owner, who cannot leave either', async () => {
    const { owner, first, community } = await createCommunityWithMembers()
    await setRole(owner.headers, community.id, first.user.id, 'Admin')

    const byAdmin = await removeMember(first.headers, community.id, owner.user.id)
    const bySelf = await removeMember(owner.headers, community.id, owner.user.id)

    expect(byAdmin.statusCode).toBe(409)
    expect(byAdmin.json()).toEqual({ error: 'community_owner', message: 'The Owner stays the Owner' })
    expect(bySelf.statusCode).toBe(409)
    expect(await rolesOf(owner.headers, community.id)).toContainEqual({ id: owner.user.id, role: 'Owner' })
  })
})

const addMember = (headers: AuthorizationHeaders, communityId: string, userId: string) =>
  app.inject({ method: 'POST', url: `/communities/${communityId}/members`, headers, payload: { userId } })

const readInbox = async (headers: AuthorizationHeaders) =>
  notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers })).json())

const rooftop = { title: 'Rooftop drinks', startsAt: '2027-01-15T19:00:00-05:00', timezone: 'America/New_York' }

async function createPublishedEvent(headers: AuthorizationHeaders) {
  const event = eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload: rooftop })).json())
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

/** Makes the two Users Mutuals: both Going to the same Event. */
async function makeMutuals(host: { headers: AuthorizationHeaders }, other: { headers: AuthorizationHeaders }) {
  const event = await createPublishedEvent(host.headers)
  await rsvp(host.headers, event.id, 'Going')
  await rsvp(other.headers, event.id, 'Going')
}

describe('POST /communities/:id/members', () => {
  it('lets the Owner add a Mutual to a Private Community as a Member, who is notified', async () => {
    const owner = await signUpUser()
    const friend = await signUpUser()
    await makeMutuals(owner, friend)
    const community = await createCommunityOf(owner.headers, { name: 'Book club' })

    const answer = await addMember(owner.headers, community.id, friend.user.id)

    expect(answer.statusCode).toBe(200)
    expect(communityMembersSchema.parse(answer.json()).members).toContainEqual({ id: friend.user.id, displayName: friend.displayName, role: 'Member' })
    expect((await viewCommunity(friend.headers, community.id)).json()).toMatchObject({ viewerRole: 'Member' })
    expect((await readInbox(friend.headers)).notifications).toMatchObject([
      { kind: 'Community invite', eventId: null, communityId: community.id, text: `${owner.displayName} added you to Book club`, readAt: null },
    ])
  })

  it('lets an Admin add a Mutual', async () => {
    const { owner, first, community } = await createCommunityWithMembers()
    const friend = await signUpUser()
    await makeMutuals(first, friend)
    await setRole(owner.headers, community.id, first.user.id, 'Admin')

    expect((await addMember(first.headers, community.id, friend.user.id)).statusCode).toBe(200)
    expect(await rolesOf(owner.headers, community.id)).toContainEqual({ id: friend.user.id, role: 'Member' })
  })

  it('refuses a Member who adds a Mutual', async () => {
    const { owner, first, community } = await createCommunityWithMembers()
    const friend = await signUpUser()
    await makeMutuals(first, friend)

    const answer = await addMember(first.headers, community.id, friend.user.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual(NOT_A_MANAGER)
    expect(await rolesOf(owner.headers, community.id)).toHaveLength(3)
  })

  it('refuses a User who is not the adder\'s Mutual, without notifying them', async () => {
    const owner = await signUpUser()
    const stranger = await signUpUser()
    const maybe = await signUpUser()
    const community = await createCommunityOf(owner.headers, { name: 'Book club' })
    const event = await createPublishedEvent(owner.headers)
    await rsvp(owner.headers, event.id, 'Going')
    await rsvp(maybe.headers, event.id, 'Maybe')

    const byStranger = await addMember(owner.headers, community.id, stranger.user.id)
    const byMaybe = await addMember(owner.headers, community.id, maybe.user.id)

    expect(byStranger.statusCode).toBe(403)
    expect(byStranger.json()).toEqual({ error: 'not_a_mutual', message: 'Add your Mutuals, or share the Community Invite Link' })
    expect(byMaybe.statusCode).toBe(403)
    expect(await rolesOf(owner.headers, community.id)).toHaveLength(1)
    expect((await readInbox(stranger.headers)).notifications).toEqual([])
  })

  it('keeps the role of a Community Member added again, without notifying them', async () => {
    const { owner, first, community } = await createCommunityWithMembers()
    await setRole(owner.headers, community.id, first.user.id, 'Admin')

    expect((await addMember(owner.headers, community.id, first.user.id)).statusCode).toBe(200)
    expect(await rolesOf(owner.headers, community.id)).toContainEqual({ id: first.user.id, role: 'Admin' })
    expect((await readInbox(first.headers)).notifications).toEqual([])
  })

  it('answers 404 for a User who does not exist', async () => {
    const owner = await signUpUser()
    const community = await createCommunityOf(owner.headers)

    const answer = await addMember(owner.headers, community.id, randomUUID())

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual({ error: 'user_not_found', message: 'This User does not exist' })
  })
})

const listAddableMutuals = (headers: AuthorizationHeaders, communityId: string) =>
  app.inject({ method: 'GET', url: `/communities/${communityId}/mutuals`, headers })

describe('GET /communities/:id/mutuals', () => {
  it('offers the viewer\'s Mutuals who are not Community Members yet', async () => {
    const { owner, first, community } = await createCommunityWithMembers()
    const mutual = await signUpUser()
    const maybe = await signUpUser()
    const event = await createPublishedEvent(owner.headers)
    await rsvp(owner.headers, event.id, 'Going')
    await rsvp(mutual.headers, event.id, 'Going')
    await rsvp(maybe.headers, event.id, 'Maybe')
    await rsvp(first.headers, event.id, 'Going')

    const answer = await listAddableMutuals(owner.headers, community.id)

    expect(answer.statusCode).toBe(200)
    expect(addableMutualsSchema.parse(answer.json())).toEqual({ mutuals: [{ id: mutual.user.id, displayName: mutual.displayName }] })
  })

  it('refuses a Member, who cannot add anyone', async () => {
    const { first, community } = await createCommunityWithMembers()

    const answer = await listAddableMutuals(first.headers, community.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual(NOT_A_MANAGER)
  })
})

const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

const uploadAvatar = (headers: AuthorizationHeaders, communityId: string, payload: Buffer, contentType = 'image/png') =>
  app.inject({ method: 'PUT', url: `/communities/${communityId}/avatar`, headers: { ...headers, 'content-type': contentType }, payload })

describe('PUT /communities/:id/avatar', () => {
  it('lets the Owner give the Community an avatar, served under its avatar URL', async () => {
    const owner = await signUpUser()
    const community = await createCommunityOf(owner.headers)

    const answer = await uploadAvatar(owner.headers, community.id, PNG_BYTES)

    expect(answer.statusCode).toBe(200)
    const { avatarUrl } = communityPageSchema.parse(answer.json())
    expect(avatarUrl).toMatch(/^\/avatars\/[0-9a-f-]{36}$/)
    const avatar = await app.inject({ method: 'GET', url: avatarUrl! })
    expect(avatar.statusCode).toBe(200)
    expect(avatar.headers['content-type']).toBe('image/png')
    expect(avatar.rawPayload).toEqual(PNG_BYTES)
  })

  it('refuses a Member', async () => {
    const { first, community } = await createCommunityWithMembers()

    const answer = await uploadAvatar(first.headers, community.id, PNG_BYTES)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual(NOT_A_MANAGER)
  })

  it('refuses a file that is not an image', async () => {
    const owner = await signUpUser()
    const community = await createCommunityOf(owner.headers)

    const answer = await uploadAvatar(owner.headers, community.id, Buffer.from('hello'), 'text/plain')

    expect(answer.statusCode).toBe(415)
    expect(answer.json()).toEqual({ error: 'unsupported_photo', message: 'Choose a JPEG, PNG, HEIC or WebP photo' })
  })
})

const readMyCommunities = async (headers: AuthorizationHeaders) =>
  myCommunitiesSchema.parse((await app.inject({ method: 'GET', url: '/me/communities', headers })).json())

describe('GET /me/communities', () => {
  it('lists the Communities the User owns and the ones they joined, earliest joined first', async () => {
    const user = await signUpUser()
    const other = await signUpUser()
    const owned = await createCommunityOf(user.headers, { name: 'Book club' })
    const runnersCommunity = await createCommunityOf(other.headers)
    const chess = await createCommunityOf(other.headers, { name: 'Chess', visibility: 'Public' })
    await createCommunityOf(other.headers, { name: 'Not mine', visibility: 'Public' })
    await joinCommunity(user.headers, runnersCommunity.id)
    await joinCommunity(user.headers, chess.id)
    await setRole(other.headers, chess.id, user.user.id, 'Admin')

    expect(await readMyCommunities(user.headers)).toEqual({
      owned: [{ id: owned.id, name: 'Book club', avatarUrl: null, memberCount: 1, role: 'Owner' }],
      joined: [
        { id: runnersCommunity.id, name: 'Brooklyn Runners', avatarUrl: null, memberCount: 2, role: 'Member' },
        { id: chess.id, name: 'Chess', avatarUrl: null, memberCount: 2, role: 'Admin' },
      ],
    })
  })

  it('needs a signed-in User', async () => {
    expect((await app.inject({ method: 'GET', url: '/me/communities' })).statusCode).toBe(401)
  })
})
