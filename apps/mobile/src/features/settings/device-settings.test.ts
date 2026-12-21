import { DEFAULT_DEVICE_SETTINGS, readDeviceSettings, saveDeviceSettings, type DeviceSettingsStorage } from './device-settings'

/** Storage held in memory, as the device's store would keep it. */
function memoryStorage(initial: Record<string, string> = {}): DeviceSettingsStorage & { items: Record<string, string> } {
  const items = { ...initial }
  return {
    items,
    getItem: async (key) => items[key] ?? null,
    setItem: async (key, value) => { items[key] = value },
  }
}

describe('readDeviceSettings', () => {
  it('starts with Reduce Motion and Larger Text off, English and the Classic App Icon', async () => {
    expect(await readDeviceSettings(memoryStorage())).toEqual({ reducesMotion: false, usesLargerText: false, language: 'English', appIcon: 'Classic' })
    expect(DEFAULT_DEVICE_SETTINGS).toEqual({ reducesMotion: false, usesLargerText: false, language: 'English', appIcon: 'Classic' })
  })

  it('gives back the Device Settings kept before, as after an app restart', async () => {
    const storage = memoryStorage()
    await saveDeviceSettings(storage, { reducesMotion: true, usesLargerText: false, language: 'Deutsch', appIcon: 'Midnight' })

    expect(await readDeviceSettings(storage)).toEqual({ reducesMotion: true, usesLargerText: false, language: 'Deutsch', appIcon: 'Midnight' })
  })

  it('falls back to the defaults when what is stored can\'t be read', async () => {
    expect(await readDeviceSettings(memoryStorage({ 'device-settings': '{not json' }))).toEqual(DEFAULT_DEVICE_SETTINGS)
  })

  it('keeps the readable settings and defaults the rest', async () => {
    const storage = memoryStorage({ 'device-settings': JSON.stringify({ reducesMotion: true, language: 'Klingon' }) })

    expect(await readDeviceSettings(storage)).toEqual({ reducesMotion: true, usesLargerText: false, language: 'English', appIcon: 'Classic' })
  })
})
