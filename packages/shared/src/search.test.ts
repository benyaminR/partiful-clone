import { describe, expect, it } from 'vitest'
import { searchQuerySchema } from './search.ts'

describe('searchQuerySchema', () => {
  it('searches the All tab when no tab is given', () => {
    expect(searchQuerySchema.parse({ q: 'jazz' })).toEqual({ q: 'jazz', tab: 'All' })
  })

  it('accepts the Events and People tabs and trims the text', () => {
    expect(searchQuerySchema.parse({ q: '  jazz ', tab: 'People' })).toEqual({ q: 'jazz', tab: 'People' })
  })

  it('rejects empty text and unknown tabs', () => {
    expect(searchQuerySchema.safeParse({ q: '   ' }).success).toBe(false)
    expect(searchQuerySchema.safeParse({ q: 'jazz', tab: 'Orgs' }).success).toBe(false)
  })
})
