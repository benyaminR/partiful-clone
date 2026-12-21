import { z } from 'zod'

/** Another User who was Going to at least one of the same Events as the viewer. */
export const mutualSchema = z.object({
  id: z.uuid(),
  displayName: z.string(),
})

export type Mutual = z.infer<typeof mutualSchema>

/**
 * `GET /me/mutuals`: the signed-in User's Mutuals. `GET /events/:id/mutuals`: the Invite Picker, the signed-in
 * User's Mutuals who are not yet the Event's Host, a Cohost or a Guest. By display name.
 */
export const mutualsSchema = z.object({
  mutuals: z.array(mutualSchema),
})

export type Mutuals = z.infer<typeof mutualsSchema>

/** `POST /events/:id/invites`: the Mutuals a Host, a Cohost or (if allowed) a Guest invites to the Event. */
export const inviteMutualsRequestSchema = z.object({
  userIds: z.array(z.uuid({ error: 'Choose a Mutual' })).min(1, { error: 'Choose at least one Mutual' }),
})

export type InviteMutualsRequest = z.infer<typeof inviteMutualsRequestSchema>
