import { z } from 'zod'

export const ApiErrorCode = z.enum([
  'BAD_REQUEST',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'WRONG_PASSWORD',
  'CSRF_ORIGIN_MISMATCH',
  'NOT_FOUND',
  'ROOM_NOT_FOUND',
  'ROOM_FULL',
  'ROOM_LOCKED',
  'ROOM_KICKED',
  'INVALID_ROOM_TOKEN',
  'QUOTA_EXCEEDED',
  'CONTENT_REFUSED',
  'ADULTS_ONLY',
  'PART_LOCKED',
  'PICTURE_GONE',
  'ALREADY_VOTED',
  'INVALID_PHASE',
  'RATE_LIMITED',
  'MIC_REQUIRED',
  'INTERNAL_ERROR',
])
export type ApiErrorCode = z.infer<typeof ApiErrorCode>
