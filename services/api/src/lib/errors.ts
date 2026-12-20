import type { ApiErrorCode } from '@ep/contracts'
import type { ContentfulStatusCode } from 'hono/utils/http-status'

export class AppError extends Error {
  readonly status: ContentfulStatusCode
  readonly code: ApiErrorCode

  constructor(status: ContentfulStatusCode, code: ApiErrorCode, message?: string) {
    super(message ?? code)
    this.status = status
    this.code = code
  }
}
