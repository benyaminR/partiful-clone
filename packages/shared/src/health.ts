import { z } from 'zod'

/** The API's answer to `GET /health`: whether it runs, and whether it reaches its database. */
export const healthResponseSchema = z.object({
  status: z.literal('ok'),
  database: z.enum(['ok', 'unreachable']),
})

export type HealthResponse = z.infer<typeof healthResponseSchema>
