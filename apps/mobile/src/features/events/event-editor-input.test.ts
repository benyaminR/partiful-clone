import { pickLocationSuggestion, readEventEditorInput, readEventEditorTime, toEventEditorInput, typeLocation, type EventEditorInput } from './event-editor-input'

const filled: EventEditorInput = {
  title: 'Ada\'s birthday',
  startDate: '2027-01-15',
  startTime: '19:00',
  endDate: '',
  endTime: '',
  timezone: 'America/New_York',
  locationText: 'Ada\'s place, Brooklyn',
  locationCoordinates: null,
  locationCity: null,
  description: 'Bring snacks',
  titleFont: 'Classic',
  theme: 'Midnight',
  effect: 'None',
  capacity: '',
  waitlistEnabled: false,
  plusOneLimit: 0,
  customFields: [],
  sections: [],
  requiresGuestApproval: false,
}

describe('readEventEditorInput', () => {
  it('turns the editor\'s date and time in the Event timezone into a UTC start', () => {
    expect(readEventEditorInput(filled)).toEqual({
      isValid: true,
      request: {
        title: 'Ada\'s birthday',
        startsAt: '2027-01-16T00:00:00.000Z',
        timezone: 'America/New_York',
        locationText: 'Ada\'s place, Brooklyn',
        description: 'Bring snacks',
        titleFont: 'Classic',
        theme: 'Midnight',
        effect: 'None',
        capacity: null,
        waitlistEnabled: false,
        plusOneLimit: 0,
        customFields: [],
        sections: [],
        requiresGuestApproval: false,
      },
    })
  })

  it('sends the Capacity, Waitlist and Plus One limit the Host set', () => {
    const reading = readEventEditorInput({ ...filled, capacity: ' 20 ', waitlistEnabled: true, plusOneLimit: 2 })
    expect(reading.isValid && reading.request).toMatchObject({ capacity: 20, waitlistEnabled: true, plusOneLimit: 2 })
  })

  it('sends Unlimited Capacity when the Capacity is blank', () => {
    const reading = readEventEditorInput({ ...filled, capacity: '  ' })
    expect(reading.isValid && reading.request.capacity).toBeNull()
  })

  it.each(['0', 'lots', '2.5', '-4'])('asks for a Capacity it can read instead of %j', (capacity) => {
    expect(readEventEditorInput({ ...filled, capacity })).toEqual({ isValid: false, message: 'Capacity must be at least 1, or Unlimited' })
  })

  it('sends the Host\'s choice to require Guest Approval', () => {
    const reading = readEventEditorInput({ ...filled, requiresGuestApproval: true })
    expect(reading.isValid && reading.request.requiresGuestApproval).toBe(true)
  })

  it('sends the Title Font, Theme and Effect the Host picked', () => {
    const reading = readEventEditorInput({ ...filled, titleFont: 'Literary', theme: 'Waves', effect: 'Stars' })
    expect(reading.isValid && reading.request).toMatchObject({ titleFont: 'Literary', theme: 'Waves', effect: 'Stars' })
  })

  it('uses the zone\'s summer offset in summer', () => {
    const reading = readEventEditorInput({ ...filled, startDate: '2027-07-04', startTime: '20:30' })
    expect(reading.isValid && reading.request.startsAt).toBe('2027-07-05T00:30:00.000Z')
  })

  it('adds an optional end, defaulting its date to the start date', () => {
    const reading = readEventEditorInput({ ...filled, endTime: '23:30' })
    expect(reading.isValid && reading.request.endsAt).toBe('2027-01-16T04:30:00.000Z')
  })

  it('adds an end on another date', () => {
    const reading = readEventEditorInput({ ...filled, endDate: '2027-01-16', endTime: '02:00' })
    expect(reading.isValid && reading.request.endsAt).toBe('2027-01-16T07:00:00.000Z')
  })

  it('leaves out a blank location and description', () => {
    const reading = readEventEditorInput({ ...filled, locationText: ' ', description: '' })
    expect(reading).toEqual({
      isValid: true,
      request: {
        title: 'Ada\'s birthday', startsAt: '2027-01-16T00:00:00.000Z', timezone: 'America/New_York', titleFont: 'Classic', theme: 'Midnight', effect: 'None',
        capacity: null, waitlistEnabled: false, plusOneLimit: 0, customFields: [], sections: [],
        requiresGuestApproval: false,
      },
    })
  })

  it('asks for a title', () => {
    expect(readEventEditorInput({ ...filled, title: '' })).toEqual({ isValid: false, message: 'Give your Event a title' })
  })

  it('asks for a start date and time it can read', () => {
    expect(readEventEditorInput({ ...filled, startDate: '15/01/2027' })).toEqual({ isValid: false, message: 'Enter the start date as YYYY-MM-DD' })
    expect(readEventEditorInput({ ...filled, startTime: '7pm' })).toEqual({ isValid: false, message: 'Enter the start time as HH:MM (24-hour)' })
    expect(readEventEditorInput({ ...filled, startDate: '2027-02-30' })).toEqual({ isValid: false, message: 'Enter the start date as YYYY-MM-DD' })
  })

  it('rejects an end before the start', () => {
    expect(readEventEditorInput({ ...filled, endTime: '18:00' })).toEqual({ isValid: false, message: 'The end must be after the start' })
  })
})

describe('toEventEditorInput', () => {
  const event: Parameters<typeof toEventEditorInput>[0] = {
    title: 'Ada\'s birthday',
    startsAt: '2027-01-16T00:00:00.000Z',
    endsAt: '2027-01-16T04:30:00.000Z',
    timezone: 'America/New_York',
    locationText: 'Ada\'s place, Brooklyn',
    locationCoordinates: null,
    locationCity: null,
    description: 'Bring snacks',
    titleFont: 'Fancy',
    theme: 'Sunset',
    effect: 'Hearts',
    capacity: 40,
    waitlistEnabled: true,
    plusOneLimit: 1,
    customFields: [],
    sections: [],
    requiresGuestApproval: true,
  } as const

  it('fills the editor with the Event\'s details, its times in the Event timezone', () => {
    expect(toEventEditorInput(event)).toEqual({
      title: 'Ada\'s birthday',
      startDate: '2027-01-15',
      startTime: '19:00',
      endDate: '',
      endTime: '23:30',
      timezone: 'America/New_York',
      locationText: 'Ada\'s place, Brooklyn',
      locationCoordinates: null,
      locationCity: null,
      description: 'Bring snacks',
      titleFont: 'Fancy',
      theme: 'Sunset',
      effect: 'Hearts',
      capacity: '40',
      waitlistEnabled: true,
      plusOneLimit: 1,
      customFields: [],
      sections: [],
      requiresGuestApproval: true,
    })
  })

  it('leaves the Capacity blank when it is Unlimited', () => {
    expect(toEventEditorInput({ ...event, capacity: null }).capacity).toBe('')
  })

  it('fills the end date when the Event ends on another day', () => {
    expect(toEventEditorInput({ ...event, endsAt: '2027-01-16T07:00:00.000Z' })).toMatchObject({ endDate: '2027-01-16', endTime: '02:00' })
  })

  it('leaves the end, location and description blank when the Event has none', () => {
    expect(toEventEditorInput({ ...event, endsAt: null, locationText: null, description: null }))
      .toMatchObject({ endDate: '', endTime: '', locationText: '', description: '' })
  })

  it('gives back the same request when saved unchanged', () => {
    const { locationCoordinates: _, locationCity: __, ...request } = event
    const reading = readEventEditorInput(toEventEditorInput(event))
    expect(reading).toEqual({ isValid: true, request })
  })

  it('keeps the coordinates of the Event\'s picked location, and sends them back unchanged', () => {
    const located = { ...event, locationText: 'Prospect Park, Brooklyn', locationCoordinates: { latitude: 40.6602, longitude: -73.969 } }
    const input = toEventEditorInput(located)
    expect(input.locationCoordinates).toEqual({ latitude: 40.6602, longitude: -73.969 })
    const reading = readEventEditorInput(input)
    expect(reading.isValid && reading.request.locationCoordinates).toEqual({ latitude: 40.6602, longitude: -73.969 })
  })

  it('keeps the city of the Event\'s picked location, and sends it back unchanged', () => {
    const located = { ...event, locationText: 'Prospect Park, Brooklyn', locationCity: 'City of New York' }
    const reading = readEventEditorInput(toEventEditorInput(located))
    expect(reading.isValid && reading.request.locationCity).toBe('City of New York')
  })
})

describe('readEventEditorTime', () => {
  it('reads the start and end as UTC instants without needing a title, so the live preview can show them', () => {
    const untitled: EventEditorInput = { ...filled, title: '', endTime: '23:30' }
    expect(readEventEditorTime(untitled)).toEqual({
      isValid: true,
      request: { startsAt: '2027-01-16T00:00:00.000Z', endsAt: '2027-01-16T04:30:00.000Z', timezone: 'America/New_York' },
    })
  })

  it('reads no end when the end time is blank', () => {
    expect(readEventEditorTime(filled)).toMatchObject({ isValid: true, request: { endsAt: null } })
  })

  it('says what to fix when the start date is not filled in yet', () => {
    expect(readEventEditorTime({ ...filled, startDate: '' })).toEqual({ isValid: false, message: 'Enter the start date as YYYY-MM-DD' })
  })
})

describe('location', () => {
  const prospectPark = { label: 'Prospect Park, Brooklyn, New York, United States', latitude: 40.6602, longitude: -73.969, city: 'City of New York' }

  it('sends the label, coordinates and city of a picked Location Suggestion', () => {
    const reading = readEventEditorInput(pickLocationSuggestion(filled, prospectPark))
    expect(reading.isValid && reading.request).toMatchObject({
      locationText: 'Prospect Park, Brooklyn, New York, United States',
      locationCoordinates: { latitude: 40.6602, longitude: -73.969 },
      locationCity: 'City of New York',
    })
  })

  it('sends a free-text location without coordinates', () => {
    const reading = readEventEditorInput(typeLocation(filled, 'The big oak tree'))
    expect(reading.isValid && reading.request.locationText).toBe('The big oak tree')
    expect(reading.isValid && 'locationCoordinates' in reading.request).toBe(false)
  })

  it('drops the picked coordinates once the Host types over the location', () => {
    const typedOver = typeLocation(pickLocationSuggestion(filled, prospectPark), 'Prospect Park, by the lake')
    expect(typedOver).toMatchObject({ locationText: 'Prospect Park, by the lake', locationCoordinates: null, locationCity: null })
  })
})
