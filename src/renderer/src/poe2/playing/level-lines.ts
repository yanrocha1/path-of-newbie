import type { BuildPhase } from '../../../../shared/poe2/build/phases'
import type { LevelNews, NewsOfSkill } from '../../../../shared/poe2/live/level-news'
import {
  MOST_LEVEL_LINES,
  type PlayingLevelLine,
  type PlayingLevelNews
} from '../../../../shared/poe2/windows/playing-level'
import { phaseName } from '../build/PhaseStrip'
import type { Poe2Texts } from '../i18n/texts'

/** What the last levels changed, in the lines the panel writes. Null when none can be written. */
export function levelLines(
  texts: Poe2Texts,
  news: LevelNews,
  phases: readonly BuildPhase[],
  /** The next point, as the panel writes it. */
  next: string | null,
  /** As the game writes the name of a gem. */
  inGame: (gem: string) => string
): PlayingLevelNews | null {
  const { t } = texts
  const { of, level, after, point, skills, stage } = news
  const bare = { skill: null, gem: null, detail: null }
  const namesOf = ({ supports }: NewsOfSkill): string =>
    supports.map(({ name }) => inGame(name)).join(', ')
  const ofSkill = (skill: NewsOfSkill): PlayingLevelLine => {
    const { name, isNew, supports } = skill
    const swapped = supports.flatMap(({ instead }) => (instead === null ? [] : [inGame(instead)]))
    const details = isNew
      ? [
          skill.level === null ? null : t('playGemUpTo', { n: skill.level }),
          supports.length > 0 ? t('playGemWith', { names: namesOf(skill) }) : null
        ]
      : [swapped.length > 0 ? t('playInsteadOf', { names: swapped.join(', ') }) : null]
    return {
      is: isNew ? 'skill' : 'support',
      name: isNew ? inGame(name) : namesOf(skill),
      skill: name,
      gem: isNew ? name : (supports[0]?.name ?? null),
      label: isNew
        ? t('playNewGem')
        : t(supports.length === 1 ? 'playNewSupport' : 'playNewSupports', { name: inGame(name) }),
      detail: details.filter((one) => one !== null).join(' · ') || null
    }
  }
  const began = phases.find(({ key }) => key === stage)
  const first: PlayingLevelLine[] = [
    ...(point && next !== null
      ? [{ ...bare, is: 'point', name: next, label: t('playNextPoint') } as const]
      : []),
    ...skills.map(ofSkill)
  ]
  const last: PlayingLevelLine[] = began
    ? [{ ...bare, is: 'stage', name: phaseName(texts, began), label: t('playNewStage') }]
    : []
  const lines = [...first.slice(0, MOST_LEVEL_LINES - last.length), ...last]
  return lines.length > 0
    ? {
        of,
        level,
        title: t(level - after > 1 ? 'playLevelsNews' : 'playLevelNews', { n: level }),
        lines,
        more: first.length + last.length - lines.length
      }
    : null
}
