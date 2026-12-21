import { sessionResponseSchema } from '@partiful-clone/shared'
import * as SecureStore from 'expo-secure-store'
import type { SessionStorage } from './session-lifecycle'

const SESSION_KEY = 'session'

/** The session kept in the device's secure store (Keychain on iOS), never in plain storage. */
export const secureSessionStorage: SessionStorage = {
  async readSession() {
    const stored = await SecureStore.getItemAsync(SESSION_KEY)
    if (stored === null) return undefined
    try {
      const parsed = sessionResponseSchema.safeParse(JSON.parse(stored))
      return parsed.success ? parsed.data : undefined
    } catch {
      return undefined
    }
  },
  saveSession: (session) => SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session)),
  clearSession: () => SecureStore.deleteItemAsync(SESSION_KEY),
}
