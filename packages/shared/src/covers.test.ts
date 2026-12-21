import { describe, expect, it } from 'vitest'
import { POSTERS, POSTER_CATEGORIES, choosePosterRequestSchema, coverSchema } from './covers.ts'

describe('the Poster library', () => {
  it('has about 40 Posters', () => {
    expect(POSTERS.length).toBeGreaterThanOrEqual(36)
    expect(POSTERS.length).toBeLessThanOrEqual(44)
  })

  it('opens with the Trending, Birthday, Thanksgiving and Holiday category tabs', () => {
    expect(POSTER_CATEGORIES.slice(0, 4)).toEqual(['Trending', 'Birthday', 'Thanksgiving', 'Holiday'])
  })

  it('has Posters in every category', () => {
    for (const category of POSTER_CATEGORIES) {
      expect(POSTERS.some((poster) => poster.categories.includes(category))).toBe(true)
    }
  })

  it('gives each Poster its own id', () => {
    expect(new Set(POSTERS.map((poster) => poster.id)).size).toBe(POSTERS.length)
  })
})

describe('choosePosterRequestSchema', () => {
  it('accepts a Poster from the library', () => {
    expect(choosePosterRequestSchema.parse({ posterId: 'birthday-balloons' })).toEqual({ posterId: 'birthday-balloons' })
  })

  it('rejects a Poster that is not in the library', () => {
    expect(choosePosterRequestSchema.safeParse({ posterId: 'partiful-original' }).error?.issues[0]?.message).toBe('Pick a Poster from the library')
  })
})

describe('coverSchema', () => {
  it('describes a Poster Cover', () => {
    expect(coverSchema.parse({ kind: 'Poster', posterId: 'birthday-balloons' })).toEqual({ kind: 'Poster', posterId: 'birthday-balloons' })
  })

  it('describes an uploaded Cover by the URL it is served at', () => {
    const cover = { kind: 'Upload', url: '/covers/0b1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10' }
    expect(coverSchema.parse(cover)).toEqual(cover)
  })

  it('rejects an unknown kind of Cover', () => {
    expect(coverSchema.safeParse({ kind: 'Gif', url: 'https://example.com/party.gif' }).success).toBe(false)
  })
})
