import { POSTERS } from '@partiful-clone/shared'
import { coverSource } from './cover-source'
import { POSTER_IMAGES } from './poster-images'

describe('coverSource', () => {
  it('shows a Poster from the images bundled with the app', () => {
    expect(coverSource({ kind: 'Poster', posterId: 'holiday-snowfall' }, 'http://api')).toBe(POSTER_IMAGES['holiday-snowfall'])
  })

  it('loads an uploaded Cover from the API', () => {
    expect(coverSource({ kind: 'Upload', url: '/covers/0b1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10' }, 'http://api'))
      .toEqual({ uri: 'http://api/covers/0b1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10' })
  })

  it('loads a GIF Cover from Giphy', () => {
    const url = 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif'
    expect(coverSource({ kind: 'Gif', gifId: 'l0MYt5jPR6QX5pnqM', url }, 'http://api')).toEqual({ uri: url })
  })

  it('shows an image picked for upload from the device before it is uploaded', () => {
    expect(coverSource({ kind: 'Upload', image: { uri: 'file:///cover.png', mimeType: 'image/png' } }, 'http://api')).toEqual({ uri: 'file:///cover.png' })
  })

  it('shows nothing for an Event without a Cover', () => {
    expect(coverSource(null, 'http://api')).toBeUndefined()
  })
})

describe('POSTER_IMAGES', () => {
  it('bundles an image for every Poster in the library', () => {
    for (const poster of POSTERS) expect(POSTER_IMAGES[poster.id]).toBeDefined()
  })
})
