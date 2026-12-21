import { describe, expect, it } from 'vitest'
import { gifIdSchema, gifPickerSchema, gifSearchQuerySchema, gifSearchResponseSchema, giphyGifUrl } from './gifs.ts'

const gif = {
  id: 'l0MYt5jPR6QX5pnqM',
  url: 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif',
  previewUrl: 'https://media2.giphy.com/media/l0MYt5jPR6QX5pnqM/200.gif',
  width: 356,
  height: 200,
}

describe('gifSearchQuerySchema', () => {
  it('accepts a search, trimmed', () => {
    expect(gifSearchQuerySchema.parse({ query: '  party  ' })).toEqual({ query: 'party' })
  })

  it('takes no search as a request for trending GIFs', () => {
    expect(gifSearchQuerySchema.parse({})).toEqual({ query: '' })
  })

  it('rejects a search longer than 50 characters', () => {
    expect(gifSearchQuerySchema.safeParse({ query: 'a'.repeat(51) }).success).toBe(false)
  })
})

describe('gifSearchResponseSchema', () => {
  it('accepts GIFs with their image and preview URLs and size', () => {
    expect(gifSearchResponseSchema.parse({ gifs: [gif] })).toEqual({ gifs: [gif] })
  })
})

describe('gifPickerSchema', () => {
  it('says whether the GIF picker is shown', () => {
    expect(gifPickerSchema.parse({ isAvailable: false })).toEqual({ isAvailable: false })
  })
})

describe('gifIdSchema', () => {
  it('accepts a Giphy id', () => {
    expect(gifIdSchema.safeParse('l0MYt5jPR6QX5pnqM').success).toBe(true)
  })

  it('rejects anything that is not a Giphy id', () => {
    for (const id of ['', '../secret', 'https://example.com/a.gif', 'a'.repeat(65)]) expect(gifIdSchema.safeParse(id).success).toBe(false)
  })
})

describe('giphyGifUrl', () => {
  it('is the GIF\'s image on Giphy\'s media server', () => {
    expect(giphyGifUrl('l0MYt5jPR6QX5pnqM')).toBe('https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif')
  })
})
