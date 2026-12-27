import type { BuildPath, PathChange, PathPiece, PathSince } from '../../../../shared/poe2/paths'
import type { GameWords } from '../../../../shared/poe2/game-language'
import { phaseName } from '../build/PhaseStrip'
import type { Poe2Texts, TextKey } from '../i18n/use-text'
import { SLOT_WORDS } from '../live/slot-words'
import { pieceName } from '../swap/piece-in-game'

type Says = Pick<Poe2Texts, 't'>

export const pathTitle = ({ t }: Says, { kind, name }: Pick<BuildPath, 'kind' | 'name'>): string =>
  kind === 'original'
    ? t('pathOriginal')
    : name || t(kind === 'swaps' ? 'pathSwaps' : 'pathUnnamed')

export const sinceSaid = (text: Says, since: PathSince): string =>
  text.t('pathSince', { phase: phaseName(text, since) })

function wentAndCame({ t }: Says, out: string, into: string): string {
  return out && into
    ? t('pathGives', { out, in: into })
    : out
      ? t('pathOut', { name: out })
      : t('pathIn', { name: into })
}

/** One line of what a path has unlike the original, in the names of the person's game. */
export function changeSaid(text: Says, change: PathChange, words: GameWords): string {
  const { t } = text
  const piece = (one: PathPiece | null): string => (one ? pieceName(one, 'item', words) : '')
  switch (change.kind) {
    case 'ascendancy':
      return wentAndCame(
        text,
        change.out === 'None' ? '' : change.out,
        change.in === 'None' ? '' : change.in
      )
    case 'item': {
      const where: TextKey | null =
        change.slot === 'Jewel'
          ? 'pathJewel'
          : change.slot in SLOT_WORDS
            ? SLOT_WORDS[change.slot as keyof typeof SLOT_WORDS]
            : null
      const what = wentAndCame(text, piece(change.out), piece(change.in))
      return where ? t('pathInSkill', { skill: t(where), what }) : what
    }
    case 'skill':
      return wentAndCame(
        text,
        change.out ? words.name('gems', change.out) : '',
        change.in ? words.name('gems', change.in) : ''
      )
    case 'support': {
      const names = (all: readonly string[]): string =>
        all.map((name) => words.name('gems', name)).join(', ')
      return t('pathInSkill', {
        skill: words.name('gems', change.skill),
        what: wentAndCame(text, names(change.out), names(change.in))
      })
    }
    case 'points':
      return t(
        change.out === 0 ? 'pathPointsIn' : change.in === 0 ? 'pathPointsOut' : 'pathPointsBoth',
        { out: change.out, in: change.in }
      )
  }
}
