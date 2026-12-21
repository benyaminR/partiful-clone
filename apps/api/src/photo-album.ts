/** Photo Album photos live under their own prefix in object storage, keyed by a random id per upload. */
export const photoStorageKey = (storageKey: string): string => `photos/${storageKey}`

/** Where the API serves a photo of a Photo Album. */
export const photoUrl = (storageKey: string): string => `/photos/${storageKey}`
