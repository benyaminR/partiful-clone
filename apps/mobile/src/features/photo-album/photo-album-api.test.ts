import { deletePhoto, fetchPhotoAlbum, uploadPhoto } from './photo-album-api'

const eventId = '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

const photo = {
  id: '0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9',
  url: '/photos/1b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9',
  uploader: { id: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' },
  uploadedAt: '2027-01-16T03:00:00.000Z',
  viewerMayDelete: true,
}

const album = {
  eventId,
  eventTitle: 'Ada\'s birthday',
  link: `partiful-clone://album/${eventId}`,
  viewerMayUpload: true,
  photos: [photo],
}

/** A fetch that answers `status` with `body`, and records each request's URL, method and Content-Type. */
function respondWith(status: number, body?: unknown) {
  const requests: { url: string, method: string, contentType: string | null }[] = []
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    requests.push({ url, method: init.method ?? 'GET', contentType: new Headers(init.headers).get('content-type') })
    return new Response(body === undefined ? null : JSON.stringify(body), { status })
  }) as typeof fetch
  return { fetcher, requests }
}

const failing = (async () => { throw new TypeError('Network request failed') }) as typeof fetch

describe('fetchPhotoAlbum', () => {
  it('gives the Event\'s Photo Album', async () => {
    const api = respondWith(200, album)

    await expect(fetchPhotoAlbum('http://api', eventId, api.fetcher)).resolves.toEqual({ isOk: true, album })
    expect(api.requests).toEqual([{ url: `http://api/events/${eventId}/album`, method: 'GET', contentType: null }])
  })

  it('gives the API\'s message for an Event that does not exist', async () => {
    const api = respondWith(404, { error: 'event_not_found', message: 'This Event does not exist' })

    await expect(fetchPhotoAlbum('http://api', eventId, api.fetcher)).resolves.toEqual({ isOk: false, message: 'This Event does not exist' })
  })

  it('says the server is unreachable when the request fails', async () => {
    await expect(fetchPhotoAlbum('http://api', eventId, failing)).resolves.toEqual({ isOk: false, message: 'Can\'t reach the server. Try again.' })
  })
})

describe('uploadPhoto', () => {
  const readFile = (async () => new Response(new Blob(['image-bytes']))) as unknown as typeof fetch

  it('posts the picked photo\'s bytes typed by its media type and gives the uploaded photo', async () => {
    const api = respondWith(201, photo)

    const result = await uploadPhoto('http://api', eventId, { uri: 'file:///party.png', mimeType: 'image/png' }, api.fetcher, readFile)

    expect(result).toEqual({ isOk: true, photo })
    expect(api.requests).toEqual([{ url: `http://api/events/${eventId}/album/photos`, method: 'POST', contentType: 'image/png' }])
  })

  it('types a photo without a media type as JPEG', async () => {
    const api = respondWith(201, photo)

    await uploadPhoto('http://api', eventId, { uri: 'file:///party' }, api.fetcher, readFile)

    expect(api.requests[0]?.contentType).toBe('image/jpeg')
  })

  it('gives the API\'s message when the viewer may not upload', async () => {
    const api = respondWith(403, { error: 'not_going', message: 'Only Hosts and Going Guests can upload photos' })

    await expect(uploadPhoto('http://api', eventId, { uri: 'file:///party.png', mimeType: 'image/png' }, api.fetcher, readFile))
      .resolves.toEqual({ isOk: false, message: 'Only Hosts and Going Guests can upload photos' })
  })
})

describe('deletePhoto', () => {
  it('deletes the photo from the Event\'s Photo Album', async () => {
    const api = respondWith(204)

    await expect(deletePhoto('http://api', eventId, photo.id, api.fetcher)).resolves.toEqual({ isOk: true })
    expect(api.requests).toEqual([{ url: `http://api/events/${eventId}/album/photos/${photo.id}`, method: 'DELETE', contentType: null }])
  })

  it('gives the API\'s message when the viewer may not delete it', async () => {
    const api = respondWith(403, { error: 'not_your_photo', message: 'Only Hosts and the uploader can delete this photo' })

    await expect(deletePhoto('http://api', eventId, photo.id, api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'Only Hosts and the uploader can delete this photo' })
  })
})
