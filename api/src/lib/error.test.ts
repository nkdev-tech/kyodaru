import { ApiError } from '@google/genai'
import { captureException } from '@sentry/hono/cloudflare'
import { DrizzleQueryError } from 'drizzle-orm/errors'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { errorLog } from './error'

vi.mock('@sentry/hono/cloudflare', () => ({ captureException: vi.fn() }))
const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

const RAW_TEXT = '頭が痛くて今日もだるい'
const SUMMARY = '頭痛でだるい'

describe('errorLog', () => {
  beforeEach(() => vi.clearAllMocks())

  it('DrizzleQueryError の params に含まれる raw_text / summary を Sentry に送らない', () => {
    const e = new DrizzleQueryError(
      'insert into entries (raw_text, summary) values (?, ?)',
      [RAW_TEXT, SUMMARY],
      new Error(`failed: ${RAW_TEXT}`),
    )

    errorLog(e)

    const sent = JSON.stringify(vi.mocked(captureException).mock.calls)
    expect(sent).not.toContain(RAW_TEXT)
    expect(sent).not.toContain(SUMMARY)
  })

  it('元の例外オブジェクトを Sentry に渡さない', () => {
    const e = new Error('boom')

    errorLog(e)

    expect(captureException).toHaveBeenCalledTimes(1)
    expect(vi.mocked(captureException).mock.calls[0][0]).not.toBe(e)
  })

  it('Gemini の ApiError は種別とステータスがタグに付く', () => {
    const e = new ApiError({ message: 'quota exceeded', status: 429 })

    errorLog(e)

    const [sent, hint] = vi.mocked(captureException).mock.calls[0]
    expect((sent as Error).message).toBe('Gemini API error')
    expect(hint).toMatchObject({
      tags: { name: 'ApiError', status: '429' },
    })
  })

  it('通常の Error でも Sentry に送られる', () => {
    errorLog(new Error('boom'))

    const [sent, hint] = vi.mocked(captureException).mock.calls[0]
    expect((sent as Error).message).toBe('Unexpected error')
    expect(hint).toMatchObject({ tags: { name: 'Error' } })
  })

  it('DrizzleQueryError のとき console.error に raw_text / summary を出さない', () => {
    const e = new DrizzleQueryError(
      'insert into entries (raw_text, summary) values (?, ?)',
      [RAW_TEXT, SUMMARY],
      new Error(`failed: ${RAW_TEXT}`),
    )

    errorLog(e)

    const logged = JSON.stringify(consoleError.mock.calls)
    expect(logged).not.toContain(RAW_TEXT)
    expect(logged).not.toContain(SUMMARY)
  })

  it('ApiError の console.error には従来どおり name / message / status を出す', () => {
    errorLog(new ApiError({ message: 'quota exceeded', status: 429 }))

    expect(consoleError).toHaveBeenCalledWith({
      name: 'ApiError',
      message: 'quota exceeded',
      status: 429,
    })
  })
})
