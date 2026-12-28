import type { ApiErrorCode } from '@ep/contracts'
import type { ContentfulStatusCode } from 'hono/utils/http-status'

export class AppError extends Error {
  readonly status: ContentfulStatusCode
  readonly code: ApiErrorCode
  readonly headers: Readonly<Record<string, string>> | undefined

  constructor(
    status: ContentfulStatusCode,
    code: ApiErrorCode,
    message?: string,
    headers?: Record<string, string>,
  ) {
    super(message ?? code)
    this.status = status
    this.code = code
    this.headers = headers
  }
}
