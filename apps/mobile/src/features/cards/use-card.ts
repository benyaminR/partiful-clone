import type { Card } from '@partiful-clone/shared'
import { useEffect, useState } from 'react'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { fetchCard } from './card-api'

/** The Card with `cardId`, or a message saying why it can't be shown. */
export function useCard(cardId: string) {
  const { authorizedFetch } = useSession()
  const [card, setCard] = useState<Card>()
  const [message, setMessage] = useState<string>()

  useEffect(() => {
    let isMounted = true
    fetchCard(API_URL, cardId, authorizedFetch).then((result) => {
      if (!isMounted) return
      if (result.isOk) setCard(result.card)
      else setMessage(result.message)
    })
    return () => { isMounted = false }
  }, [cardId, authorizedFetch])

  return { card, message }
}
