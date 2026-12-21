import { describe, expect, it } from 'vitest'
import { cardLink, cardSchema, cardsSchema, createCardRequestSchema } from './cards.ts'

describe('cardLink', () => {
  it('is the custom-scheme deep link to the Card', () => {
    expect(cardLink('7d3c1a52-6f0e-4d7b-9a51-1c2e3f4a5b6c')).toBe('partiful-clone://card/7d3c1a52-6f0e-4d7b-9a51-1c2e3f4a5b6c')
  })
})

describe('createCardRequestSchema', () => {
  it('gives a new Card the default Theme and no Effect', () => {
    expect(createCardRequestSchema.parse({ title: 'Happy birthday!', message: 'Have a great one' }))
      .toEqual({ title: 'Happy birthday!', message: 'Have a great one', theme: 'Midnight', effect: 'None' })
  })

  it('keeps the picked Theme and Effect', () => {
    expect(createCardRequestSchema.parse({ title: 'Thank you', message: '', theme: 'Sunset', effect: 'Confetti' }))
      .toEqual({ title: 'Thank you', message: '', theme: 'Sunset', effect: 'Confetti' })
  })

  it('rejects a Card without a title', () => {
    const parsed = createCardRequestSchema.safeParse({ title: '   ', message: 'Hi' })
    expect(parsed.error?.issues[0]?.message).toBe('Give your Card a title')
  })

  it('rejects an unknown Effect', () => {
    expect(createCardRequestSchema.safeParse({ title: 'Hi', message: '', effect: 'Fireworks' }).success).toBe(false)
  })
})

describe('cardSchema', () => {
  const card = {
    id: '7d3c1a52-6f0e-4d7b-9a51-1c2e3f4a5b6c',
    title: 'Happy birthday!',
    message: 'Have a great one',
    theme: 'Sunset',
    effect: 'Confetti',
    cover: { kind: 'Poster', posterId: 'birthday-balloons' },
    link: 'partiful-clone://card/7d3c1a52-6f0e-4d7b-9a51-1c2e3f4a5b6c',
    author: { id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', displayName: 'ada' },
    createdAt: '2027-01-15T22:00:00.000Z',
  }

  it('accepts a Card with its Cover', () => {
    expect(cardSchema.parse(card)).toEqual(card)
  })

  it('accepts a Card without a Cover', () => {
    expect(cardSchema.parse({ ...card, cover: null })).toEqual({ ...card, cover: null })
  })

  it('accepts the list of Your Cards', () => {
    expect(cardsSchema.parse({ cards: [card] })).toEqual({ cards: [card] })
  })
})
