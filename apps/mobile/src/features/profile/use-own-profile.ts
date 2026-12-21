import type { OwnProfile } from '@partiful-clone/shared'
import { useEffect, useState } from 'react'
import { useSession } from '@/features/auth/session-provider'
import { readOwnProfile } from './profile-api'

/**
 * The signed-in User's own profile. When the read at sign in failed (for example offline), reads it
 * again so the Profile tab and Edit profile are not left blank; `message` says why it is still missing.
 */
export function useOwnProfile(): { profile: OwnProfile | undefined, message: string | undefined } {
  const { profile, signedInFetch, keepProfile } = useSession()
  const [message, setMessage] = useState<string>()
  const isMissing = profile === undefined

  useEffect(() => {
    if (!isMissing) return
    let isMounted = true
    readOwnProfile(signedInFetch).then((result) => {
      if (!isMounted) return
      if (result.isSaved) keepProfile(result.profile)
      else setMessage(result.message)
    })
    return () => { isMounted = false }
  }, [isMissing, signedInFetch, keepProfile])

  return { profile, message }
}
