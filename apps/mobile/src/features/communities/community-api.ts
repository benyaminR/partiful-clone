import {
  addableMutualsSchema, apiErrorSchema, communityEventsSchema, communityMembersSchema, communityPageSchema, communityPhotosSchema, myCommunitiesSchema,
  type AddableMutuals, type CommunityEvents, type CommunityMember, type CommunityPhoto, type CommunityPage, type CommunityRoleRequest, type CreateCommunityRequest, type MyCommunities,
} from '@partiful-clone/shared'
import type { PickedPhoto } from '@/features/profile/profile-api'

/** What the API made of a request: the answer, or a message to show. */
export type CommunityApiResult<Answer> = ({ isOk: true } & Answer) | { isOk: false, message: string }

const UNREACHABLE = 'Can\'t reach the server. Try again.'
const UNEXPECTED = 'Something went wrong. Try again.'

// Every `fetcher` below must prove the signed-in User (see `createAuthorizedFetch`).

/** Creates a Community, whose creator becomes its Owner. */
export const createCommunity = (apiUrl: string, request: CreateCommunityRequest, fetcher: typeof fetch): Promise<CommunityApiResult<{ community: CommunityPage }>> =>
  requestAnswer(fetcher, `${apiUrl}/communities`, jsonRequest('POST', request), communityPageSchema, (community) => ({ community }))

/** The Community as the signed-in User sees it; `inviteToken` is the token of the Community Invite Link they opened, if any. */
export const fetchCommunityPage = (apiUrl: string, communityId: string, inviteToken: string | undefined, fetcher: typeof fetch): Promise<CommunityApiResult<{ community: CommunityPage }>> =>
  requestAnswer(
    fetcher, `${apiUrl}/communities/${communityId}${inviteToken === undefined ? '' : `?invite=${encodeURIComponent(inviteToken)}`}`,
    { method: 'GET' }, communityPageSchema, (community) => ({ community }),
  )

/** Uploads a photo from the library or camera as the Community's avatar. `readFile` reads the picked photo's local file. */
export async function uploadCommunityAvatar(
  apiUrl: string, communityId: string, picked: PickedPhoto, fetcher: typeof fetch, readFile: typeof fetch = fetch,
): Promise<CommunityApiResult<{ community: CommunityPage }>> {
  let bytes: Blob
  try {
    bytes = await (await readFile(picked.uri)).blob()
  } catch {
    return { isOk: false, message: UNEXPECTED }
  }
  return requestAnswer(
    fetcher, `${apiUrl}/communities/${communityId}/avatar`,
    { method: 'PUT', headers: { 'content-type': picked.mimeType ?? 'image/jpeg' }, body: bytes },
    communityPageSchema, (community) => ({ community }),
  )
}

/** Joins the Community: a Public one needs no token, a Private one the token of its Community Invite Link. */
export const joinCommunity = (apiUrl: string, communityId: string, inviteToken: string | undefined, fetcher: typeof fetch): Promise<CommunityApiResult<{ community: CommunityPage }>> =>
  requestAnswer(
    fetcher, `${apiUrl}/communities/${communityId}/join`, jsonRequest('POST', inviteToken === undefined ? {} : { inviteToken }),
    communityPageSchema, (community) => ({ community }),
  )

/** The Community Members: the Owner, then Admins, then Members. */
export const fetchCommunityMembers = (apiUrl: string, communityId: string, fetcher: typeof fetch): Promise<CommunityApiResult<{ members: CommunityMember[] }>> =>
  requestAnswer(fetcher, `${apiUrl}/communities/${communityId}/members`, { method: 'GET' }, communityMembersSchema, membersOf)

/** Gives a Community Member a new role (Owners and Admins only). */
export const setCommunityRole = (
  apiUrl: string, communityId: string, userId: string, role: CommunityRoleRequest['role'], fetcher: typeof fetch,
): Promise<CommunityApiResult<{ members: CommunityMember[] }>> =>
  requestAnswer(fetcher, `${apiUrl}/communities/${communityId}/members/${userId}`, jsonRequest('PUT', { role }), communityMembersSchema, membersOf)

/** Removes a Community Member (Owners and Admins), or leaves the Community (the signed-in User's own id). */
export const removeCommunityMember = (apiUrl: string, communityId: string, userId: string, fetcher: typeof fetch): Promise<CommunityApiResult<{ members: CommunityMember[] }>> =>
  requestAnswer(fetcher, `${apiUrl}/communities/${communityId}/members/${userId}`, { method: 'DELETE' }, communityMembersSchema, membersOf)

/** Adds a User to the Community as a Member (Owners and Admins only). */
export const addCommunityMember = (apiUrl: string, communityId: string, userId: string, fetcher: typeof fetch): Promise<CommunityApiResult<{ members: CommunityMember[] }>> =>
  requestAnswer(fetcher, `${apiUrl}/communities/${communityId}/members`, jsonRequest('POST', { userId }), communityMembersSchema, membersOf)

/** The signed-in Owner's or Admin's Mutuals who are not Community Members yet. */
export const fetchAddableMutuals = (apiUrl: string, communityId: string, fetcher: typeof fetch): Promise<CommunityApiResult<AddableMutuals>> =>
  requestAnswer(fetcher, `${apiUrl}/communities/${communityId}/mutuals`, { method: 'GET' }, addableMutualsSchema, (answer) => answer)

/** The Communities the signed-in User owns and joined. */
export const fetchMyCommunities = (apiUrl: string, fetcher: typeof fetch): Promise<CommunityApiResult<{ communities: MyCommunities }>> =>
  requestAnswer(fetcher, `${apiUrl}/me/communities`, { method: 'GET' }, myCommunitiesSchema, (communities) => ({ communities }))

/** The Events tab: the Community's upcoming and Past Linked Events the signed-in User may see. */
export const fetchCommunityEvents = (apiUrl: string, communityId: string, fetcher: typeof fetch): Promise<CommunityApiResult<{ events: CommunityEvents }>> =>
  requestAnswer(fetcher, `${apiUrl}/communities/${communityId}/events`, { method: 'GET' }, communityEventsSchema, (events) => ({ events }))

/** The Photos tab: the photos of the Photo Albums of those Linked Events, newest first. */
export const fetchCommunityPhotos = (apiUrl: string, communityId: string, fetcher: typeof fetch): Promise<CommunityApiResult<{ photos: CommunityPhoto[] }>> =>
  requestAnswer(fetcher, `${apiUrl}/communities/${communityId}/photos`, { method: 'GET' }, communityPhotosSchema, ({ photos }) => ({ photos }))

const membersOf = ({ members }: { members: CommunityMember[] }) => ({ members })

const jsonRequest = (method: string, body: unknown): RequestInit => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

/** A shared schema the answer must match. */
interface AnswerSchema<Parsed> {
  safeParse: (json: unknown) => { success: true, data: Parsed } | { success: false }
}

async function requestAnswer<Parsed, Answer>(
  fetcher: typeof fetch, url: string, init: RequestInit, schema: AnswerSchema<Parsed>, toAnswer: (parsed: Parsed) => Answer,
): Promise<CommunityApiResult<Answer>> {
  let answer: Response
  try {
    answer = await fetcher(url, init)
  } catch {
    return { isOk: false, message: UNREACHABLE }
  }
  const json: unknown = await answer.json().catch(() => undefined)
  if (!answer.ok) {
    const error = apiErrorSchema.safeParse(json)
    return { isOk: false, message: error.success ? error.data.message : UNEXPECTED }
  }
  const parsed = schema.safeParse(json)
  return parsed.success ? { isOk: true, ...toAnswer(parsed.data) } : { isOk: false, message: UNEXPECTED }
}
