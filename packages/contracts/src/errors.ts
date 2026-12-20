import { z } from 'zod'

export const ApiErrorCode = z.enum([
  'BAD_REQUEST',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'CSRF_ORIGIN_MISMATCH',
  'NOT_FOUND',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
])
export type ApiErrorCode = z.infer<typeof ApiErrorCode>
