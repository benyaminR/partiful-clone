import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  NoSuchKey,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'

/** A stored file's bytes and their media type. */
export interface StoredObject {
  body: Uint8Array
  contentType: string
}

/** The S3-compatible bucket that keeps uploaded files: avatars, covers and photos. */
export interface ObjectStorage {
  putObject(key: string, body: Uint8Array, contentType: string): Promise<void>
  /** The object at `key`, or `undefined` if there is none. */
  readObject(key: string): Promise<StoredObject | undefined>
  deleteObject(key: string): Promise<void>
}

export interface ObjectStorageSettings {
  endpoint: string
  accessKey: string
  secretKey: string
  bucket: string
}

const s3Client = ({ endpoint, accessKey, secretKey }: ObjectStorageSettings) => new S3Client({
  endpoint,
  region: 'us-east-1',
  forcePathStyle: true,
  credentials: { accessKeyId: accessKey, secretAccessKey: secretKey },
})

export function createObjectStorage(settings: ObjectStorageSettings): ObjectStorage {
  const client = s3Client(settings)
  const Bucket = settings.bucket
  return {
    async putObject(key, body, contentType) {
      await client.send(new PutObjectCommand({ Bucket, Key: key, Body: body, ContentType: contentType }))
    },
    async readObject(key) {
      try {
        const answer = await client.send(new GetObjectCommand({ Bucket, Key: key }))
        if (answer.Body === undefined) return undefined
        return { body: await answer.Body.transformToByteArray(), contentType: answer.ContentType ?? 'application/octet-stream' }
      } catch (error) {
        if (error instanceof NoSuchKey) return undefined
        throw error
      }
    },
    async deleteObject(key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: key }))
    },
  }
}

/** Creates the bucket unless it already exists. */
export async function ensureBucket(settings: ObjectStorageSettings): Promise<void> {
  const client = s3Client(settings)
  try {
    await client.send(new HeadBucketCommand({ Bucket: settings.bucket }))
  } catch {
    await client.send(new CreateBucketCommand({ Bucket: settings.bucket }))
  }
}

/** Deletes the bucket and every object in it. */
export async function dropBucket(settings: ObjectStorageSettings): Promise<void> {
  const client = s3Client(settings)
  const Bucket = settings.bucket
  for (;;) {
    const { Contents = [] } = await client.send(new ListObjectsV2Command({ Bucket }))
    if (Contents.length === 0) break
    await client.send(new DeleteObjectsCommand({ Bucket, Delete: { Objects: Contents.map(({ Key }) => ({ Key })) } }))
  }
  await client.send(new DeleteBucketCommand({ Bucket }))
}
