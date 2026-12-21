import type { MentionableUsers } from '@partiful-clone/shared'

/** A User the Comment composer offers to @mention. */
export type MentionableUser = MentionableUsers['users'][number]

/** The @name being typed in the Comment composer: where its @ is, and what follows it. */
export interface MentionQuery {
  start: number
  query: string
}

/** The @name the cursor is at the end of, if any: an @ at the start of the text or after a space, then no space. */
export function findMentionQuery(text: string, cursor: number): MentionQuery | undefined {
  const match = /(^|\s)@(\S*)$/.exec(text.slice(0, cursor))
  if (match === null) return undefined
  const query = match[2]!
  return { start: cursor - query.length - 1, query }
}

/** The mentionable Users whose name starts with `query`, whatever its case. */
export const suggestMentions = (users: readonly MentionableUser[], query: string): MentionableUser[] =>
  users.filter(({ displayName }) => displayName.toLowerCase().startsWith(query.toLowerCase()))

/** The text with the @name being typed completed to `user`'s full name, and the cursor after it. */
export function insertMention(text: string, { start, query }: MentionQuery, user: MentionableUser): { text: string, cursor: number } {
  const mention = `@${user.displayName} `
  return { text: text.slice(0, start) + mention + text.slice(start + 1 + query.length), cursor: start + mention.length }
}

/** The ids of the picked Users whose @name the text still has, once each: what the Comment mentions. */
export function mentionedUserIds(text: string, picked: readonly MentionableUser[]): string[] {
  const ids = picked.filter(({ displayName }) => new RegExp(`(^|\\s)@${escapeRegExp(displayName)}(?![\\w%+-])`).test(text)).map(({ id }) => id)
  return [...new Set(ids)]
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
