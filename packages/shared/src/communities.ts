import { z } from 'zod'
import { eventSchema, LINK_SCHEME, visibilitySchema } from './events.ts'

/** A Community Member's role: exactly one Owner, any number of Admins and Members. Owners and Admins manage members. */
export const COMMUNITY_ROLES = ['Owner', 'Admin', 'Member'] as const

export const communityRoleSchema = z.enum(COMMUNITY_ROLES)

export type CommunityRole = z.infer<typeof communityRoleSchema>

export const MAX_COMMUNITY_NAME_LENGTH = 100

/** Optional text, where a blank one counts as none. */
const optionalTextSchema = z.string().trim().nullish()
  .transform((text) => (text === undefined || text === null || text === '' ? null : text))

/** `POST /communities`: a new Community, whose creator becomes its Owner. Private unless made Public. */
export const createCommunityRequestSchema = z.object({
  name: z.string().trim().min(1, { error: 'Give your Community a name' }).max(MAX_COMMUNITY_NAME_LENGTH, { error: 'The name is too long' }),
  welcomeDescription: optionalTextSchema,
  visibility: visibilitySchema.default('Private'),
  /** Shown as a badge on the Community's header. */
  location: optionalTextSchema,
})

export type CreateCommunityRequest = z.input<typeof createCommunityRequestSchema>

/** `GET /communities/:id`: a Community as the signed-in viewer sees it: its header, its Home tab's welcome description and the viewer's role. */
export const communityPageSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  /** `null` until an Owner or Admin uploads one. */
  avatarUrl: z.string().nullable(),
  welcomeDescription: z.string().nullable(),
  visibility: visibilitySchema,
  location: z.string().nullable(),
  memberCount: z.number().int().nonnegative(),
  /** `null` when the viewer is not a Community Member. */
  viewerRole: communityRoleSchema.nullable(),
  link: z.string(),
  /** The Community Invite Link, shown to Owners and Admins only; `null` for everyone else. */
  inviteLink: z.string().nullable(),
})

export type CommunityPage = z.infer<typeof communityPageSchema>

export const communityMemberSchema = z.object({
  id: z.uuid(),
  displayName: z.string(),
  role: communityRoleSchema,
})

export type CommunityMember = z.infer<typeof communityMemberSchema>

/** `GET /communities/:id/members`: the Owner first, then Admins, then Members, earliest joined first within each role. */
export const communityMembersSchema = z.object({
  members: z.array(communityMemberSchema),
})

export type CommunityMembers = z.infer<typeof communityMembersSchema>

/** `PUT /communities/:id/members/:userId`: the role an Owner or Admin gives a Community Member. Nobody becomes, or stops being, the Owner. */
export const communityRoleRequestSchema = z.object({
  role: z.enum(['Admin', 'Member'], { error: 'Choose Admin or Member' }),
})

export type CommunityRoleRequest = z.infer<typeof communityRoleRequestSchema>

/** `POST /communities/:id/members`: the User an Owner or Admin adds to the Community. */
export const addCommunityMemberRequestSchema = z.object({
  userId: z.uuid({ error: 'Choose a User' }),
})

export type AddCommunityMemberRequest = z.infer<typeof addCommunityMemberRequestSchema>

/** `POST /communities/:id/join`: a Private Community needs the token of its Community Invite Link; a Public one needs none. */
export const joinCommunityRequestSchema = z.object({
  inviteToken: z.string().min(1).optional(),
})

export type JoinCommunityRequest = z.infer<typeof joinCommunityRequestSchema>

/** A Community as the Profile lists it. */
export const communitySummarySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  avatarUrl: z.string().nullable(),
  memberCount: z.number().int().nonnegative(),
  role: communityRoleSchema,
})

export type CommunitySummary = z.infer<typeof communitySummarySchema>

/** `GET /me/communities`: the Communities the signed-in User owns, and the ones they joined as Admin or Member. Earliest joined first. */
export const myCommunitiesSchema = z.object({
  owned: z.array(communitySummarySchema),
  joined: z.array(communitySummarySchema),
})

export type MyCommunities = z.infer<typeof myCommunitiesSchema>

/** The Community Link, `partiful-clone://c/{id}` (ADR-0005). */
export const communityLink = (communityId: string): string => `${LINK_SCHEME}://c/${communityId}`

/** The Community Invite Link: the Community's link carrying the token that lets whoever opens it join. */
export const communityInviteLink = (communityId: string, inviteToken: string): string => `${communityLink(communityId)}?invite=${inviteToken}`

/** `GET /communities/:id/mutuals`: an Owner's or Admin's Mutuals who are not Community Members yet, whom they can add. By display name. */
export const addableMutualsSchema = z.object({
  mutuals: z.array(z.object({ id: z.uuid(), displayName: z.string() })),
})

export type AddableMutuals = z.infer<typeof addableMutualsSchema>

/** `PUT /events/:id/linked-community`: the Community a Host or Cohost who is its Owner or Admin links the Event to, or `null` to unlink it. */
export const linkedCommunityRequestSchema = z.object({
  communityId: z.uuid({ error: 'Choose a Community' }).nullable(),
})

export type LinkedCommunityRequest = z.infer<typeof linkedCommunityRequestSchema>

/** The Community an Event is linked to, as its Event page names it. */
export const linkedCommunitySchema = z.object({
  id: z.uuid(),
  name: z.string(),
})

export type LinkedCommunity = z.infer<typeof linkedCommunitySchema>

/**
 * `GET /communities/:id/events`: the Events tab, the Community's Linked Events the viewer may see (never a Draft): upcoming
 * soonest first, Past most recent first. Community Members see every one; anyone else only the Public ones.
 */
export const communityEventsSchema = z.object({
  upcoming: z.array(eventSchema),
  past: z.array(eventSchema),
})

export type CommunityEvents = z.infer<typeof communityEventsSchema>
