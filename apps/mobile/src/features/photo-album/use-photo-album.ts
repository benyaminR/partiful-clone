import type { PhotoAlbum } from '@partiful-clone/shared'
import { useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { fetchPhotoAlbum } from './photo-album-api'

/** The Event's Photo Album as the signed-in User sees it, refetched each time the screen is focused. */
export function usePhotoAlbum(eventId: string) {
  const { authorizedFetch } = useSession()
  const [album, setAlbum] = useState<PhotoAlbum>()
  const [message, setMessage] = useState<string>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchPhotoAlbum(API_URL, eventId, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) setAlbum(result.album)
      else setMessage(result.message)
    })
    return () => { isFocused = false }
  }, [eventId, authorizedFetch]))

  return { album, setAlbum, message, setMessage }
}
