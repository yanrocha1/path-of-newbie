import type { KeyProviderId } from '../../../shared/poe2/api-keys/providers'

/** The only places a key is ever sent to: each company's own (addresses not confirmed online). */
export const OFFICIAL_ADDRESSES: Record<KeyProviderId, string> = {
  deepseek: 'https://api.deepseek.com',
  openrouter: 'https://openrouter.ai/api/v1',
  google: 'https://generativelanguage.googleapis.com/v1beta'
}
