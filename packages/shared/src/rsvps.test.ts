import { describe, expect, it } from 'vitest'
import { GUEST_STATUSES, RSVP_BUTTON_STYLES, approvalQueueSchema, eventPageSchema, rsvpOptionsRequestSchema, rsvpRequestSchema } from './rsvps.ts'

describe('GUEST_STATUSES', () => {
  it('lists every Guest Status', () => {
    expect(GUEST_STATUSES).toEqual(['Invited', 'Going', 'Maybe', 'Can\'t Go', 'Pending', 'Declined', 'Waitlisted'])
  })
})

describe('rsvpRequestSchema', () => {
  it.each(['Going', 'Maybe', 'Can\'t Go'])('accepts an RSVP of %s', (guestStatus) => {
    expect(rsvpRequestSchema.parse({ guestStatus })).toEqual({ guestStatus, plusOnes: 0 })
  })

  it('accepts the Plus Ones the Guest brings', () => {
    expect(rsvpRequestSchema.parse({ guestStatus: 'Going', plusOnes: 2 })).toEqual({ guestStatus: 'Going', plusOnes: 2 })
  })

  it('accepts the Guest\'s answers to the Questionnaire', () => {
    const answers = [{ questionId: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', answer: 'Peanuts' }]
    expect(rsvpRequestSchema.parse({ guestStatus: 'Going', answers })).toEqual({ guestStatus: 'Going', plusOnes: 0, answers })
  })

  it.each([-1, 1.5])('rejects %j Plus Ones', (plusOnes) => {
    expect(rsvpRequestSchema.safeParse({ guestStatus: 'Going', plusOnes }).error?.issues[0]?.message).toBe('Plus Ones must be 0 or more')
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
    locationCity: null,
    description: null,
    titleFont: 'Classic',
    theme: 'Midnight',
    effect: 'None',
    host: { id: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' },
    viewerRole: null,
    cover: null,
    capacity: 10,
    waitlistEnabled: true,
    plusOneLimit: 1,
    requiresGuestApproval: false,
    visibility: 'Public',
    guestListDisplay: 'Going only',
    isAddressHiddenUntilGoing: true,
    isDateTbd: false,
    link: 'partiful-clone://e/6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
    acceptsRsvps: true,
    rsvpOptions: { isMaybeEnabled: true, rsvpButtonStyle: 'Classic', rsvpDeadline: null, allowsGuestsToInviteMutuals: false },
    viewerGuestStatus: 'Going',
    viewerPlusOnes: 1,
    spotsLeft: 8,
    guestListPreview: {
      counts: { Invited: 0, Going: 1, Maybe: 0, 'Can\'t Go': 0, Pending: 0, Declined: 0, Waitlisted: 0 },
      guests: [{ id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'grace' }],
    },
    customFields: [],
    sections: [],
    chipIn: null,
    viewerHasPaid: false,
    questionnaire: { isEnabled: false, questions: [] },
    viewerAnswers: [],
    ticketTiers: [],
    viewerTicketCount: 0,
    viewerHasMuted: false,
    datePoll: null,
    canViewerInviteMutuals: false,
    linkedCommunity: null,
    viewerIsInterested: false,
    viewerHasPersonalReminder: false,
    viewerFollowsHost: false,
  }

  it('accepts an Event with its link, the viewer\'s Guest Status and a Guest List Preview', () => {
    expect(eventPageSchema.parse(page)).toEqual(page)
  })

  it('accepts an Event page with its Custom Fields and Event Sections', () => {
    const customFields = [{ label: 'Cocktail attire', icon: 'shirt', url: null }, { label: 'Our playlist', icon: 'music', url: 'https://example.com/mix' }]
    const sections = [{ title: 'Parking', body: 'Street only' }]
    expect(eventPageSchema.parse({ ...page, customFields, sections })).toMatchObject({ customFields, sections })
  })

  it('accepts an Event page with a Chip In the viewer says they paid', () => {
    const chipIn = { requirement: 'Optional', amount: '12.50', currency: 'EUR', handles: [{ app: 'Revolut', handle: 'ada' }] }
    expect(eventPageSchema.parse({ ...page, chipIn, viewerHasPaid: true })).toMatchObject({ chipIn, viewerHasPaid: true })
  })

  it('accepts an Event page showing Date TBD while its Date Poll has no winner', () => {
    const datePoll = {
      options: [
        { id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b11', startsAt: '2027-01-23T00:00:00.000Z', endsAt: null, voteCount: 1, viewerHasVoted: true },
        { id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b12', startsAt: '2027-01-24T00:00:00.000Z', endsAt: null, voteCount: 0, viewerHasVoted: false },
      ],
      winningOptionId: null,
    }
    expect(eventPageSchema.parse({ ...page, isDateTbd: true, datePoll })).toMatchObject({ isDateTbd: true, datePoll })
  })

  it('accepts an Event linked to a Community', () => {
    const linkedCommunity = { id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', name: 'Brooklyn Runners' }

    expect(eventPageSchema.parse({ ...page, linkedCommunity }).linkedCommunity).toEqual(linkedCommunity)
  })

  it('accepts a Public Event the viewer starred Interested and asked to be reminded of, whose Host they Follow', () => {
    const extras = { visibility: 'Public', viewerIsInterested: true, viewerHasPersonalReminder: true, viewerFollowsHost: true }

    expect(eventPageSchema.parse({ ...page, ...extras })).toMatchObject(extras)
  })

  it('accepts a viewer who is not a Guest', () => {
    expect(eventPageSchema.parse({ ...page, viewerGuestStatus: null }).viewerGuestStatus).toBeNull()
  })

  it('accepts RSVP Options with an RSVP Deadline', () => {
    const rsvpOptions = { isMaybeEnabled: false, rsvpButtonStyle: 'Hearts', rsvpDeadline: '2027-01-15T12:00:00.000Z', allowsGuestsToInviteMutuals: false }
    expect(eventPageSchema.parse({ ...page, rsvpOptions }).rsvpOptions).toEqual(rsvpOptions)
  })

  it('accepts an Event that allows its Guests to invite Mutuals, and a viewer who may invite them', () => {
    const rsvpOptions = { ...page.rsvpOptions, allowsGuestsToInviteMutuals: true }
    expect(eventPageSchema.parse({ ...page, rsvpOptions, canViewerInviteMutuals: true })).toMatchObject({ rsvpOptions, canViewerInviteMutuals: true })
  })

  it('accepts a ticketed Event with its Ticket Tiers and the Tickets the viewer holds', () => {
    const ticketTiers = [{ id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', name: 'General admission', priceCents: 2500, currency: 'USD', quantity: 50, ticketsLeft: 48 }]
    expect(eventPageSchema.parse({ ...page, ticketTiers, viewerTicketCount: 2 })).toMatchObject({ ticketTiers, viewerTicketCount: 2 })
  })

  it('accepts an Event with Unlimited Capacity, which has no spot count', () => {
    expect(eventPageSchema.parse({ ...page, capacity: null, spotsLeft: null }).spotsLeft).toBeNull()
  })

  it('rejects counts that miss a Guest Status', () => {
    const { Waitlisted: _, ...counts } = page.guestListPreview.counts
    expect(eventPageSchema.safeParse({ ...page, guestListPreview: { ...page.guestListPreview, counts } }).success).toBe(false)
  })
})

describe('RSVP_BUTTON_STYLES', () => {
  it('lists every RSVP Button Style', () => {
    expect(RSVP_BUTTON_STYLES).toEqual(['Classic', 'Hearts', 'Emojis'])
  })
})

describe('rsvpOptionsRequestSchema', () => {
  it('accepts RSVP Options with an RSVP Deadline, normalised to UTC', () => {
    expect(rsvpOptionsRequestSchema.parse({ isMaybeEnabled: false, rsvpButtonStyle: 'Emojis', rsvpDeadline: '2027-01-15T07:00:00-05:00' }))
      .toEqual({ isMaybeEnabled: false, rsvpButtonStyle: 'Emojis', rsvpDeadline: '2027-01-15T12:00:00.000Z', allowsGuestsToInviteMutuals: false })
  })

  it('accepts allowing Guests to invite Mutuals, off when left out', () => {
    expect(rsvpOptionsRequestSchema.parse({ isMaybeEnabled: true, rsvpButtonStyle: 'Classic', rsvpDeadline: null, allowsGuestsToInviteMutuals: true }).allowsGuestsToInviteMutuals).toBe(true)
    expect(rsvpOptionsRequestSchema.parse({ isMaybeEnabled: true, rsvpButtonStyle: 'Classic', rsvpDeadline: null }).allowsGuestsToInviteMutuals).toBe(false)
  })

  it('accepts no RSVP Deadline', () => {
    expect(rsvpOptionsRequestSchema.parse({ isMaybeEnabled: true, rsvpButtonStyle: 'Classic', rsvpDeadline: null }).rsvpDeadline).toBeNull()
  })

  it('rejects an RSVP Button Style that is not one of the styles', () => {
    expect(rsvpOptionsRequestSchema.safeParse({ isMaybeEnabled: true, rsvpButtonStyle: 'Stars', rsvpDeadline: null }).error?.issues[0]?.message)
      .toBe('Pick one of the RSVP Button Styles')
  })

  it('rejects an RSVP Deadline that is not a date and time', () => {
    expect(rsvpOptionsRequestSchema.safeParse({ isMaybeEnabled: true, rsvpButtonStyle: 'Classic', rsvpDeadline: 'tomorrow' }).error?.issues[0]?.message)
      .toBe('Pick a date and time')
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
