import * as ImagePicker from 'expo-image-picker'
import { Alert } from 'react-native'
import type { PickedPhoto } from '@/features/profile/profile-api'

const PICKER_OPTIONS: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8 }

/** Asks whether to add a photo from the library or take one with the camera, then picks it. */
export function choosePhotoAlbumPhoto(): Promise<PickedPhoto | undefined> {
  return new Promise((resolve) => {
    Alert.alert('Add a photo', undefined, [
      { text: 'Choose from library', onPress: () => resolve(pickFrom('library')) },
      { text: 'Take photo', onPress: () => resolve(pickFrom('camera')) },
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(undefined) },
    ], { cancelable: true, onDismiss: () => resolve(undefined) })
  })
}

async function pickFrom(source: 'library' | 'camera'): Promise<PickedPhoto | undefined> {
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync()
    if (!permission.granted) return undefined
  }
  const result = source === 'camera'
    ? await ImagePicker.launchCameraAsync(PICKER_OPTIONS)
    : await ImagePicker.launchImageLibraryAsync(PICKER_OPTIONS)
  const asset = result.canceled ? undefined : result.assets[0]
  return asset === undefined ? undefined : { uri: asset.uri, mimeType: asset.mimeType }
}
