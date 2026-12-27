import type { PreloadApi } from '../../../../preload/api-types'
import { NO_COPIES } from '../../../../shared/poe2/copied-item'

/** The list as the app just opened: nothing was copied. */
export const pretendCopies: PreloadApi['poe2CopiedList'] = {
  get: async () => NO_COPIES,
  watch: async () => {},
  drop: async () => {},
  restart: async () => {},
  onChanged: () => () => {}
}
