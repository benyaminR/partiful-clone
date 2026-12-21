import { THEMES } from '@partiful-clone/shared'
import { pickRandomTheme } from './themes'

describe('pickRandomTheme', () => {
  it('never picks the Theme the Event already has', () => {
    for (const random of [0, 0.25, 0.5, 0.75, 0.9999]) {
      expect(pickRandomTheme('Midnight', () => random)).not.toBe('Midnight')
      expect(pickRandomTheme('Waves', () => random)).not.toBe('Waves')
    }
  })

  it('can pick any of the other eleven Themes', () => {
    const picked = new Set(Array.from({ length: 11 }, (_, index) => pickRandomTheme('Ocean', () => index / 11)))
    expect(picked).toEqual(new Set(THEMES.map((theme) => theme.name).filter((name) => name !== 'Ocean')))
  })
})
