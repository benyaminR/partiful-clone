import { router } from 'expo-router'
import { useEffect, useRef } from 'react'
import { deferredLinkActionOn, takeDeferredLink, type SessionStatus } from './deferred-link'

/** Opens the Event or Cohost Link of a link that was opened while signed out, once the User signs up or logs in. */
export function useOpenDeferredLink(status: SessionStatus): void {
  const previousStatus = useRef(status)
  useEffect(() => {
    const action = deferredLinkActionOn(previousStatus.current, status)
    previousStatus.current = status
    if (action === 'keep') return
    const path = takeDeferredLink()
    if (action === 'open' && path !== undefined) router.push(path)
  }, [status])
}
