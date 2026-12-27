import type { PreloadApi } from '../../../../preload/api-types'

/** Without an address, and with nothing to show: no report leaves a picture. */
export const pretendReport: PreloadApi['poe2Report'] = {
  preview: async () => ({ ok: false, reason: 'refused' }),
  save: async () => 'cancelled',
  canSend: async () => false,
  send: async () => 'refused'
}
