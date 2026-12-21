import { cardShare } from './card-share'

describe('cardShare', () => {
  it('sends the Card Link with the Card\'s title in the message', () => {
    const link = 'partiful-clone://card/6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

    expect(cardShare({ title: 'Happy birthday!', link })).toEqual({
      title: 'Happy birthday!',
      message: `Happy birthday! ${link}`,
    })
  })
})
