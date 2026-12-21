import type { Photo, PhotoAlbum } from '@partiful-clone/shared'
import { Stack, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Alert, FlatList, Image, Modal, Pressable, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { eventStyles } from '@/features/events/event-styles'
import { API_URL } from '@/features/health/api-url'
import { deletePhoto, uploadPhoto } from './photo-album-api'
import { choosePhotoAlbumPhoto } from './photo-album-photo-picker'
import { albumShare, photoCountLabel, viewerIndexAfterDeleting } from './photo-album-view'
import { usePhotoAlbum } from './use-photo-album'

const GRID_COLUMNS = 3

/** An Event's Photo Album: the grid of its photos, a full-screen viewer, Upload photo for Hosts and Going Guests, and Share album link. */
export function PhotoAlbumScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { authorizedFetch } = useSession()
  const { album, setAlbum, message, setMessage } = usePhotoAlbum(id)
  const [isUploading, setIsUploading] = useState(false)
  const [viewerIndex, setViewerIndex] = useState<number>()

  if (album === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="photo-album-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }

  async function addPhoto() {
    const picked = await choosePhotoAlbumPhoto()
    if (picked === undefined) return
    setIsUploading(true)
    const result = await uploadPhoto(API_URL, id, picked, authorizedFetch)
    setIsUploading(false)
    if (!result.isOk) return setMessage(result.message)
    setMessage(undefined)
    setAlbum((current) => current === undefined ? current : { ...current, photos: [result.photo, ...current.photos] })
  }

  async function removePhoto(photo: Photo, index: number) {
    const result = await deletePhoto(API_URL, id, photo.id, authorizedFetch)
    if (!result.isOk) return Alert.alert('Couldn\'t delete the photo', result.message)
    const photos = album!.photos.filter(({ id: photoId }) => photoId !== photo.id)
    setAlbum({ ...album!, photos })
    setViewerIndex(viewerIndexAfterDeleting(index, photos.length))
  }

  return (
    <View testID="photo-album" style={eventStyles.screen}>
      <Stack.Screen options={{ title: album.eventTitle }} />
      <FlatList
        data={album.photos}
        keyExtractor={({ id: photoId }) => photoId}
        numColumns={GRID_COLUMNS}
        contentContainerStyle={styles.grid}
        ListHeaderComponent={<AlbumHeader album={album} isUploading={isUploading} message={message} onAdd={addPhoto} />}
        renderItem={({ item, index }) => (
          <Pressable testID={`photo-album-photo-${index}`} accessibilityRole="imagebutton" accessibilityLabel={`Photo by ${item.uploader.displayName}`} style={styles.cell} onPress={() => setViewerIndex(index)}>
            <Image source={{ uri: `${API_URL}${item.url}` }} style={styles.thumbnail} resizeMode="cover" accessibilityIgnoresInvertColors />
          </Pressable>
        )}
      />
      {viewerIndex !== undefined && (
        <FullScreenViewer photos={album.photos} initialIndex={viewerIndex} onClose={() => setViewerIndex(undefined)} onDelete={removePhoto} />
      )}
    </View>
  )
}

/** The photo count, Upload photo for those who may upload, and Share album link. */
function AlbumHeader({ album, isUploading, message, onAdd }: { album: PhotoAlbum, isUploading: boolean, message: string | undefined, onAdd: () => void }) {
  async function shareAlbum() {
    try {
      await Share.share(albumShare(album))
    } catch {
      Alert.alert('Couldn\'t open the share sheet', 'Try again.')
    }
  }

  return (
    <View style={styles.header}>
      <Text testID="photo-album-count" style={eventStyles.hint}>{photoCountLabel(album.photos.length)}</Text>
      {album.viewerMayUpload && (
        <Pressable testID="photo-album-add" accessibilityRole="button" disabled={isUploading} style={[eventStyles.primaryButton, isUploading && eventStyles.disabled]} onPress={onAdd}>
          <Text style={eventStyles.primaryButtonText}>{isUploading ? 'Uploading…' : 'Upload photo'}</Text>
        </Pressable>
      )}
      <Pressable testID="photo-album-share" accessibilityRole="button" style={eventStyles.secondaryButton} onPress={shareAlbum}>
        <Text style={eventStyles.secondaryButtonText}>Share album link</Text>
      </Pressable>
      {message !== undefined && <Text testID="photo-album-message" style={eventStyles.error}>{message}</Text>}
    </View>
  )
}

/** The photos one at a time, full screen, swiped through; Delete on the ones the viewer may delete. */
function FullScreenViewer({ photos, initialIndex, onClose, onDelete }: {
  photos: Photo[], initialIndex: number, onClose: () => void, onDelete: (photo: Photo, index: number) => void
}) {
  const { width } = useWindowDimensions()
  const [index, setIndex] = useState(initialIndex)
  const photo = photos[index]

  function confirmDelete() {
    if (photo === undefined) return
    Alert.alert('Delete this photo?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => onDelete(photo, index) },
    ])
  }

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']}>
      <View testID="photo-viewer" style={styles.viewer}>
        <FlatList
          key={photos.length}
          data={photos}
          keyExtractor={({ id: photoId }) => photoId}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={Math.min(initialIndex, photos.length - 1)}
          getItemLayout={(_data, itemIndex) => ({ length: width, offset: width * itemIndex, index: itemIndex })}
          onMomentumScrollEnd={({ nativeEvent }) => setIndex(Math.round(nativeEvent.contentOffset.x / width))}
          renderItem={({ item }) => (
            <Image source={{ uri: `${API_URL}${item.url}` }} style={[styles.fullScreenPhoto, { width }]} resizeMode="contain" accessibilityIgnoresInvertColors />
          )}
        />
        <View style={styles.viewerBar}>
          <Pressable testID="photo-viewer-close" accessibilityRole="button" onPress={onClose}>
            <Text style={styles.viewerText}>Close</Text>
          </Pressable>
          {photo !== undefined && <Text style={styles.viewerText}>{photo.uploader.displayName}</Text>}
          {photo?.viewerMayDelete === true ? (
            <Pressable testID="photo-viewer-delete" accessibilityRole="button" onPress={confirmDelete}>
              <Text style={styles.viewerText}>Delete</Text>
            </Pressable>
          ) : <View />}
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  grid: { padding: 2, backgroundColor: '#fff', flexGrow: 1 },
  header: { padding: 22, gap: 12 },
  cell: { width: `${100 / GRID_COLUMNS}%`, aspectRatio: 1, padding: 2 },
  thumbnail: { flex: 1, borderRadius: 4, backgroundColor: '#eee' },
  viewer: { flex: 1, backgroundColor: '#000' },
  fullScreenPhoto: { height: '100%' },
  viewerBar: { position: 'absolute', top: 56, left: 20, right: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  viewerText: { color: '#fff', fontSize: 16, fontWeight: '600' },
})
