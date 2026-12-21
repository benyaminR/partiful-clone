import * as ImagePicker from 'expo-image-picker'
import type { PickedPhoto } from '@/features/profile/profile-api'

/** Lets the author pick a photo from their library to attach to a Room Message as its Room Photo. */
export async function pickRoomPhoto(): Promise<PickedPhoto | undefined> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 })
  const asset = result.canceled ? undefined : result.assets[0]
  return asset === undefined ? undefined : { uri: asset.uri, mimeType: asset.mimeType }
}
