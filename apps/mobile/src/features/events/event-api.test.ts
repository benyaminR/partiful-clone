import type { ChipIn, Question, TicketTiersRequest } from '@partiful-clone/shared'
import {
  addCohost, approveGuest, fetchInvitePicker, inviteMutuals, matchContacts, cancelEvent, pickDatePollWinner, removeDatePoll, saveDatePoll, saveDatePollVotes, cloneEvent, checkOutTickets, createEvent, declineGuest, deleteEvent, exportQuestionnaireResponses, fetchApprovalQueue, fetchAutoReminders, fetchEvent,
  fetchGuestList, fetchHomeEvents, fetchManageHosts, fetchPaidGuests, fetchQuestionnaireResponses, openCohostLink, pickPoster, publishEvent, removeCohost, rsvp, saveAutoReminders,
  saveChipIn, saveDisplayAndPrivacy, saveLinkedCommunity, saveQuestionnaire, saveRsvpOptions, saveTicketTiers, setCohostLink, setInterested, setMute, setPaidFlag, setPersonalReminder, updateEvent, uploadCover,
} from './event-api'

const event = {
  id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
  status: 'Draft',
  title: 'Ada\'s birthday',
  startsAt: '2027-01-16T00:00:00.000Z',
  endsAt: null,
  timezone: 'America/New_York',
  locationText: 'Ada\'s place, Brooklyn',
  locationCoordinates: null,
  locationCity: null,
  description: null,
  titleFont: 'Classic',
  theme: 'Midnight',
  effect: 'None',
  host: { id: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' },
  viewerRole: 'Host',
  cover: null,
  capacity: null,
  waitlistEnabled: false,
  plusOneLimit: 2,
  requiresGuestApproval: false,
  visibility: 'Private',
  guestListDisplay: 'All Guests',
  isAddressHiddenUntilGoing: false,
  isDateTbd: false,
}

const eventPage = {
  ...event,
  status: 'Published',
  link: `partiful-clone://e/${event.id}`,
  acceptsRsvps: true,
  rsvpOptions: { isMaybeEnabled: true, rsvpButtonStyle: 'Classic', rsvpDeadline: null, allowsGuestsToInviteMutuals: false },
  viewerGuestStatus: null,
  viewerPlusOnes: 0,
  spotsLeft: null,
  guestListPreview: {
    counts: { Invited: 0, Going: 1, Maybe: 0, 'Can\'t Go': 0, Pending: 0, Declined: 0, Waitlisted: 0 },
    guests: [{ id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'grace' }],
  },
  customFields: [{ label: 'Black tie', icon: 'shirt', url: null }],
  sections: [{ title: 'Parking', body: 'Street only' }],
  chipIn: null,
  viewerHasPaid: false,
  questionnaire: { isEnabled: false, questions: [] },
  viewerAnswers: [],
  ticketTiers: [],
  viewerTicketCount: 0,
  viewerHasMuted: false,
  datePoll: null,
  canViewerInviteMutuals: true,
  linkedCommunity: null,
  viewerIsInterested: false,
  viewerHasPersonalReminder: false,
  viewerFollowsHost: false,
}

/** A fetch that answers `status` with `body`, and records each request. */
function respondWith(status: number, body?: unknown) {
  const requests: { url: string, method: string, body: unknown }[] = []
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    requests.push({ url, method: init.method ?? 'GET', body: init.body === undefined ? undefined : JSON.parse(String(init.body)) })
    return new Response(body === undefined ? null : JSON.stringify(body), { status })
  }) as typeof fetch
  return { fetcher, requests }
}

const failing = (async () => { throw new TypeError('Network request failed') }) as typeof fetch

describe('createEvent', () => {
  it('posts the new Event and gives the Draft the API created', async () => {
    const api = respondWith(201, event)
    const request = { title: 'Ada\'s birthday', startsAt: '2027-01-16T00:00:00.000Z', timezone: 'America/New_York' }

    await expect(createEvent('http://api', request, api.fetcher)).resolves.toEqual({ isOk: true, event })
    expect(api.requests).toEqual([{ url: 'http://api/events', method: 'POST', body: request }])
  })

  it('gives the API\'s message for an invalid Event', async () => {
    const api = respondWith(400, { error: 'invalid_request', message: 'Give your Event a title' })

    await expect(createEvent('http://api', { title: '', startsAt: '2027-01-16T00:00:00.000Z', timezone: 'UTC' }, api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'Give your Event a title' })
  })

  it('says the server is unreachable on a network error', async () => {
    await expect(createEvent('http://api', { title: 'x', startsAt: '2027-01-16T00:00:00.000Z', timezone: 'UTC' }, failing))
      .resolves.toEqual({ isOk: false, message: 'Can\'t reach the server. Try again.' })
  })
})

describe('publishEvent', () => {
  it('posts to the Event\'s publish route and gives the Published Event', async () => {
    const api = respondWith(200, { ...event, status: 'Published' })

    await expect(publishEvent('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: true, event: { ...event, status: 'Published' } })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/publish`, method: 'POST', body: undefined }])
  })
})

describe('updateEvent', () => {
  it('puts the edited details to the Event and gives the edited Event', async () => {
    const edited = { ...event, title: 'Ada\'s 30th birthday' }
    const api = respondWith(200, edited)
    const request = { title: 'Ada\'s 30th birthday', startsAt: '2027-01-16T00:00:00.000Z', timezone: 'America/New_York' }

    await expect(updateEvent('http://api', event.id, request, api.fetcher)).resolves.toEqual({ isOk: true, event: edited })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}`, method: 'PUT', body: request }])
  })

  it('gives the API\'s message when the viewer is not a Host', async () => {
    const api = respondWith(403, { error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })
    const request = { title: 'x', startsAt: '2027-01-16T00:00:00.000Z', timezone: 'UTC' }

    await expect(updateEvent('http://api', event.id, request, api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'Only the Event\'s Hosts can do this' })
  })
})

describe('fetchEvent', () => {
  it('gets the Event page: the Event, its link, the viewer\'s Guest Status and the Guest List Preview', async () => {
    const api = respondWith(200, eventPage)

    await expect(fetchEvent('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: true, event: eventPage })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}`, method: 'GET', body: undefined }])
  })

  it('gives the API\'s message for an Event the User may not see', async () => {
    const api = respondWith(404, { error: 'event_not_found', message: 'This Event does not exist' })

    await expect(fetchEvent('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: false, message: 'This Event does not exist' })
  })

  it('treats a body that breaks the contract as a failure', async () => {
    await expect(fetchEvent('http://api', event.id, respondWith(200, { id: event.id }).fetcher))
      .resolves.toEqual({ isOk: false, message: 'Something went wrong. Try again.' })
  })
})

describe('fetchHomeEvents', () => {
  it.each([
    ['hosting', 'http://api/home/hosting'],
    ['next-up', 'http://api/home/next-up'],
    ['invites', 'http://api/home/invites'],
    ['past', 'http://api/home/past'],
    ['following', 'http://api/home/following'],
    ['interested', 'http://api/home/interested'],
    ['all', 'http://api/home/all'],
    ['recently-viewed', 'http://api/home/recently-viewed'],
  ] as const)('gets the Events of the %s tab', async (tab, url) => {
    const api = respondWith(200, { events: [event] })

    await expect(fetchHomeEvents('http://api', tab, api.fetcher)).resolves.toEqual({ isOk: true, events: [event] })
    expect(api.requests).toEqual([{ url, method: 'GET', body: undefined }])
  })
})

describe('cancelEvent', () => {
  it('posts to the Event\'s cancel route and gives the Cancelled Event', async () => {
    const api = respondWith(200, { ...event, status: 'Cancelled' })

    await expect(cancelEvent('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: true, event: { ...event, status: 'Cancelled' } })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/cancel`, method: 'POST', body: undefined }])
  })

  it('gives the API\'s message when the Event is not Published', async () => {
    const api = respondWith(409, { error: 'not_published', message: 'Only a Published Event can be cancelled' })

    await expect(cancelEvent('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: false, message: 'Only a Published Event can be cancelled' })
  })
})

describe('cloneEvent', () => {
  it('posts to the Event\'s clone route and gives the new Draft', async () => {
    const clone = { ...event, id: '0f0e0d0c-0b0a-4909-8807-060504030201', status: 'Draft' }
    const api = respondWith(201, clone)

    await expect(cloneEvent('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: true, event: clone })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/clone`, method: 'POST', body: undefined }])
  })

  it('gives the API\'s message when the viewer is not a Host', async () => {
    const api = respondWith(403, { error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })

    await expect(cloneEvent('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: false, message: 'Only the Event\'s Hosts can do this' })
  })
})

describe('setMute', () => {
  it('puts whether the viewer mutes the Event and gives the updated Event page', async () => {
    const muted = { ...eventPage, viewerHasMuted: true }
    const api = respondWith(200, muted)

    await expect(setMute('http://api', event.id, true, api.fetcher)).resolves.toEqual({ isOk: true, event: muted })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/mute`, method: 'PUT', body: { isMuted: true } }])
  })

  it('gives the API\'s message for a viewer who is not a Guest', async () => {
    const api = respondWith(409, { error: 'not_a_guest', message: 'RSVP to this Event first' })

    await expect(setMute('http://api', event.id, true, api.fetcher)).resolves.toEqual({ isOk: false, message: 'RSVP to this Event first' })
  })
})

describe('setInterested', () => {
  it('stars the Event Interested and gives the updated Event page', async () => {
    const starred = { ...eventPage, viewerIsInterested: true }
    const api = respondWith(200, starred)

    await expect(setInterested('http://api', event.id, true, api.fetcher)).resolves.toEqual({ isOk: true, event: starred })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/interested`, method: 'PUT', body: undefined }])
  })

  it('takes the Interested star off the Event', async () => {
    const api = respondWith(200, eventPage)

    await expect(setInterested('http://api', event.id, false, api.fetcher)).resolves.toEqual({ isOk: true, event: eventPage })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/interested`, method: 'DELETE', body: undefined }])
  })

  it('gives the API\'s message for an Event that is not Public', async () => {
    const api = respondWith(409, { error: 'not_public', message: 'Only a Published Public Event can be starred Interested' })

    await expect(setInterested('http://api', event.id, true, api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'Only a Published Public Event can be starred Interested' })
  })
})

describe('setPersonalReminder', () => {
  it('sets a Personal Reminder (Remind me) and gives the updated Event page', async () => {
    const reminded = { ...eventPage, viewerHasPersonalReminder: true }
    const api = respondWith(200, reminded)

    await expect(setPersonalReminder('http://api', event.id, true, api.fetcher)).resolves.toEqual({ isOk: true, event: reminded })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/personal-reminder`, method: 'PUT', body: undefined }])
  })

  it('removes the Personal Reminder', async () => {
    const api = respondWith(200, eventPage)

    await expect(setPersonalReminder('http://api', event.id, false, api.fetcher)).resolves.toEqual({ isOk: true, event: eventPage })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/personal-reminder`, method: 'DELETE', body: undefined }])
  })

  it('gives the API\'s message for an Event that has started', async () => {
    const api = respondWith(409, { error: 'event_started', message: 'This Event has already started' })

    await expect(setPersonalReminder('http://api', event.id, true, api.fetcher)).resolves.toEqual({ isOk: false, message: 'This Event has already started' })
  })
})

describe('Date Poll', () => {
  const datePoll = {
    options: [
      { id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b11', startsAt: '2027-01-23T00:00:00.000Z', endsAt: null, voteCount: 1, viewerHasVoted: true },
      { id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b12', startsAt: '2027-01-24T01:00:00.000Z', endsAt: null, voteCount: 0, viewerHasVoted: false },
    ],
    winningOptionId: null,
  }
  const polled = { ...eventPage, isDateTbd: true, datePoll }
  const [friday, saturday] = datePoll.options

  it('puts the Host\'s Date Poll Options and gives the Event page showing Date TBD', async () => {
    const api = respondWith(200, polled)
    const request = { options: [{ startsAt: friday!.startsAt }, { startsAt: saturday!.startsAt }] }

    await expect(saveDatePoll('http://api', event.id, request, api.fetcher)).resolves.toEqual({ isOk: true, event: polled })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/date-poll`, method: 'PUT', body: request }])
  })

  it('removes the Date Poll for a fixed date', async () => {
    const api = respondWith(200, eventPage)

    await expect(removeDatePoll('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: true, event: eventPage })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/date-poll`, method: 'DELETE', body: undefined }])
  })

  it('puts the viewer\'s votes on every date that works for them', async () => {
    const api = respondWith(200, polled)

    await expect(saveDatePollVotes('http://api', event.id, [friday!.id], api.fetcher)).resolves.toEqual({ isOk: true, event: polled })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/date-poll/votes`, method: 'PUT', body: { optionIds: [friday!.id] } }])
  })

  it('posts the winner the Host picks', async () => {
    const picked = { ...polled, isDateTbd: false, datePoll: { ...datePoll, winningOptionId: saturday!.id } }
    const api = respondWith(200, picked)

    await expect(pickDatePollWinner('http://api', event.id, saturday!.id, api.fetcher)).resolves.toEqual({ isOk: true, event: picked })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/date-poll/winner`, method: 'POST', body: { optionId: saturday!.id } }])
  })

  it('gives the API\'s message once the Date Poll is closed', async () => {
    const api = respondWith(409, { error: 'date_poll_closed', message: 'The Host already picked the date' })

    await expect(saveDatePollVotes('http://api', event.id, [], api.fetcher)).resolves.toEqual({ isOk: false, message: 'The Host already picked the date' })
  })
})

describe('deleteEvent', () => {
  it('deletes the Event', async () => {
    const api = respondWith(204)

    await expect(deleteEvent('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: true })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}`, method: 'DELETE', body: undefined }])
  })

  it('gives the API\'s message when the viewer is not the Host', async () => {
    const api = respondWith(403, { error: 'not_the_host', message: 'Only the Event\'s Host can delete it' })

    await expect(deleteEvent('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: false, message: 'Only the Event\'s Host can delete it' })
  })

  it('says the server is unreachable on a network error', async () => {
    await expect(deleteEvent('http://api', event.id, failing)).resolves.toEqual({ isOk: false, message: 'Can\'t reach the server. Try again.' })
  })
})

describe('rsvp', () => {
  it('posts the chosen Guest Status and Plus Ones and gives the updated Event page', async () => {
    const api = respondWith(200, { ...eventPage, viewerGuestStatus: 'Going', viewerPlusOnes: 2 })

    await expect(rsvp('http://api', event.id, { guestStatus: 'Going', plusOnes: 2 }, api.fetcher))
      .resolves.toEqual({ isOk: true, event: { ...eventPage, viewerGuestStatus: 'Going', viewerPlusOnes: 2 } })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/rsvp`, method: 'POST', body: { guestStatus: 'Going', plusOnes: 2 } }])
  })

  it('gives "Event is full" when a Going RSVP does not fit and the Waitlist is off', async () => {
    const api = respondWith(409, { error: 'event_full', message: 'Event is full' })

    await expect(rsvp('http://api', event.id, { guestStatus: 'Going', plusOnes: 0 }, api.fetcher)).resolves.toEqual({ isOk: false, message: 'Event is full' })
  })

  it('gives the API\'s message when the Event accepts no RSVPs', async () => {
    const api = respondWith(409, { error: 'rsvps_closed', message: 'This Event isn\'t accepting RSVPs' })

    await expect(rsvp('http://api', event.id, { guestStatus: 'Maybe', plusOnes: 0 }, api.fetcher)).resolves.toEqual({ isOk: false, message: 'This Event isn\'t accepting RSVPs' })
  })
})

describe('saveRsvpOptions', () => {
  it('puts the RSVP Options to the Event and gives the updated Event page', async () => {
    const rsvpOptions = { isMaybeEnabled: false, rsvpButtonStyle: 'Hearts', rsvpDeadline: '2027-01-15T12:00:00.000Z', allowsGuestsToInviteMutuals: true } as const
    const api = respondWith(200, { ...eventPage, rsvpOptions })

    await expect(saveRsvpOptions('http://api', event.id, rsvpOptions, api.fetcher)).resolves.toEqual({ isOk: true, event: { ...eventPage, rsvpOptions } })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/rsvp-options`, method: 'PUT', body: rsvpOptions }])
  })

  it('gives the API\'s message when the viewer is not a Host', async () => {
    const api = respondWith(403, { error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })

    await expect(saveRsvpOptions('http://api', event.id, { isMaybeEnabled: true, rsvpButtonStyle: 'Classic', rsvpDeadline: null }, api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'Only the Event\'s Hosts can do this' })
  })
})

const ticketTier = { id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', name: 'VIP', priceCents: 8000, currency: 'USD', quantity: 5, ticketsLeft: 5 } as const

describe('saveTicketTiers', () => {
  it('puts the Ticket Tiers to the Event and gives the updated Event page', async () => {
    const request: TicketTiersRequest = { ticketTiers: [{ name: 'VIP', priceCents: 8000, currency: 'USD', quantity: 5 }] }
    const api = respondWith(200, { ...eventPage, ticketTiers: [ticketTier] })

    await expect(saveTicketTiers('http://api', event.id, request, api.fetcher)).resolves.toEqual({ isOk: true, event: { ...eventPage, ticketTiers: [ticketTier] } })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/ticket-tiers`, method: 'PUT', body: request }])
  })

  it('gives the API\'s message when a Ticket Tier already sold more Tickets', async () => {
    const api = respondWith(409, { error: 'quantity_below_sold', message: 'VIP already sold 3 Tickets: its quantity can\'t be below that' })

    await expect(saveTicketTiers('http://api', event.id, { ticketTiers: [] }, api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'VIP already sold 3 Tickets: its quantity can\'t be below that' })
  })
})

describe('checkOutTickets', () => {
  it('posts the Ticket Tier and quantity and gives the Event page with the buyer Going', async () => {
    const bought = { ...eventPage, viewerGuestStatus: 'Going', viewerTicketCount: 2, ticketTiers: [{ ...ticketTier, ticketsLeft: 3 }] }
    const api = respondWith(200, bought)

    await expect(checkOutTickets('http://api', event.id, { ticketTierId: ticketTier.id, quantity: 2 }, api.fetcher)).resolves.toEqual({ isOk: true, event: bought })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/tickets`, method: 'POST', body: { ticketTierId: ticketTier.id, quantity: 2 } }])
  })

  it('gives the API\'s message when the Ticket Tier is sold out', async () => {
    const api = respondWith(409, { error: 'sold_out', message: 'This Ticket Tier is sold out' })

    await expect(checkOutTickets('http://api', event.id, { ticketTierId: ticketTier.id, quantity: 1 }, api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'This Ticket Tier is sold out' })
  })
})

describe('saveLinkedCommunity', () => {
  const communityId = '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

  it('links the Event to the Community and gives the updated Event page', async () => {
    const linkedCommunity = { id: communityId, name: 'Brooklyn Runners' }
    const api = respondWith(200, { ...eventPage, linkedCommunity })

    await expect(saveLinkedCommunity('http://api', event.id, communityId, api.fetcher)).resolves.toEqual({ isOk: true, event: { ...eventPage, linkedCommunity } })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/linked-community`, method: 'PUT', body: { communityId } }])
  })

  it('unlinks the Event', async () => {
    const api = respondWith(200, eventPage)

    await expect(saveLinkedCommunity('http://api', event.id, null, api.fetcher)).resolves.toEqual({ isOk: true, event: eventPage })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/linked-community`, method: 'PUT', body: { communityId: null } }])
  })

  it('gives the API\'s message when the viewer is not the Community\'s Owner or an Admin', async () => {
    const api = respondWith(403, { error: 'not_a_community_admin', message: 'Only the Community\'s Owner and Admins can link Events to it' })

    await expect(saveLinkedCommunity('http://api', event.id, communityId, api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'Only the Community\'s Owner and Admins can link Events to it' })
  })
})

describe('saveDisplayAndPrivacy', () => {
  it('puts the Visibility, Guest List Display and hidden address to the Event and gives the updated Event page', async () => {
    const displayAndPrivacy = { visibility: 'Public', guestListDisplay: 'Going only', isAddressHiddenUntilGoing: true } as const
    const api = respondWith(200, { ...eventPage, ...displayAndPrivacy })

    await expect(saveDisplayAndPrivacy('http://api', event.id, displayAndPrivacy, api.fetcher))
      .resolves.toEqual({ isOk: true, event: { ...eventPage, ...displayAndPrivacy } })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/display-and-privacy`, method: 'PUT', body: displayAndPrivacy }])
  })

  it('gives the API\'s message when the viewer is not a Host', async () => {
    const api = respondWith(403, { error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })

    await expect(saveDisplayAndPrivacy('http://api', event.id, { visibility: 'Private', guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: false }, api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'Only the Event\'s Hosts can do this' })
  })
})

describe('fetchGuestList', () => {
  it('gets the Event\'s Guests the viewer may see', async () => {
    const guests = [{ id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'grace', guestStatus: 'Going', plusOnes: 1 }]
    const api = respondWith(200, { guests })

    await expect(fetchGuestList('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: true, guests })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/guests`, method: 'GET', body: undefined }])
  })

  it('says the server is unreachable when the request fails', async () => {
    await expect(fetchGuestList('http://api', event.id, failing)).resolves.toEqual({ isOk: false, message: 'Can\'t reach the server. Try again.' })
  })
})

describe('saveChipIn', () => {
  const chipIn: ChipIn = { requirement: 'Optional', amount: '25.00', currency: 'USD', handles: [{ app: 'Venmo', handle: 'ada' }] }

  it('puts the Chip In to the Event and gives the updated Event page', async () => {
    const api = respondWith(200, { ...eventPage, chipIn })

    await expect(saveChipIn('http://api', event.id, { chipIn }, api.fetcher)).resolves.toEqual({ isOk: true, event: { ...eventPage, chipIn } })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/chip-in`, method: 'PUT', body: { chipIn } }])
  })

  it('gives the API\'s message when the viewer is not a Host', async () => {
    const api = respondWith(403, { error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })

    await expect(saveChipIn('http://api', event.id, { chipIn: null }, api.fetcher)).resolves.toEqual({ isOk: false, message: 'Only the Event\'s Hosts can do this' })
  })
})

describe('setPaidFlag', () => {
  it('puts the viewer\'s Paid Flag and gives the updated Event page', async () => {
    const api = respondWith(200, { ...eventPage, viewerHasPaid: true })

    await expect(setPaidFlag('http://api', event.id, true, api.fetcher)).resolves.toEqual({ isOk: true, event: { ...eventPage, viewerHasPaid: true } })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/chip-in/paid`, method: 'PUT', body: { hasPaid: true } }])
  })
})

describe('fetchPaidGuests', () => {
  it('gives the Guests who say they paid', async () => {
    const guests = [{ id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'grace', paidAt: '2026-12-01T10:00:00.000Z' }]
    const api = respondWith(200, { guests })

    await expect(fetchPaidGuests('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: true, guests })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/chip-in/paid-guests`, method: 'GET', body: undefined }])
  })

  it('says when the server can\'t be reached', async () => {
    await expect(fetchPaidGuests('http://api', event.id, failing)).resolves.toEqual({ isOk: false, message: 'Can\'t reach the server. Try again.' })
  })
})

describe('pickPoster', () => {
  it('puts the Poster as the Event\'s Cover and gives the Event with it', async () => {
    const withPoster = { ...event, cover: { kind: 'Poster', posterId: 'holiday-snowfall' } }
    const api = respondWith(200, withPoster)

    await expect(pickPoster('http://api', event.id, 'holiday-snowfall', api.fetcher)).resolves.toEqual({ isOk: true, event: withPoster })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/cover`, method: 'PUT', body: { posterId: 'holiday-snowfall' } }])
  })
})

describe('uploadCover', () => {
  const withUpload = { ...event, cover: { kind: 'Upload', url: '/covers/0b1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10' } }
  const image = new Blob(['image-bytes'])
  const readFile = (async () => new Response(image)) as unknown as typeof fetch

  /** A fetch that answers `status` with `body` and records each upload's URL, method and Content-Type. */
  function answerUpload(status = 200, body: unknown = withUpload) {
    const uploads: { url: string, method?: string, contentType: string | null }[] = []
    const fetcher = (async (url: string, init: RequestInit = {}) => {
      uploads.push({ url, method: init.method, contentType: new Headers(init.headers).get('content-type') })
      return new Response(JSON.stringify(body), { status })
    }) as typeof fetch
    return { fetcher, uploads }
  }

  it('sends the picked image\'s bytes typed by its media type', async () => {
    const api = answerUpload()

    const result = await uploadCover('http://api', event.id, { uri: 'file:///cover.png', mimeType: 'image/png' }, api.fetcher, readFile)

    expect(result).toEqual({ isOk: true, event: withUpload })
    expect(api.uploads).toEqual([{ url: `http://api/events/${event.id}/cover/upload`, method: 'PUT', contentType: 'image/png' }])
  })

  it('types an image without a media type as JPEG', async () => {
    const api = answerUpload()

    await uploadCover('http://api', event.id, { uri: 'file:///cover' }, api.fetcher, readFile)

    expect(api.uploads[0]?.contentType).toBe('image/jpeg')
  })

  it('gives the API\'s message for an image it does not take', async () => {
    const api = answerUpload(415, { error: 'unsupported_image', message: 'Choose a JPEG, PNG, HEIC or WebP image' })

    await expect(uploadCover('http://api', event.id, { uri: 'file:///cover.gif', mimeType: 'image/gif' }, api.fetcher, readFile))
      .resolves.toEqual({ isOk: false, message: 'Choose a JPEG, PNG, HEIC or WebP image' })
  })
})

const approvalQueue = {
  guests: [{ id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'grace', rsvpGuestStatus: 'Going', pendingSince: '2027-01-10T12:00:00.000Z' }],
}

describe('fetchApprovalQueue', () => {
  it('gets the Event\'s Pending Guests', async () => {
    const api = respondWith(200, approvalQueue)

    await expect(fetchApprovalQueue('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: true, guests: approvalQueue.guests })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/approval-queue`, method: 'GET', body: undefined }])
  })

  it('gives the API\'s message when the viewer is not a Host', async () => {
    const api = respondWith(403, { error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })

    await expect(fetchApprovalQueue('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: false, message: 'Only the Event\'s Hosts can do this' })
  })
})

describe('approveGuest', () => {
  it('posts to the Pending Guest\'s approve route and gives the Pending Guests left', async () => {
    const api = respondWith(200, { guests: [] })
    const guestId = approvalQueue.guests[0]!.id

    await expect(approveGuest('http://api', event.id, guestId, api.fetcher)).resolves.toEqual({ isOk: true, guests: [] })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/guests/${guestId}/approve`, method: 'POST', body: undefined }])
  })
})

describe('declineGuest', () => {
  it('posts to the Pending Guest\'s decline route and gives the Pending Guests left', async () => {
    const api = respondWith(200, { guests: [] })
    const guestId = approvalQueue.guests[0]!.id

    await expect(declineGuest('http://api', event.id, guestId, api.fetcher)).resolves.toEqual({ isOk: true, guests: [] })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/guests/${guestId}/decline`, method: 'POST', body: undefined }])
  })

  it('gives the API\'s message when the Guest is no longer Pending', async () => {
    const api = respondWith(409, { error: 'not_pending', message: 'This Guest isn\'t waiting for approval' })

    await expect(declineGuest('http://api', event.id, approvalQueue.guests[0]!.id, api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'This Guest isn\'t waiting for approval' })
  })
})

const manageHosts = {
  host: event.host,
  cohosts: [{ id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'grace' }],
  guests: [{ id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'linus' }],
  cohostLink: 'partiful-clone://cohost/abc123',
}

describe('fetchManageHosts', () => {
  it('gets the Host, Cohosts, Guests and Cohost Link of the Event', async () => {
    const api = respondWith(200, manageHosts)

    await expect(fetchManageHosts('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: true, manageHosts })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/hosts`, method: 'GET', body: undefined }])
  })

  it('gives the API\'s message when the viewer is not a Host', async () => {
    const api = respondWith(403, { error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })

    await expect(fetchManageHosts('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: false, message: 'Only the Event\'s Hosts can do this' })
  })
})

describe('addCohost', () => {
  it('posts the Guest to make a Cohost and gives the updated Manage Hosts', async () => {
    const api = respondWith(200, manageHosts)

    await expect(addCohost('http://api', event.id, '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', api.fetcher)).resolves.toEqual({ isOk: true, manageHosts })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/cohosts`, method: 'POST', body: { userId: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10' } }])
  })
})

describe('fetchInvitePicker', () => {
  it('gets the viewer\'s Mutuals and Contact Matches who are not yet Guests of the Event', async () => {
    const invitePicker = {
      mutuals: [{ id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'linus' }],
      contactMatches: [{ id: 'af1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'grace' }],
    }
    const api = respondWith(200, invitePicker)

    await expect(fetchInvitePicker('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: true, invitePicker })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/mutuals`, method: 'GET', body: undefined }])
  })

  it('gives the API\'s message when the viewer may not invite Mutuals', async () => {
    const api = respondWith(403, { error: 'cannot_invite_mutuals', message: 'You can\'t invite Mutuals to this Event' })

    await expect(fetchInvitePicker('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: false, message: 'You can\'t invite Mutuals to this Event' })
  })
})

describe('inviteMutuals', () => {
  it('posts the Mutuals and Contact Matches to invite and gives those left to invite', async () => {
    const api = respondWith(200, { mutuals: [], contactMatches: [] })

    await expect(inviteMutuals('http://api', event.id, ['9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'], api.fetcher))
      .resolves.toEqual({ isOk: true, invitePicker: { mutuals: [], contactMatches: [] } })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/invites`, method: 'POST', body: { userIds: ['9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'] } }])
  })
})

describe('matchContacts', () => {
  it('puts the contacts\' phone numbers and gives the Contact Matches', async () => {
    const contactMatches = [{ id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'grace' }]
    const api = respondWith(200, { contactMatches })

    await expect(matchContacts('http://api', ['(212) 555-0102', '+1 212 555 0199'], api.fetcher)).resolves.toEqual({ isOk: true, contactMatches })
    expect(api.requests).toEqual([{ url: 'http://api/me/contact-matches', method: 'PUT', body: { phoneNumbers: ['(212) 555-0102', '+1 212 555 0199'] } }])
  })

  it('gives a message when the API is unreachable', async () => {
    await expect(matchContacts('http://api', [], failing)).resolves.toMatchObject({ isOk: false })
  })
})

describe('removeCohost', () => {
  it('deletes the Cohost and gives the updated Manage Hosts', async () => {
    const api = respondWith(200, { ...manageHosts, cohosts: [] })

    await expect(removeCohost('http://api', event.id, '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', api.fetcher))
      .resolves.toEqual({ isOk: true, manageHosts: { ...manageHosts, cohosts: [] } })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/cohosts/8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10`, method: 'DELETE', body: undefined }])
  })

  it('gives the API\'s message for the Host', async () => {
    const api = respondWith(403, { error: 'cannot_remove_host', message: 'Nobody can remove the Event\'s Host' })

    await expect(removeCohost('http://api', event.id, event.host.id, api.fetcher)).resolves.toEqual({ isOk: false, message: 'Nobody can remove the Event\'s Host' })
  })
})

describe('setCohostLink', () => {
  it('puts whether Add Cohost Via Link is on and gives the updated Manage Hosts', async () => {
    const api = respondWith(200, manageHosts)

    await expect(setCohostLink('http://api', event.id, true, api.fetcher)).resolves.toEqual({ isOk: true, manageHosts })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/cohost-link`, method: 'PUT', body: { isEnabled: true } }])
  })
})

describe('openCohostLink', () => {
  it('posts the Cohost Link\'s token and gives the Event the User now cohosts', async () => {
    const api = respondWith(200, { ...event, viewerRole: 'Cohost' })

    await expect(openCohostLink('http://api', 'abc123', api.fetcher)).resolves.toEqual({ isOk: true, event: { ...event, viewerRole: 'Cohost' } })
    expect(api.requests).toEqual([{ url: 'http://api/cohost-links/abc123/open', method: 'POST', body: undefined }])
  })

  it('gives the API\'s message for a Cohost Link that no longer works', async () => {
    const api = respondWith(404, { error: 'cohost_link_not_found', message: 'This Cohost Link no longer works' })

    await expect(openCohostLink('http://api', 'abc123', api.fetcher)).resolves.toEqual({ isOk: false, message: 'This Cohost Link no longer works' })
  })
})

const allergies: Question = { id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', kind: 'Short Answer', prompt: 'Any allergies?', isRequired: true, choices: [] }

const questionnaire = { isEnabled: true, questions: [allergies] }

describe('saveQuestionnaire', () => {
  it('puts the Questionnaire to the Event and gives the updated Event page', async () => {
    const api = respondWith(200, { ...eventPage, questionnaire })

    await expect(saveQuestionnaire('http://api', event.id, questionnaire, api.fetcher)).resolves.toEqual({ isOk: true, event: { ...eventPage, questionnaire } })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/questionnaire`, method: 'PUT', body: questionnaire }])
  })
})

describe('rsvp with answers', () => {
  it('posts the Guest\'s answers to the Questionnaire with their RSVP', async () => {
    const answers = [{ questionId: allergies.id, answer: 'Peanuts' }]
    const api = respondWith(200, { ...eventPage, questionnaire, viewerGuestStatus: 'Going', viewerAnswers: answers })

    await rsvp('http://api', event.id, { guestStatus: 'Going', plusOnes: 0, answers }, api.fetcher)

    expect(api.requests[0]?.body).toEqual({ guestStatus: 'Going', plusOnes: 0, answers })
  })

  it('gives the API\'s message when a required question is unanswered', async () => {
    const api = respondWith(400, { error: 'questionnaire_incomplete', message: 'Answer every required question' })

    await expect(rsvp('http://api', event.id, { guestStatus: 'Going', answers: [] }, api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'Answer every required question' })
  })
})

const responses = {
  questions: questionnaire.questions,
  responses: [{ guest: { id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'grace' }, guestStatus: 'Going', answers: [{ questionId: allergies.id, answer: 'None' }] }],
}

describe('fetchQuestionnaireResponses', () => {
  it('gets each Guest\'s answers to the Event\'s Questionnaire', async () => {
    const api = respondWith(200, responses)

    await expect(fetchQuestionnaireResponses('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: true, ...responses })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/questionnaire-responses`, method: 'GET', body: undefined }])
  })

  it('gives the API\'s message when the viewer is not a Host', async () => {
    const api = respondWith(403, { error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })

    await expect(fetchQuestionnaireResponses('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: false, message: 'Only the Event\'s Hosts can do this' })
  })
})

describe('exportQuestionnaireResponses', () => {
  it('gets the responses as CSV', async () => {
    const csv = 'Guest,Guest Status,Any allergies?\r\ngrace,Going,None\r\n'
    const requests: string[] = []
    const fetcher = (async (url: string) => {
      requests.push(url)
      return new Response(csv, { status: 200, headers: { 'content-type': 'text/csv; charset=utf-8' } })
    }) as typeof fetch

    await expect(exportQuestionnaireResponses('http://api', event.id, fetcher)).resolves.toEqual({ isOk: true, csv })
    expect(requests).toEqual([`http://api/events/${event.id}/questionnaire-responses.csv`])
  })

  it('gives the API\'s message when the viewer is not a Host', async () => {
    const api = respondWith(403, { error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })

    await expect(exportQuestionnaireResponses('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: false, message: 'Only the Event\'s Hosts can do this' })
  })

  it('says the server can\'t be reached when the request fails', async () => {
    await expect(exportQuestionnaireResponses('http://api', event.id, failing)).resolves.toEqual({ isOk: false, message: 'Can\'t reach the server. Try again.' })
  })
})

const autoReminders = {
  rsvpReminder: { isEnabled: true, daysBefore: 2, sentAt: '2027-01-14T00:00:00.000Z' },
  startReminder: { isEnabled: false, hoursBefore: 3, sentAt: null },
}

describe('fetchAutoReminders', () => {
  it('gets the Event\'s Auto-Reminders', async () => {
    const api = respondWith(200, autoReminders)

    await expect(fetchAutoReminders('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: true, autoReminders })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/auto-reminders`, method: 'GET', body: undefined }])
  })

  it('gives the API\'s message when the viewer is not a Host', async () => {
    const api = respondWith(403, { error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })

    await expect(fetchAutoReminders('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: false, message: 'Only the Event\'s Hosts can do this' })
  })
})

describe('saveAutoReminders', () => {
  it('puts the Auto-Reminders and gives them back with when each was sent', async () => {
    const api = respondWith(200, autoReminders)
    const request = { rsvpReminder: { isEnabled: true, daysBefore: 2 }, startReminder: { isEnabled: false, hoursBefore: 3 } }

    await expect(saveAutoReminders('http://api', event.id, request, api.fetcher)).resolves.toEqual({ isOk: true, autoReminders })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/auto-reminders`, method: 'PUT', body: request }])
  })
})
