import { readExploreLocation, saveExploreLocation, type ExploreLocationStorage } from './explore-location'

/** A store kept in memory, standing in for the device's. */
function memoryStorage(initial: Record<string, string> = {}): ExploreLocationStorage & { items: Record<string, string> } {
  const items = { ...initial }
  return { items, getItem: async (key) => items[key] ?? null, setItem: async (key, value) => { items[key] = value } }
}

const cityId = '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

describe('readExploreLocation', () => {
  it('is nothing until a choice was kept', async () => {
    await expect(readExploreLocation(memoryStorage())).resolves.toBeUndefined()
  })

  it('gives back the City or Near me that was kept, as a later launch reads it', async () => {
    const storage = memoryStorage()

    await saveExploreLocation(storage, { kind: 'city', cityId })
    await expect(readExploreLocation(storage)).resolves.toEqual({ kind: 'city', cityId })

    await saveExploreLocation(storage, { kind: 'near-me' })
    await expect(readExploreLocation(storage)).resolves.toEqual({ kind: 'near-me' })
  })

  it('is nothing for a kept choice it cannot read', async () => {
    await expect(readExploreLocation(memoryStorage({ 'explore-location': 'not json' }))).resolves.toBeUndefined()
    await expect(readExploreLocation(memoryStorage({ 'explore-location': '{"kind":"city"}' }))).resolves.toBeUndefined()
    await expect(readExploreLocation(memoryStorage({ 'explore-location': '{"kind":"moon"}' }))).resolves.toBeUndefined()
  })
})
