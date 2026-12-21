import { randomBytes } from 'node:crypto'
import { and, asc, count, eq, ne, notExists, type SQL } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { z } from 'zod'
import { communityInviteLink, type AddableMutuals, communityLink, type CommunityMembers, type CommunityPage, type CommunityRole, type createCommunityRequestSchema, type LinkedCommunity, type MyCommunities, type SessionUser } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { notify, type Transaction } from './notifications.ts'
import { displayNameOf } from './guests.ts'
import { createDefaultRooms } from './rooms.ts'
import { communities, communityInvites, communityMembers, events, guests, users } from './schema.ts'

type CommunityRow = typeof communities.$inferSelect

/** Creates the Community with its Community Invite Link and its default Rooms, its creator as its Owner. */
export async function createCommunity(db: Database, ownerId: string, request: z.output<typeof createCommunityRequestSchema>): Promise<string> {
  return db.transaction(async (tx) => {
    const [community] = await tx.insert(communities).values({
      name: request.name,
      welcomeDescription: request.welcomeDescription,
      visibility: request.visibility,
      location: request.location,
    }).returning({ id: communities.id })
    await addCommunityMember(tx, community!.id, ownerId, 'Owner')
    await createDefaultRooms(tx, community!.id)
    await tx.insert(communityInvites).values({ communityId: community!.id, token: randomBytes(18).toString('base64url') })
    return community!.id
  })
}

/** The Community with `communityId`, if there is one. */
export async function findCommunity(db: Database, communityId: string): Promise<CommunityRow | undefined> {
  const [community] = await db.select().from(communities).where(eq(communities.id, communityId))
  return community
}

/** The User's role in the Community; `undefined` when they are not a Community Member. */
export async function readCommunityRole(db: Database, communityId: string, userId: string): Promise<CommunityRole | undefined> {
  const [member] = await db.select({ role: communityMembers.role }).from(communityMembers)
    .where(and(eq(communityMembers.communityId, communityId), eq(communityMembers.userId, userId)))
  return member?.role
}

/** Whether the role manages Community Members: Owners and Admins do. */
export const managesCommunityMembers = (role: CommunityRole | undefined): boolean => role === 'Owner' || role === 'Admin'

/** The token of the Community's Community Invite Link. */
export async function readInviteToken(db: Database, communityId: string): Promise<string | undefined> {
  const [invite] = await db.select({ token: communityInvites.token }).from(communityInvites).where(eq(communityInvites.communityId, communityId))
  return invite?.token
}

/** The Community as the viewer sees it: Owners and Admins also get its Community Invite Link. */
export async function readCommunityPage(db: Database, community: CommunityRow, viewerId: string): Promise<CommunityPage> {
  const [members] = await db.select({ memberCount: count() }).from(communityMembers).where(eq(communityMembers.communityId, community.id))
  const viewerRole = await readCommunityRole(db, community.id, viewerId)
  const inviteToken = managesCommunityMembers(viewerRole) ? await readInviteToken(db, community.id) : undefined
  return {
    id: community.id,
    name: community.name,
    avatarUrl: communityAvatarUrl(community),
    welcomeDescription: community.welcomeDescription,
    visibility: community.visibility,
    location: community.location,
    memberCount: members?.memberCount ?? 0,
    viewerRole: viewerRole ?? null,
    link: communityLink(community.id),
    inviteLink: inviteToken === undefined ? null : communityInviteLink(community.id, inviteToken),
  }
}

/**
 * The Community with `communityId` if the viewer may see it: a Public one always, a Private one only by its
 * Community Members and by Users holding its Community Invite Link's token.
 */
export async function findVisibleCommunity(db: Database, communityId: string, viewerId: string, inviteToken?: string): Promise<CommunityRow | undefined> {
  const community = await findCommunity(db, communityId)
  if (community === undefined || community.visibility === 'Public') return community
  if (await readCommunityRole(db, communityId, viewerId) !== undefined) return community
  return inviteToken !== undefined && inviteToken === await readInviteToken(db, communityId) ? community : undefined
}

/** Makes the User a Community Member with `role`; a User already in the Community keeps their role. Whether they were added. */
export async function addCommunityMember(db: Database | Transaction, communityId: string, userId: string, role: CommunityRole = 'Member'): Promise<boolean> {
  const added = await db.insert(communityMembers).values({ communityId, userId, role }).onConflictDoNothing()
    .returning({ userId: communityMembers.userId })
  return added.length > 0
}

/** The Community's Members: the Owner first, then Admins, then Members (the role's order), earliest joined first within each. */
export async function readCommunityMembers(db: Database, communityId: string): Promise<CommunityMembers> {
  const rows = await db.select({ id: users.id, email: users.email, role: communityMembers.role }).from(communityMembers)
    .innerJoin(users, eq(users.id, communityMembers.userId))
    .where(eq(communityMembers.communityId, communityId))
    .orderBy(asc(communityMembers.role), asc(communityMembers.createdAt), asc(users.id))
  return { members: rows.map(({ id, email, role }) => ({ id, displayName: displayNameOf(email), role })) }
}

/** Gives a Community Member a new role. */
export async function setCommunityRole(db: Database, communityId: string, userId: string, role: CommunityRole): Promise<void> {
  await db.update(communityMembers).set({ role })
    .where(and(eq(communityMembers.communityId, communityId), eq(communityMembers.userId, userId)))
}

/** Takes the User out of the Community. */
export async function removeCommunityMember(db: Database, communityId: string, userId: string): Promise<void> {
  await db.delete(communityMembers).where(and(eq(communityMembers.communityId, communityId), eq(communityMembers.userId, userId)))
}

/** Adds the User to the Community as a Member and notifies them; a User already in it keeps their role and gets no Notification. */
export async function addToCommunity(db: Database, community: CommunityRow, userId: string, addedBy: SessionUser): Promise<void> {
  await db.transaction(async (tx) => {
    if (!await addCommunityMember(tx, community.id, userId)) return
    await notify(tx, [userId], {
      kind: 'Community invite',
      eventId: null,
      communityId: community.id,
      text: `${displayNameOf(addedBy.email)} added you to ${community.name}`,
    })
  })
}

/** Whether the two Users are Mutuals: both were Going to at least one of the same Events. */
export async function areMutuals(db: Database, userId: string, otherId: string): Promise<boolean> {
  const mine = alias(guests, 'mine')
  const theirs = alias(guests, 'theirs')
  const [shared] = await db.select({ eventId: mine.eventId }).from(mine)
    .innerJoin(theirs, and(eq(theirs.eventId, mine.eventId), eq(theirs.userId, otherId), eq(theirs.status, 'Going')))
    .where(and(eq(mine.userId, userId), ne(mine.userId, otherId), eq(mine.status, 'Going')))
    .limit(1)
  return shared !== undefined
}

/** The User's Mutuals (Users Going to at least one Event they were Going to) who are not Members of the Community, by display name. */
export async function readAddableMutuals(db: Database, communityId: string, userId: string): Promise<AddableMutuals> {
  const mine = alias(guests, 'mine')
  const theirs = alias(guests, 'theirs')
  const rows = await db.selectDistinct({ id: users.id, email: users.email }).from(mine)
    .innerJoin(theirs, and(eq(theirs.eventId, mine.eventId), ne(theirs.userId, mine.userId), eq(theirs.status, 'Going')))
    .innerJoin(users, eq(users.id, theirs.userId))
    .where(and(
      eq(mine.userId, userId),
      eq(mine.status, 'Going'),
      notExists(db.select({ userId: communityMembers.userId }).from(communityMembers)
        .where(and(eq(communityMembers.communityId, communityId), eq(communityMembers.userId, theirs.userId)))),
    ))
  const mutuals = rows.map(({ id, email }) => ({ id, displayName: displayNameOf(email) }))
  return { mutuals: mutuals.sort((a, b) => a.displayName.localeCompare(b.displayName)) }
}

/** Makes the uploaded image the Community's avatar. */
export async function setCommunityAvatar(db: Database, communityId: string, avatarKey: string): Promise<CommunityRow | undefined> {
  const [community] = await db.update(communities).set({ avatarKey }).where(eq(communities.id, communityId)).returning()
  return community
}

/** The Communities the User owns, and the ones they joined as Admin or Member, earliest joined first. */
export async function readMyCommunities(db: Database, userId: string): Promise<MyCommunities> {
  const memberCounts = db.select({ communityId: communityMembers.communityId, memberCount: count().as('member_count') })
    .from(communityMembers).groupBy(communityMembers.communityId).as('member_counts')
  const rows = await db.select({ community: communities, role: communityMembers.role, memberCount: memberCounts.memberCount })
    .from(communityMembers)
    .innerJoin(communities, eq(communities.id, communityMembers.communityId))
    .innerJoin(memberCounts, eq(memberCounts.communityId, communities.id))
    .where(eq(communityMembers.userId, userId))
    .orderBy(asc(communityMembers.createdAt), asc(communities.id))
  const summaries = rows.map(({ community, role, memberCount }) => ({
    id: community.id, name: community.name, avatarUrl: communityAvatarUrl(community), memberCount, role,
  }))
  return { owned: summaries.filter(({ role }) => role === 'Owner'), joined: summaries.filter(({ role }) => role !== 'Owner') }
}

const communityAvatarUrl = (community: CommunityRow) => community.avatarKey === null ? null : `/avatars/${community.avatarKey}`

/**
 * The Community the Event is a Linked Event of, if any. A Private Community stays hidden from a User who is neither
 * one of its Community Members nor a Host or Cohost of the Event.
 */
export async function readLinkedCommunity(db: Database, eventId: string, viewerId: string, isViewerHost: boolean): Promise<LinkedCommunity | null> {
  const [linked] = await db.select({ id: communities.id, name: communities.name, visibility: communities.visibility }).from(events)
    .innerJoin(communities, eq(communities.id, events.communityId))
    .where(eq(events.id, eventId))
  if (linked === undefined) return null
  const isVisible = linked.visibility === 'Public' || isViewerHost || await readCommunityRole(db, linked.id, viewerId) !== undefined
  return isVisible ? { id: linked.id, name: linked.name } : null
}

/** The Community's Linked Events shown in its Events and Photos tabs: never a Draft, and only the Public ones to a User who is not a Community Member. */
export const visibleLinkedEvents = (communityId: string, isCommunityMember: boolean): SQL | undefined => and(
  eq(events.communityId, communityId),
  ne(events.status, 'Draft'),
  isCommunityMember ? undefined : eq(events.visibility, 'Public'),
)

/** Links the Event to the Community, in place of any it was linked to; `null` unlinks it. Its Visibility stays as it is. */
export async function linkEvent(db: Database, eventId: string, communityId: string | null): Promise<void> {
  await db.update(events).set({ communityId }).where(eq(events.id, eventId))
}
