import type { Gif } from '@partiful-clone/shared'
import { useEffect, useState } from 'react'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { fetchGifPicker, searchGifs } from './gif-api'

/** How long the User must pause typing before the GIF picker searches. */
const GIF_SEARCH_DELAY_MS = 400

/** Whether the GIF picker is shown: `false` until the API says so, and for good when it has no Giphy key. */
export function useIsGifPickerAvailable(): boolean {
  const { authorizedFetch } = useSession()
  const [isAvailable, setIsAvailable] = useState(false)

  useEffect(() => {
    let isCurrent = true
    void fetchGifPicker(API_URL, authorizedFetch).then((available) => { if (isCurrent) setIsAvailable(available) })
    return () => { isCurrent = false }
  }, [authorizedFetch])

  return isAvailable
}

/** The GIFs for what the User typed, searched once they pause, or the trending ones for no search. Searches only while `isActive`. */
export function useGifSearch(query: string, isActive: boolean) {
  const { authorizedFetch } = useSession()
  const [gifs, setGifs] = useState<Gif[]>([])
  const [message, setMessage] = useState<string>()

  useEffect(() => {
    if (!isActive) return undefined
    let isCurrent = true
    const timer = setTimeout(async () => {
      const result = await searchGifs(API_URL, query.trim(), authorizedFetch)
      if (!isCurrent) return
      setGifs(result.isOk ? result.gifs : [])
      setMessage(result.isOk ? undefined : result.message)
    }, GIF_SEARCH_DELAY_MS)
    return () => {
      isCurrent = false
      clearTimeout(timer)
    }
  }, [query, isActive, authorizedFetch])

  return { gifs, message }
}
