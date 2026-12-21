import { router } from 'expo-router'
import { useEffect, useRef } from 'react'
import { pendingLinkActionOn, takePendingLink, type SessionStatus } from './pending-link'

/** Opens the Event of a link that was opened while signed out, once the User signs up or logs in. */
export function useOpenPendingLink(status: SessionStatus): void {
  const previousStatus = useRef(status)
  useEffect(() => {
    const action = pendingLinkActionOn(previousStatus.current, status)
    previousStatus.current = status
    if (action === 'keep') return
    const path = takePendingLink()
    if (action === 'open' && path !== undefined) router.push(path)
  }, [status])
}
