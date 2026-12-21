import { QUICK_CHIPS } from '@partiful-clone/shared'
import { addQuickChip, moveItem } from './custom-fields-input'
import { readEventEditorInput, toEventEditorInput, type EventEditorInput } from './event-editor-input'

const filled: EventEditorInput = {
  title: 'Ada & Grace\'s wedding',
  startDate: '2027-06-12',
  startTime: '16:00',
  endDate: '',
  endTime: '',
  timezone: 'America/New_York',
  locationText: '',
  locationCoordinates: null,
  locationCity: null,
  description: '',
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

describe('addQuickChip', () => {
  it('adds the Quick Chip\'s preset Custom Field, with its text and icon and no URL, after the others', () => {
    const dressCode = QUICK_CHIPS.find((quickChip) => quickChip.label === 'Dress code')!
    const customFields = addQuickChip([{ label: 'Our playlist', icon: 'music', url: 'https://example.com/mix' }], dressCode)
    expect(customFields).toEqual([
      { label: 'Our playlist', icon: 'music', url: 'https://example.com/mix' },
      { label: 'Dress code', icon: 'shirt', url: '' },
    ])
  })
})

describe('moveItem', () => {
  const sections = [{ title: 'Schedule', body: '' }, { title: 'Parking', body: '' }, { title: 'FAQ', body: '' }]

  it('moves an item up', () => {
    expect(moveItem(sections, 2, -1).map((section) => section.title)).toEqual(['Schedule', 'FAQ', 'Parking'])
  })

  it('moves an item down', () => {
    expect(moveItem(sections, 0, 1).map((section) => section.title)).toEqual(['Parking', 'Schedule', 'FAQ'])
  })

  it('leaves the order alone when the item is already first or last', () => {
    expect(moveItem(sections, 0, -1)).toEqual(sections)
    expect(moveItem(sections, 2, 1)).toEqual(sections)
  })
})

describe('Custom Fields and Event Sections in the Event editor', () => {
  it('sends the Custom Fields and Event Sections in their order, leaving out a blank URL', () => {
    const reading = readEventEditorInput({
      ...filled,
      customFields: [{ label: 'Black tie', icon: 'shirt', url: '' }, { label: 'Our registry', icon: 'gift', url: 'https://example.com/registry' }],
      sections: [{ title: 'Schedule', body: '4pm ceremony' }, { title: 'Parking', body: 'Street only' }],
    })
    expect(reading.isValid && reading.request).toMatchObject({
      customFields: [{ label: 'Black tie', icon: 'shirt' }, { label: 'Our registry', icon: 'gift', url: 'https://example.com/registry' }],
      sections: [{ title: 'Schedule', body: '4pm ceremony' }, { title: 'Parking', body: 'Street only' }],
    })
  })

  it('says what to fix in a Custom Field or an Event Section', () => {
    expect(readEventEditorInput({ ...filled, customFields: [{ label: '', icon: 'link', url: '' }] }))
      .toEqual({ isValid: false, message: 'Give your custom field some text' })
    expect(readEventEditorInput({ ...filled, customFields: [{ label: 'Registry', icon: 'gift', url: 'registry' }] }))
      .toEqual({ isValid: false, message: 'Enter a link that starts with http:// or https://' })
    expect(readEventEditorInput({ ...filled, sections: [{ title: '', body: 'Street only' }] }))
      .toEqual({ isValid: false, message: 'Give your section a title' })
  })

  it('fills the editor with the Event\'s Custom Fields and Event Sections, a missing URL blank', () => {
    const event: Parameters<typeof toEventEditorInput>[0] = {
      title: 'Ada & Grace\'s wedding',
      startsAt: '2027-06-12T20:00:00.000Z',
      endsAt: null,
      timezone: 'America/New_York',
      locationText: null,
      locationCoordinates: null,
      locationCity: null,
      description: null,
      titleFont: 'Classic',
      theme: 'Midnight',
      effect: 'None',
      capacity: null,
      waitlistEnabled: false,
      plusOneLimit: 0,
      customFields: [{ label: 'Black tie', icon: 'shirt', url: null }, { label: 'Our playlist', icon: 'music', url: 'https://example.com/mix' }],
      sections: [{ title: 'Schedule', body: '4pm ceremony' }],
      requiresGuestApproval: false,
    }

    expect(toEventEditorInput(event)).toMatchObject({
      customFields: [{ label: 'Black tie', icon: 'shirt', url: '' }, { label: 'Our playlist', icon: 'music', url: 'https://example.com/mix' }],
      sections: [{ title: 'Schedule', body: '4pm ceremony' }],
    })
  })
})
