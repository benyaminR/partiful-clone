import * as ImagePicker from 'expo-image-picker'
import type { PickedPhoto } from '@/features/profile/profile-api'

/** Lets the Host choose an image from their library to upload as a Cover, cropped to the Posters' 4:5 shape. */
export async function pickCoverImage(): Promise<PickedPhoto | undefined> {
  const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [4, 5], quality: 0.8 })
  const asset = result.canceled ? undefined : result.assets[0]
  return asset === undefined ? undefined : { uri: asset.uri, mimeType: asset.mimeType }
}
