import { describe, expect, it } from 'vitest'
import { BLAST_RECIPIENT_CHOICES, blastSchema } from './activity-feed.ts'
import { blastImageSchema, blastReplyRequestSchema, blastRequestSchema } from './blasts.ts'

const imageId = '5f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

describe('blastRequestSchema', () => {
  it('offers the Blast Recipients choices Going, Maybe, Invited, Waitlisted and All', () => {
    expect(BLAST_RECIPIENT_CHOICES).toEqual(['Going', 'Maybe', 'Invited', 'Waitlisted', 'All'])
  })

  it('accepts a Blast\'s text, trimmed, to the Guests of one or more Guest Statuses', () => {
    expect(blastRequestSchema.parse({ text: '  Doors at 7  ', recipients: ['Going', 'Maybe'] })).toEqual({ text: 'Doors at 7', recipients: ['Going', 'Maybe'] })
  })

  it('accepts a Blast with an image uploaded for it', () => {
    expect(blastRequestSchema.parse({ text: 'Look!', recipients: ['All'], imageId })).toEqual({ text: 'Look!', recipients: ['All'], imageId })
  })

  it('rejects an empty or blank Blast', () => {
    for (const text of ['', '   ']) {
      const answer = blastRequestSchema.safeParse({ text, recipients: ['All'] })
      expect(answer.error?.issues[0]?.message, text).toBe('Write something to send')
    }
  })

  it('rejects a Blast longer than 2000 characters', () => {
    expect(blastRequestSchema.safeParse({ text: 'a'.repeat(2000), recipients: ['All'] }).success).toBe(true)

    const answer = blastRequestSchema.safeParse({ text: 'a'.repeat(2001), recipients: ['All'] })

    expect(answer.error?.issues[0]?.message).toBe('A Blast is at most 2000 characters')
  })

  it('rejects a Blast without Blast Recipients', () => {
    const answer = blastRequestSchema.safeParse({ text: 'Doors at 7', recipients: [] })

    expect(answer.error?.issues[0]?.message).toBe('Pick who gets the Blast')
  })

  it('rejects a Blast Recipients choice that is not offered, such as Pending or Declined Guests', () => {
    for (const recipients of ['Pending', 'Declined', 'Can\'t Go']) {
      expect(blastRequestSchema.safeParse({ text: 'Doors at 7', recipients: [recipients] }).success, recipients).toBe(false)
    }
  })
})

describe('blastReplyRequestSchema', () => {
  it('accepts a reply\'s text, trimmed', () => {
    expect(blastReplyRequestSchema.parse({ text: '  On my way  ' })).toEqual({ text: 'On my way' })
  })

  it('rejects a blank reply', () => {
    expect(blastReplyRequestSchema.safeParse({ text: ' ' }).error?.issues[0]?.message).toBe('Write something to post')
  })
})

describe('blastImageSchema', () => {
  it('accepts the id of an image uploaded for a Blast', () => {
    expect(blastImageSchema.parse({ imageId })).toEqual({ imageId })
  })
})

describe('blastSchema', () => {
  it('accepts a Blast with its image, recipients, recipient count and replies', () => {
    const author = { id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' }
    const blast = {
      id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
      kind: 'Blast',
      eventId: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
      author,
      text: 'Doors at 7',
      imageUrl: `/blast-images/${imageId}`,
      recipients: ['Going'],
      recipientCount: 3,
      postedAt: '2027-01-16T00:00:00.000Z',
      replies: [{
        id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
        eventId: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
        parentId: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
        author,
        text: 'See you',
        gif: null,
        photo: null,
        mentions: [],
        createdAt: '2027-01-16T00:01:00.000Z',
      }],
    }

    expect(blastSchema.parse(blast)).toEqual(blast)
    expect(blastSchema.parse({ ...blast, imageUrl: null }).imageUrl).toBeNull()
  })
})
