import type { Poe2BuildErrorCode } from '../../../../shared/poe2/build'
import type { TextKey } from '../i18n/use-text'

export const BUILD_ERRORS: Record<Poe2BuildErrorCode, TextKey> = {
  'invalid-code': 'buildInvalid',
  'poe1-build': 'buildPoe1',
  'unknown-version': 'buildVersion',
  'bad-file': 'buildBadFile',
  'too-large': 'buildTooLarge',
  'link-not-accepted': 'buildLink',
  offline: 'buildOffline',
  'site-unreachable': 'buildSite',
  'not-saved': 'buildNotSaved',
  'too-many': 'buildTooMany'
}
