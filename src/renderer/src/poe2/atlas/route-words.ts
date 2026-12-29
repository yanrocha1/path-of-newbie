import type { AtlasPackage, AtlasTree } from '../../../../shared/poe2/atlas'
import type { AtlasByLanguage } from '../../../../shared/poe2/atlas/atlas-ipc'
import { calledNames } from '../../../../shared/poe2/atlas-tools/atlas-words'
import { textsIn, type Poe2Texts, type TextKey } from '../i18n/texts'

/** What the app calls a tree; one with a hidden name goes by its place among the mechanics. */
export function treeName(
  t: Poe2Texts['t'],
  trees: readonly Pick<AtlasTree, 'id' | 'kind'>[],
  { id, kind, name }: Pick<AtlasTree, 'id' | 'kind' | 'name'>
): string {
  const at = trees.filter((one) => one.kind === 'mechanic').findIndex((one) => one.id === id)
  return kind === 'main' ? t('atlasMainTree') : name || t('atlasOtherTree', { n: at + 1 })
}

/** How many points a tree has, and of how many only where the file tells it. */
export const pointsSaid = (
  t: Poe2Texts['t'],
  { points, pointsUnknown }: Pick<AtlasTree, 'points' | 'pointsUnknown'>,
  has: number
): string =>
  pointsUnknown
    ? t(has === 1 ? 'pointCountOne' : 'pointCount', { n: has })
    : t('atlasCount', { n: has, total: points })

/** The one mechanic this message asks a route for, when a button of the app wrote it, in either
 *  language; null for any other message. */
export function treeAsked(words: string, { en, pt }: AtlasByLanguage): string | null {
  const said = words.trim()
  if (!said) {
    return null
  }
  const mechanics = pt.trees.filter(({ kind }) => kind === 'mechanic')
  const texts = [textsIn('pt'), textsIn('en')]
  const isOf = ({ id, name }: (typeof mechanics)[number], index: number): boolean =>
    texts.some(({ t }) =>
      [
        name.text,
        en.trees.find((one) => one.id === id)?.name.text ?? '',
        t('atlasOtherTree', { n: index + 1 })
      ].some(
        (one) =>
          t('atlasSayMechanic', { name: one }) === said ||
          t('atlasSayTreeBetter', { name: one }) === said
      )
    )
  return mechanics.find(isOf)?.id ?? null
}

/** Who each mechanic is for, by the icon its tree has in the data. The one the app does not know has
 *  no line. */
const FOR_WHOM: Readonly<Record<string, TextKey>> = {
  breach: 'atlasForBreach',
  delirium: 'atlasForDelirium',
  ritual: 'atlasForRitual',
  expedition: 'atlasForExpedition',
  abyss: 'atlasForAbyss',
  incursion: 'atlasForIncursion'
}

export const forWhom = ({ icon }: Pick<AtlasTree, 'icon'>): TextKey | undefined =>
  icon !== undefined && Object.hasOwn(FOR_WHOM, icon) ? FOR_WHOM[icon] : undefined

const plain = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

const WANTS = /\b(?:mont|cri[ae]|faz|faca|quero|make|build|create|want|plan)/
const ROUTE = /\b(?:atlas|rota|route)\b/

/** A question that asks for a route and does not say of which mechanic. */
export function asksWithoutMechanic(
  question: string,
  both: Readonly<Record<string, AtlasPackage>>
): boolean {
  const words = plain(question)
  const names = Object.values(both)
    .flatMap(({ trees }) => trees)
    .filter(({ kind }) => kind === 'mechanic')
    .flatMap(({ name, icon }) => [plain(name.text), ...calledNames(icon)])
  return (
    WANTS.test(words) && ROUTE.test(words) && !names.some((name) => name && words.includes(name))
  )
}
