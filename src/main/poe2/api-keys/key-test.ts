import type { KeyTestResult } from '../../../shared/poe2/api-keys/api-keys'
import type { KeyProviderId } from '../../../shared/poe2/api-keys/providers'
import { OFFICIAL_ADDRESSES } from './official-addresses'

export const LONGEST_TEST_MS = 20_000
const MOST_READ = 20_000

type Fetch = (url: string, init: RequestInit) => Promise<Response>

/** The smallest question there is: one word in and hardly any out. */
function question(provider: KeyProviderId, key: string, model: string): [string, RequestInit] {
  const address = OFFICIAL_ADDRESSES[provider]
  const [url, headers, body] =
    provider === 'google'
      ? [
          `${address}/models/${encodeURIComponent(model)}:generateContent`,
          { 'x-goog-api-key': key },
          {
            contents: [{ role: 'user', parts: [{ text: 'Hi' }] }],
            generationConfig: { maxOutputTokens: 16 }
          }
        ]
      : [
          `${address}/chat/completions`,
          { authorization: `Bearer ${key}` },
          { model, max_tokens: 16, stream: false, messages: [{ role: 'user', content: 'Hi' }] }
        ]
  return [
    url,
    {
      method: 'POST',
      // Followed, it would hand the key to another address.
      redirect: 'error',
      headers: { ...headers, 'content-type': 'application/json' },
      body: JSON.stringify(body)
    }
  ]
}

/** What the provider's answer means to the person. */
export function readTestAnswer(status: number, words: string): KeyTestResult {
  if (status >= 200 && status < 300) {
    // OpenRouter can say 200 and put the provider's refusal inside.
    const inside = /"error"\s*:\s*\{[^]*?"code"\s*:\s*(\d{3})/.exec(words)?.[1]
    return inside ? readTestAnswer(Number(inside), '') : 'works'
  }
  if (
    status === 402 ||
    /insufficient[\s_](?:balance|credit|funds)|billing[^"]{0,40}(?:disabled|not enabled)/i.test(
      words
    )
  ) {
    return 'noCredit'
  }
  if (status === 401 || /api[\s_]key[\s_](?:not[\s_]valid|invalid)|invalid[\s_]api/i.test(words)) {
    return 'wrongKey'
  }
  if (status === 429) {
    return 'limit'
  }
  if (status === 403) {
    return 'wrongKey'
  }
  if (status === 404) {
    return 'noModel'
  }
  return status >= 500 ? 'busy' : 'failed'
}

/** One question, straight to the company's own address and never again by itself. */
export async function testKey(input: {
  provider: KeyProviderId
  key: string
  /** As the provider names it, without OpenCode's name of the provider. */
  model: string
  fetch: Fetch
  timeoutMs?: number
}): Promise<KeyTestResult> {
  const { provider, key, model, fetch, timeoutMs = LONGEST_TEST_MS } = input
  const signal = AbortSignal.timeout(timeoutMs)
  try {
    const [url, init] = question(provider, key, model)
    const response = await fetch(url, { ...init, signal })
    return readTestAnswer(response.status, (await response.text()).slice(0, MOST_READ))
  } catch {
    // Unsaid even in the log: an error of the network layer may carry the headers.
    return signal.aborted ? 'slow' : 'offline'
  }
}
