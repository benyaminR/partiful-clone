import { findPosters } from './poster-search'

const ids = (posters: { id: string }[]) => posters.map((poster) => poster.id)

describe('findPosters', () => {
  it('shows the Posters of the selected category tab', () => {
    expect(ids(findPosters({ category: 'Thanksgiving', query: '' }))).toEqual([
      'thanksgiving-harvest', 'thanksgiving-leaves', 'thanksgiving-table', 'thanksgiving-pumpkin', 'thanksgiving-friendsgiving',
    ])
  })

  it('searches the whole library by title, whatever the tab', () => {
    expect(ids(findPosters({ category: 'Birthday', query: 'sunset' }))).toEqual(['outdoors-sunset'])
  })

  it('searches without minding case or surrounding spaces', () => {
    expect(ids(findPosters({ category: 'Trending', query: '  DICE ' }))).toEqual(['game-night-dice'])
  })

  it('finds the Posters of a category by its name', () => {
    expect(ids(findPosters({ category: 'Trending', query: 'game night' }))).toEqual([
      'game-night-dice', 'game-night-cards', 'game-night-arcade', 'game-night-trivia', 'game-night-chess',
    ])
  })

  it('finds nothing for a search no Poster matches', () => {
    expect(findPosters({ category: 'Trending', query: 'zebra' })).toEqual([])
  })
})
