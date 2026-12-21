import { z } from 'zod'

/** Another User as the Block List and the Opt-Out List show them. */
const listedUserSchema = z.object({
  id: z.uuid(),
  displayName: z.string(),
})

/** `GET /me/blocks`: the signed-in User's Block List, the Users they Block, by display name. */
export const blockListSchema = z.object({
  blockedUsers: z.array(listedUserSchema),
})

export type BlockList = z.infer<typeof blockListSchema>

/** `GET /me/opt-outs`: the signed-in User's Opt-Out List, the Hosts whose invites they get no more, by display name. */
export const optOutListSchema = z.object({
  hosts: z.array(listedUserSchema),
})

export type OptOutList = z.infer<typeof optOutListSchema>
