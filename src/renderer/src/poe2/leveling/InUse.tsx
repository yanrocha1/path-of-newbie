import { useId, useState } from 'react'
import type {
  LevelingAct,
  LevelingLink,
  LevelingSkill,
  LevelingUnknown
} from '../../../../shared/poe2/leveling'
import { useTipPiece } from '../game-tip/use-tip-anchor'
import type { TextKey } from '../i18n/texts'
import { useText } from '../i18n/use-text'
import { GemStone } from '../shell/GemStone'
import { imageNamed } from '../shell/item-images'
import { Button } from '../system/Button'
import { isDone } from './road-plan'
import type { LevelingWords } from './step-words'

/** More of them would all weigh the same; the rest is one click away. */
const MOST_SKILLS = 3
const UNKNOWN = {
  gems: 'levelNoGems',
  pieces: 'levelNoPieces',
  points: 'levelNoPoints'
} as const satisfies Record<LevelingUnknown, TextKey>

function Stone(props: {
  link: LevelingLink
  waits: boolean
  support?: boolean
  label: string
}): React.JSX.Element {
  const { link, waits, support = false, label } = props
  const piece = useTipPiece({ kind: 'gem', name: link.gem })
  return (
    <span className="lv-stone" data-waits={waits || undefined} {...piece} aria-label={label}>
      <GemStone name={link.gem} image={imageNamed(link.gem)} support={support} />
    </span>
  )
}

function Skill(props: {
  skill: LevelingSkill
  waits: (link: LevelingLink) => boolean
  words: LevelingWords
}): React.JSX.Element {
  const { skill, waits, words } = props
  const { t } = useText()
  const said = (link: LevelingLink): string =>
    waits(link) ? `${words.gem(link.gem)}, ${t('levelNotYet')}` : words.gem(link.gem)
  return (
    <li className="lv-skill" data-waits={waits(skill) || undefined}>
      <Stone link={skill} waits={waits(skill)} label={said(skill)} />
      <div>
        <b>{words.gem(skill.gem)}</b>
        <span className="lv-supports">
          {skill.supports.map((link) => (
            <Stone key={link.gem} link={link} waits={waits(link)} support label={said(link)} />
          ))}
        </span>
      </div>
    </li>
  )
}

/** The skills of the act, each with its supports under it. What waits for a later step is dim. */
export function InUse(props: { act: LevelingAct; words: LevelingWords }): React.JSX.Element | null {
  const { act, words } = props
  const { t } = useText()
  const [all, setAll] = useState(false)
  const label = useId()
  const waiting = new Set(act.steps.filter((step) => !isDone(step)).map(({ id }) => id))
  const waits = ({ step }: LevelingLink): boolean => step !== null && waiting.has(step)
  const skills = act.skills.toSorted((a, b) => Number(b.main) - Number(a.main))
  const shown = all ? skills : skills.slice(0, MOST_SKILLS)
  const rest = skills.length - MOST_SKILLS
  if (skills.length === 0) {
    const [first] = act.unknown
    return first ? <p className="lv-unknown">{t(UNKNOWN[first])}</p> : null
  }
  return (
    <div className="lv-in-use">
      <span id={label}>{t('levelInUse')}</span>
      <ul className="lv-skills" aria-labelledby={label}>
        {shown.map((skill) => (
          <Skill key={skill.gem} skill={skill} waits={waits} words={words} />
        ))}
      </ul>
      {rest > 0 ? (
        <Button
          kind="word"
          aria-expanded={all}
          aria-label={t(all ? 'levelLess' : 'levelMoreGems', { n: rest })}
          onClick={() => setAll(!all)}
        >
          {all ? t('levelLess') : `+${rest}`}
        </Button>
      ) : null}
    </div>
  )
}
