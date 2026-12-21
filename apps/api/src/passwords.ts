import bcrypt from 'bcryptjs'

const PASSWORD_HASH_ROUNDS = 10

/** A bcrypt hash of `password`, the only form a password is ever stored in. */
export const hashPassword = (password: string) => bcrypt.hash(password, PASSWORD_HASH_ROUNDS)

export const isPasswordCorrect = (password: string, passwordHash: string) => bcrypt.compare(password, passwordHash)
