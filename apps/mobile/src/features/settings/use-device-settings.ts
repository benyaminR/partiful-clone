import * as SecureStore from 'expo-secure-store'
import { useCallback, useEffect, useState } from 'react'
import { DEFAULT_DEVICE_SETTINGS, readDeviceSettings, saveDeviceSettings, type DeviceSettings, type DeviceSettingsStorage } from './device-settings'

/** The device's own store, which survives app restarts. */
const deviceStorage: DeviceSettingsStorage = {
  getItem: (key) => SecureStore.getItemAsync(key),
  setItem: (key, value) => SecureStore.setItemAsync(key, value),
}

/** The Device Settings, read from the device once, and a way to change some and keep them there. */
export function useDeviceSettings(): { settings: DeviceSettings, isLoaded: boolean, change(changes: Partial<DeviceSettings>): void } {
  const [settings, setSettings] = useState(DEFAULT_DEVICE_SETTINGS)
  const [isLoaded, setIsLoaded] = useState(false)

  useEffect(() => {
    let isMounted = true
    readDeviceSettings(deviceStorage).then((kept) => {
      if (!isMounted) return
      setSettings(kept)
      setIsLoaded(true)
    })
    return () => { isMounted = false }
  }, [])

  const change = useCallback((changes: Partial<DeviceSettings>) => {
    setSettings((current) => {
      const changed = { ...current, ...changes }
      void saveDeviceSettings(deviceStorage, changed)
      return changed
    })
  }, [])

  return { settings, isLoaded, change }
}
