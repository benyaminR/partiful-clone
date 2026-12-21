import { albumShare, photoCountLabel, viewerIndexAfterDeleting } from './photo-album-view'

describe('albumShare', () => {
  it('sends the Album Link with the Event\'s title in the message', () => {
    const link = 'partiful-clone://album/6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

    expect(albumShare({ eventTitle: 'Ada\'s birthday', link })).toEqual({
      title: 'Ada\'s birthday',
      message: `See the photos from Ada's birthday: ${link}`,
    })
  })
})

describe('photoCountLabel', () => {
  it('counts the photos of the Photo Album', () => {
    expect(photoCountLabel(0)).toBe('No photos yet')
    expect(photoCountLabel(1)).toBe('1 photo')
    expect(photoCountLabel(12)).toBe('12 photos')
  })
})

describe('viewerIndexAfterDeleting', () => {
  it('shows the photo that took the deleted one\'s place', () => {
    expect(viewerIndexAfterDeleting(1, 3)).toBe(1)
  })

  it('shows the one before when the last photo was deleted', () => {
    expect(viewerIndexAfterDeleting(2, 2)).toBe(1)
  })

  it('closes the full-screen viewer when no photo is left', () => {
    expect(viewerIndexAfterDeleting(0, 0)).toBeUndefined()
  })
})
