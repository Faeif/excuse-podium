import pino from 'pino'

export function createLogger(level = process.env.LOG_LEVEL ?? 'info') {
  return pino({
    level,
    redact: {
      paths: [
        'req.headers.authorization',
        'req.headers.cookie',
        '*.password',
        '*.secret',
        '*.token',
        '*.apiKey',
      ],
      censor: '[REDACTED]',
    },
  })
}

export type Logger = ReturnType<typeof createLogger>
