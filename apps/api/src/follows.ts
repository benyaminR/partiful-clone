import { and, count, eq } from 'drizzle-orm'
import type { Database } from './database.ts'
import { follows } from './schema.ts'

export interface FollowCounts {
  followerCount: number
  followingCount: number
  viewerFollows: boolean
}

/** How many Followers the User has, how many Users they Follow, and whether the viewer Follows them. */
export async function readFollowCounts(db: Database, userId: string, viewerId: string): Promise<FollowCounts> {
  const [followers] = await db.select({ count: count() }).from(follows).where(eq(follows.followeeId, userId))
  const [following] = await db.select({ count: count() }).from(follows).where(eq(follows.followerId, userId))
  const [viewerFollow] = await db.select({ followerId: follows.followerId }).from(follows)
    .where(and(eq(follows.followerId, viewerId), eq(follows.followeeId, userId)))
  return { followerCount: followers?.count ?? 0, followingCount: following?.count ?? 0, viewerFollows: viewerFollow !== undefined }
}

/** Makes the follower Follow the followee; Following again changes nothing. */
export async function follow(db: Database, followerId: string, followeeId: string): Promise<void> {
  await db.insert(follows).values({ followerId, followeeId }).onConflictDoNothing()
}

/** Stops the follower Following the followee, if they did. */
export async function unfollow(db: Database, followerId: string, followeeId: string): Promise<void> {
  await db.delete(follows).where(and(eq(follows.followerId, followerId), eq(follows.followeeId, followeeId)))
}

/** Whether the follower Follows the followee. */
export async function isFollowing(db: Database, followerId: string, followeeId: string): Promise<boolean> {
  const [row] = await db.select({ followerId: follows.followerId }).from(follows)
    .where(and(eq(follows.followerId, followerId), eq(follows.followeeId, followeeId)))
  return row !== undefined
}
