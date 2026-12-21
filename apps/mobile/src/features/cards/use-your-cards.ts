import type { Card } from '@partiful-clone/shared'
import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { fetchYourCards } from './card-api'

/** Your Cards, newest first, refetched each time the Profile tab is focused so a new Card shows up. */
export function useYourCards() {
  const { authorizedFetch } = useSession()
  const [cards, setCards] = useState<Card[]>()
  const [message, setMessage] = useState<string>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchYourCards(API_URL, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) setCards(result.cards)
      else setMessage(result.message)
    })
    return () => { isFocused = false }
  }, [authorizedFetch]))

  return { cards, message }
}
