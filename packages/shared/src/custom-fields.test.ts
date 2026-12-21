import { describe, expect, it } from 'vitest'
import { CUSTOM_FIELD_ICONS, QUICK_CHIPS, customFieldSchema, eventSectionSchema } from './custom-fields.ts'
import { createEventRequestSchema, updateEventRequestSchema } from './events.ts'

const valid = {
  title: 'Ada\'s birthday',
  startsAt: '2027-01-15T19:00:00-05:00',
  timezone: 'America/New_York',
}

describe('QUICK_CHIPS', () => {
  it('offers + Link, + Playlist, + Registry, + Dress code and + Food situation', () => {
    expect(QUICK_CHIPS.map((quickChip) => quickChip.label)).toEqual(['Link', 'Playlist', 'Registry', 'Dress code', 'Food situation'])
  })

  it('makes each Quick Chip a preset Custom Field the editor can send', () => {
    for (const quickChip of QUICK_CHIPS) {
      expect(customFieldSchema.parse(quickChip)).toEqual({ label: quickChip.label, icon: quickChip.icon })
    }
  })
})

describe('customFieldSchema', () => {
  it('accepts a label, an icon from the icon picker and an optional URL', () => {
    expect(customFieldSchema.parse({ label: ' Spotify playlist ', icon: 'music', url: 'https://open.spotify.com/playlist/1' }))
      .toEqual({ label: 'Spotify playlist', icon: 'music', url: 'https://open.spotify.com/playlist/1' })
  })

  it('leaves out a blank URL', () => {
    expect(customFieldSchema.parse({ label: 'Cocktail attire', icon: 'shirt', url: ' ' })).toEqual({ label: 'Cocktail attire', icon: 'shirt' })
  })

  it('rejects a Custom Field without a label', () => {
    expect(customFieldSchema.safeParse({ label: ' ', icon: 'link' }).error?.issues[0]?.message).toBe('Give your custom field some text')
  })

  it('rejects an icon the icon picker does not offer', () => {
    expect(CUSTOM_FIELD_ICONS).toContain('link')
    expect(customFieldSchema.safeParse({ label: 'Parking', icon: 'rocket-ship' }).error?.issues[0]?.message).toBe('Pick one of the icons')
  })

  it('rejects a URL that is not a web link', () => {
    expect(customFieldSchema.safeParse({ label: 'Registry', icon: 'gift', url: 'not a link' }).error?.issues[0]?.message)
      .toBe('Enter a link that starts with http:// or https://')
    expect(customFieldSchema.safeParse({ label: 'Registry', icon: 'gift', url: 'javascript:alert(1)' }).success).toBe(false)
  })
})

describe('eventSectionSchema', () => {
  it('accepts a titled text section', () => {
    expect(eventSectionSchema.parse({ title: ' Schedule ', body: '7pm drinks\n8pm dinner' })).toEqual({ title: 'Schedule', body: '7pm drinks\n8pm dinner' })
  })

  it('rejects a section without a title', () => {
    expect(eventSectionSchema.safeParse({ title: '', body: 'Bring snacks' }).error?.issues[0]?.message).toBe('Give your section a title')
  })
})

describe('Custom Fields and Event Sections on an Event', () => {
  it('gives a new Event no Custom Fields and no Event Sections when the Host adds none', () => {
    expect(createEventRequestSchema.parse(valid)).toMatchObject({ customFields: [], sections: [] })
  })

  it('keeps the Custom Fields and Event Sections in the order the Host put them', () => {
    const parsed = updateEventRequestSchema.parse({
      ...valid,
      customFields: [{ label: 'Black tie', icon: 'shirt' }, { label: 'Our registry', icon: 'gift', url: 'https://example.com/registry' }],
      sections: [{ title: 'Parking', body: 'Street only' }, { title: 'Schedule', body: '7pm doors' }],
    })
    expect(parsed.customFields.map((field) => field.label)).toEqual(['Black tie', 'Our registry'])
    expect(parsed.sections.map((section) => section.title)).toEqual(['Parking', 'Schedule'])
  })
})
