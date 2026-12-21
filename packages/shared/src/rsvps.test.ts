import { describe, expect, it } from 'vitest'
import { GUEST_STATUSES, approvalQueueSchema, eventPageSchema, rsvpRequestSchema } from './rsvps.ts'

describe('GUEST_STATUSES', () => {
  it('lists every Guest Status', () => {
    expect(GUEST_STATUSES).toEqual(['Invited', 'Going', 'Maybe', 'Can\'t Go', 'Pending', 'Declined', 'Waitlisted'])
  })
})

describe('rsvpRequestSchema', () => {
  it.each(['Going', 'Maybe', 'Can\'t Go'])('accepts an RSVP of %s', (guestStatus) => {
    expect(rsvpRequestSchema.parse({ guestStatus })).toEqual({ guestStatus })
  })

  it.each(['Invited', 'Pending', 'Declined', 'Waitlisted', 'going', ''])('rejects %j, which a Guest cannot choose', (guestStatus) => {
    expect(rsvpRequestSchema.safeParse({ guestStatus }).error?.issues[0]?.message).toBe('Choose Going, Maybe or Can\'t Go')
  })
})

describe('eventPageSchema', () => {
  const page = {
    id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
    status: 'Published',
    title: 'Ada\'s birthday',
    startsAt: '2027-01-16T00:00:00.000Z',
    endsAt: null,
    timezone: 'America/New_York',
    locationText: null,
    locationCoordinates: null,
    description: null,
    titleFont: 'Classic',
    theme: 'Midnight',
    effect: 'None',
    host: { id: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' },
    viewerRole: null,
    cover: null,
    requiresGuestApproval: false,
    link: 'partiful-clone://e/6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
    acceptsRsvps: true,
    viewerGuestStatus: 'Going',
    guestListPreview: {
      counts: { Invited: 0, Going: 1, Maybe: 0, 'Can\'t Go': 0, Pending: 0, Declined: 0, Waitlisted: 0 },
      guests: [{ id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'grace' }],
    },
    customFields: [],
    sections: [],
  }

  it('accepts an Event with its link, the viewer\'s Guest Status and a guest list preview', () => {
    expect(eventPageSchema.parse(page)).toEqual(page)
  })

  it('accepts an Event page with its Custom Fields and Event Sections', () => {
    const customFields = [{ label: 'Cocktail attire', icon: 'shirt', url: null }, { label: 'Our playlist', icon: 'music', url: 'https://example.com/mix' }]
    const sections = [{ title: 'Parking', body: 'Street only' }]
    expect(eventPageSchema.parse({ ...page, customFields, sections })).toMatchObject({ customFields, sections })
  })

  it('accepts a viewer who is not a Guest', () => {
    expect(eventPageSchema.parse({ ...page, viewerGuestStatus: null }).viewerGuestStatus).toBeNull()
  })

  it('rejects counts that miss a Guest Status', () => {
    const { Waitlisted: _, ...counts } = page.guestListPreview.counts
    expect(eventPageSchema.safeParse({ ...page, guestListPreview: { ...page.guestListPreview, counts } }).success).toBe(false)
  })
})

describe('approvalQueueSchema', () => {
  const pendingGuest = {
    id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
    displayName: 'grace',
    rsvpGuestStatus: 'Going',
    pendingSince: '2027-01-10T12:00:00.000Z',
  }

  it('accepts the Pending Guests with the Guest Status each RSVP chose', () => {
    expect(approvalQueueSchema.parse({ guests: [pendingGuest] })).toEqual({ guests: [pendingGuest] })
  })

  it('accepts only Going or Maybe as a Pending Guest\'s RSVP', () => {
    expect(approvalQueueSchema.safeParse({ guests: [{ ...pendingGuest, rsvpGuestStatus: 'Maybe' }] }).success).toBe(true)
    expect(approvalQueueSchema.safeParse({ guests: [{ ...pendingGuest, rsvpGuestStatus: 'Can\'t Go' }] }).success).toBe(false)
  })
})
