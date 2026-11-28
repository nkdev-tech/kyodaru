import { ApiError } from '@google/genai'
import { captureException } from '@sentry/hono/cloudflare'
import { DrizzleQueryError } from 'drizzle-orm/errors'

function classify(e: unknown) {
  if (e instanceof ApiError) {
    return {
      label: 'Gemini API error',
      name: e.name,
      status: e.status,
      message: e.message,
    }
  }
  if (e instanceof DrizzleQueryError) {
    return {
      label: 'DB query failed',
      name: e.name,
      status: undefined,
      message: undefined,
    }
  }
  if (e instanceof Error) {
    return {
      label: 'Unexpected error',
      name: e.name,
      status: undefined,
      message: e.message,
    }
  }
  return {
    label: 'Unexpected error',
    name: undefined,
    status: undefined,
    message: undefined,
  }
}

export function errorLog(e: unknown) {
  const { label, name, status, message } = classify(e)

  captureException(new Error(label), {
    tags: { name, status: status === undefined ? undefined : String(status) },
  })

  console.error({
    name,
    message,
    status,
  })
}
