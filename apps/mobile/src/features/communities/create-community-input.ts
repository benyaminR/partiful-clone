import { createCommunityRequestSchema, type CreateCommunityRequest, type Visibility } from '@partiful-clone/shared'
import { readInput, type InputReading } from '@/features/auth/auth-input'

/** The Create Community form as the User filled it in. */
export interface CreateCommunityInput {
  name: string
  welcomeDescription: string
  visibility: Visibility
  location: string
}

/** The Community to create: a name is required; a blank welcome description or location is none. */
export const readCreateCommunityInput = (input: CreateCommunityInput): InputReading<CreateCommunityRequest> =>
  readInput(createCommunityRequestSchema, input)
