/** The image types a profile photo or Cover may have: what the photo library and camera produce. */
export const IMAGE_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/heic', 'image/webp']

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024

/** Uploaded Covers live under their own prefix in object storage, keyed by a random id per upload. */
export const coverStorageKey = (coverUploadKey: string) => `covers/${coverUploadKey}`
