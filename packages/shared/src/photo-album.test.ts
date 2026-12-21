import { describe, expect, it } from 'vitest'
import { albumLink, communityPhotosSchema, photoAlbumSchema } from './photo-album.ts'

describe('albumLink', () => {
  it('is the custom-scheme deep link to the Event\'s Photo Album', () => {
    expect(albumLink('7d3c1a52-6f0e-4d7b-9a51-1c2e3f4a5b6c')).toBe('partiful-clone://album/7d3c1a52-6f0e-4d7b-9a51-1c2e3f4a5b6c')
  })
})

describe('photoAlbumSchema', () => {
  const album = {
    eventId: '7d3c1a52-6f0e-4d7b-9a51-1c2e3f4a5b6c',
    eventTitle: 'Ada\'s birthday',
    link: 'partiful-clone://album/7d3c1a52-6f0e-4d7b-9a51-1c2e3f4a5b6c',
    viewerMayUpload: true,
    photos: [{
      id: '0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9',
      url: '/photos/0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9',
      uploader: { id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', displayName: 'ada' },
      uploadedAt: '2027-01-15T22:00:00.000Z',
      viewerMayDelete: false,
    }],
  }

  it('accepts a Photo Album with its photos', () => {
    expect(photoAlbumSchema.parse(album)).toEqual(album)
  })

  it('rejects a photo without its uploader', () => {
    const { uploader: _uploader, ...photo } = album.photos[0]!
    expect(photoAlbumSchema.safeParse({ ...album, photos: [photo] }).success).toBe(false)
  })
})

describe('communityPhotosSchema', () => {
  it('accepts photos of Linked Events\' Photo Albums with the Event each is from', () => {
    const photo = {
      id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
      url: '/photos/9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
      uploader: { id: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' },
      uploadedAt: '2026-12-21T10:00:00.000Z',
      eventId: '5f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
      eventTitle: 'Sunday long run',
    }

    expect(communityPhotosSchema.parse({ photos: [photo] })).toEqual({ photos: [photo] })
  })
})
