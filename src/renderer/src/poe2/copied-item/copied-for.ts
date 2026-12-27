import type { CopiedResult } from '../../../../shared/poe2/copied-item'
import { artFor, artName } from '../art/class-art'
import type { Poe2Texts } from '../i18n/texts'

const artNameOf = (of: { className: string; ascendancy: string | null }): string => {
  const id = artFor('class', of)
  return id ? artName(id) : of.className
}

/** Whom the answer is for, in a few words. */
export function sayFor({ of }: CopiedResult, { t }: Poe2Texts): string | null {
  if (!of) {
    return null
  }
  if (of.is === 'build') {
    return t('copiedByOpen', { build: of.name || artNameOf(of) || t('yourBuild') })
  }
  const character = [
    of.className && artName(of.className),
    of.level !== null && t('level', { n: of.level }).toLowerCase()
  ]
    .filter(Boolean)
    .join(', ')
  return character ? t('copiedForCharacter', { character }) : t('copiedForUnnamed')
}
