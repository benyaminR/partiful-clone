/** The Languages the Language screen offers. Picking one changes nothing yet. */
export const LANGUAGES = ['English', 'Deutsch', 'Español', 'Français'] as const

/** The App Icons the App Icon screen offers. Picking one changes nothing yet. */
export const APP_ICONS = ['Classic', 'Midnight', 'Sunset'] as const

/** The Device Settings: the Accessibility, Language and App Icon settings, kept on this device only. */
export interface DeviceSettings {
  reducesMotion: boolean
  usesLargerText: boolean
  language: typeof LANGUAGES[number]
  appIcon: typeof APP_ICONS[number]
}

export const DEFAULT_DEVICE_SETTINGS: DeviceSettings = { reducesMotion: false, usesLargerText: false, language: 'English', appIcon: 'Classic' }

/** Where the Device Settings are kept between app restarts. */
export interface DeviceSettingsStorage {
  getItem(key: string): Promise<string | null>
  setItem(key: string, value: string): Promise<void>
}

const DEVICE_SETTINGS_KEY = 'device-settings'

/** The Device Settings kept on this device, or the defaults for those never kept or unreadable. */
export async function readDeviceSettings(storage: DeviceSettingsStorage): Promise<DeviceSettings> {
  const text = await storage.getItem(DEVICE_SETTINGS_KEY)
  if (text === null) return DEFAULT_DEVICE_SETTINGS
  let kept: unknown
  try {
    kept = JSON.parse(text)
  } catch {
    return DEFAULT_DEVICE_SETTINGS
  }
  if (typeof kept !== 'object' || kept === null) return DEFAULT_DEVICE_SETTINGS
  // Each setting falls back to its default on its own, so one unreadable setting keeps the others.
  const { reducesMotion, usesLargerText, language, appIcon } = kept as Record<string, unknown>
  return {
    reducesMotion: typeof reducesMotion === 'boolean' ? reducesMotion : DEFAULT_DEVICE_SETTINGS.reducesMotion,
    usesLargerText: typeof usesLargerText === 'boolean' ? usesLargerText : DEFAULT_DEVICE_SETTINGS.usesLargerText,
    language: LANGUAGES.find((offered) => offered === language) ?? DEFAULT_DEVICE_SETTINGS.language,
    appIcon: APP_ICONS.find((offered) => offered === appIcon) ?? DEFAULT_DEVICE_SETTINGS.appIcon,
  }
}

/** Keeps the Device Settings on this device. */
export const saveDeviceSettings = (storage: DeviceSettingsStorage, settings: DeviceSettings): Promise<void> =>
  storage.setItem(DEVICE_SETTINGS_KEY, JSON.stringify(settings))
