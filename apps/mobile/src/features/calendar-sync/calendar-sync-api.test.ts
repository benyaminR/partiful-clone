import type { SignedInFetch } from '@/features/auth/signed-in-fetch'
import { calendarSubscriptionUrl, calendarSyncFeedUrl, readCalendarSync, regenerateCalendarSync } from './calendar-sync-api'

const feedPath = '/calendar-sync/k3y-T0ken_x/calendar.ics'

interface SentRequest { path: string, method?: string }

function fakeApi(status: number, answer: unknown) {
  const sent: SentRequest[] = []
  const signedInFetch: SignedInFetch = async (path, init = {}) => {
    sent.push({ path, method: init.method })
    return new Response(JSON.stringify(answer), { status })
  }
  return { sent, signedInFetch }
}

const failing: SignedInFetch = async () => { throw new TypeError('Network request failed') }

describe('readCalendarSync', () => {
  it('gives the path of the signed-in User\'s Calendar Sync Feed', async () => {
    const { sent, signedInFetch } = fakeApi(200, { feedPath })

    await expect(readCalendarSync(signedInFetch)).resolves.toEqual({ isLoaded: true, calendarSync: { feedPath } })
    expect(sent).toEqual([{ path: '/me/calendar-sync', method: undefined }])
  })

  it('says the server is unreachable on a network error', async () => {
    await expect(readCalendarSync(failing)).resolves.toEqual({ isLoaded: false, message: 'Can\'t reach the server. Try again.' })
  })

  it('shows the API\'s message when it refuses', async () => {
    const { signedInFetch } = fakeApi(401, { error: 'unauthenticated', message: 'Log in to continue' })

    await expect(readCalendarSync(signedInFetch)).resolves.toEqual({ isLoaded: false, message: 'Log in to continue' })
  })
})

describe('regenerateCalendarSync', () => {
  it('asks the API for a new Calendar Sync Feed path', async () => {
    const { sent, signedInFetch } = fakeApi(200, { feedPath })

    await expect(regenerateCalendarSync(signedInFetch)).resolves.toEqual({ isLoaded: true, calendarSync: { feedPath } })
    expect(sent).toEqual([{ path: '/me/calendar-sync/regenerate', method: 'POST' }])
  })

  it('says something went wrong on an unexpected answer', async () => {
    const { signedInFetch } = fakeApi(200, { nope: true })

    await expect(regenerateCalendarSync(signedInFetch)).resolves.toEqual({ isLoaded: false, message: 'Something went wrong. Try again.' })
  })
})

describe('calendarSyncFeedUrl', () => {
  it('is the Calendar Sync Feed on the API', () => {
    expect(calendarSyncFeedUrl('http://localhost:4000', feedPath)).toBe('http://localhost:4000/calendar-sync/k3y-T0ken_x/calendar.ics')
  })
})

describe('calendarSubscriptionUrl', () => {
  it('is the feed URL with the webcal scheme, which opens the device\'s calendar app to subscribe', () => {
    expect(calendarSubscriptionUrl('http://localhost:4000/calendar-sync/k3y-T0ken_x/calendar.ics')).toBe('webcal://localhost:4000/calendar-sync/k3y-T0ken_x/calendar.ics')
    expect(calendarSubscriptionUrl('https://api.example.com/calendar-sync/k3y-T0ken_x/calendar.ics')).toBe('webcal://api.example.com/calendar-sync/k3y-T0ken_x/calendar.ics')
  })
})
