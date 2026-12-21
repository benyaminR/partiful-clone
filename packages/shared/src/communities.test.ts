import { describe, expect, it } from 'vitest'
import {
  addCommunityMemberRequestSchema, communityInviteLink, communityLink, communityMembersSchema, communityPageSchema,
  communityRoleRequestSchema, createCommunityRequestSchema, addableMutualsSchema, joinCommunityRequestSchema, myCommunitiesSchema,
  communityEventsSchema, linkedCommunityRequestSchema,
} from './communities.ts'

const communityId = '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'
const owner = { id: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada', role: 'Owner' }

describe('createCommunityRequestSchema', () => {
  it('accepts a name, a welcome description, a Visibility and a location', () => {
    const request = { name: 'Brooklyn Runners', welcomeDescription: 'Welcome, runners!', visibility: 'Public', location: 'Brooklyn' }

    expect(createCommunityRequestSchema.parse(request)).toEqual(request)
  })

  it('makes a Community Private with no welcome description and no location by default', () => {
    expect(createCommunityRequestSchema.parse({ name: 'Book club' }))
      .toEqual({ name: 'Book club', welcomeDescription: null, visibility: 'Private', location: null })
  })

  it('trims the name and refuses a blank one', () => {
    expect(createCommunityRequestSchema.parse({ name: '  Book club ' }).name).toBe('Book club')
    const blank = createCommunityRequestSchema.safeParse({ name: '   ' })
    expect(blank.success).toBe(false)
    expect(blank.error?.issues[0]?.message).toBe('Give your Community a name')
  })

  it('treats a blank location or welcome description as none', () => {
    expect(createCommunityRequestSchema.parse({ name: 'Book club', location: ' ', welcomeDescription: '' }))
      .toMatchObject({ location: null, welcomeDescription: null })
  })

  it('refuses a Visibility other than Private or Public', () => {
    expect(createCommunityRequestSchema.safeParse({ name: 'Book club', visibility: 'Secret' }).success).toBe(false)
  })
})

describe('communityPageSchema', () => {
  it('accepts a Community with its member count, the viewer\'s role and its Community Invite Link', () => {
    const page = {
      id: communityId,
      name: 'Brooklyn Runners',
      avatarUrl: null,
      welcomeDescription: 'Welcome, runners!',
      visibility: 'Private',
      location: 'Brooklyn',
      memberCount: 3,
      viewerRole: 'Admin',
      link: communityLink(communityId),
      inviteLink: communityInviteLink(communityId, 'abc'),
    }

    expect(communityPageSchema.parse(page)).toEqual(page)
  })

  it('accepts a viewer who is not a Community Member', () => {
    const page = communityPageSchema.safeParse({
      id: communityId, name: 'Brooklyn Runners', avatarUrl: null, welcomeDescription: null, visibility: 'Public', location: null,
      memberCount: 1, viewerRole: null, link: communityLink(communityId), inviteLink: null,
    })

    expect(page.success).toBe(true)
  })
})

describe('communityMembersSchema', () => {
  it('accepts Community Members with their roles', () => {
    expect(communityMembersSchema.parse({ members: [owner] })).toEqual({ members: [owner] })
  })

  it('refuses a role other than Owner, Admin or Member', () => {
    expect(communityMembersSchema.safeParse({ members: [{ ...owner, role: 'Moderator' }] }).success).toBe(false)
  })
})

describe('communityRoleRequestSchema', () => {
  it('accepts Admin or Member, never Owner', () => {
    expect(communityRoleRequestSchema.parse({ role: 'Admin' })).toEqual({ role: 'Admin' })
    expect(communityRoleRequestSchema.parse({ role: 'Member' })).toEqual({ role: 'Member' })
    expect(communityRoleRequestSchema.safeParse({ role: 'Owner' }).success).toBe(false)
  })
})

describe('addCommunityMemberRequestSchema', () => {
  it('accepts the User to add', () => {
    expect(addCommunityMemberRequestSchema.parse({ userId: owner.id })).toEqual({ userId: owner.id })
    expect(addCommunityMemberRequestSchema.safeParse({}).success).toBe(false)
  })
})

describe('joinCommunityRequestSchema', () => {
  it('accepts the token of a Community Invite Link, or none', () => {
    expect(joinCommunityRequestSchema.parse({ inviteToken: 'abc' })).toEqual({ inviteToken: 'abc' })
    expect(joinCommunityRequestSchema.parse({})).toEqual({})
  })
})

describe('myCommunitiesSchema', () => {
  it('accepts the Communities the User owns and the ones they joined', () => {
    const summary = { id: communityId, name: 'Brooklyn Runners', avatarUrl: null, memberCount: 2, role: 'Owner' }
    const mine = { owned: [summary], joined: [{ ...summary, role: 'Member' }] }

    expect(myCommunitiesSchema.parse(mine)).toEqual(mine)
  })
})

describe('communityLink', () => {
  it('is the custom-scheme link of the Community', () => {
    expect(communityLink(communityId)).toBe(`partiful-clone://c/${communityId}`)
  })
})

describe('communityInviteLink', () => {
  it('is the Community\'s link carrying its invite token', () => {
    expect(communityInviteLink(communityId, 'abc123')).toBe(`partiful-clone://c/${communityId}?invite=abc123`)
  })
})

describe('addableMutualsSchema', () => {
  it('accepts the viewer\'s Mutuals who are not Community Members yet', () => {
    const mutuals = { mutuals: [{ id: owner.id, displayName: 'ada' }] }

    expect(addableMutualsSchema.parse(mutuals)).toEqual(mutuals)
  })
})

describe('linkedCommunityRequestSchema', () => {
  it('accepts the Community to link the Event to', () => {
    expect(linkedCommunityRequestSchema.parse({ communityId })).toEqual({ communityId })
  })

  it('accepts no Community, which unlinks the Event', () => {
    expect(linkedCommunityRequestSchema.parse({ communityId: null })).toEqual({ communityId: null })
  })

  it('refuses a Community that is not an id', () => {
    const answer = linkedCommunityRequestSchema.safeParse({ communityId: 'runners' })
    expect(answer.success).toBe(false)
    expect(answer.error?.issues[0]?.message).toBe('Choose a Community')
  })
})

describe('communityEventsSchema', () => {
  it('accepts a Community\'s upcoming and past Linked Events', () => {
    expect(communityEventsSchema.parse({ upcoming: [], past: [] })).toEqual({ upcoming: [], past: [] })
  })
})
