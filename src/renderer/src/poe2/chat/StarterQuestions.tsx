import { useMemo } from 'react'
import { useBuild } from '../build/current-build'
import { useOwnLevel, useShownCharacter } from '../build/shown-character'
import { useCheckNotices } from '../check-up/use-check-notices'
import { POE2_APP_IDENTITY } from '../../../../shared/poe2/app-identity'
import { askAboutCopied, askForAlike, mayServe } from '../copied-item/copied-question'
import { useLastCopied } from '../copied-item/last-copied'
import { useGameWords } from '../game-tip/use-game-words'
import { useText } from '../i18n/use-text'
import { useLive as useLog } from '../live/live-store'
import { isOffered, useFallen } from '../playing/fallen-offer'
import { useIsInGame } from '../playing/live-character'
import { mainSkill } from '../playing/main-skill'
import { Icon } from '../shell/Icon'
import { startersFor } from './starters'

/** Ready questions for an empty conversation. They only fill the field; the person sends. */
export function Starters({ onPick }: { onPick: (question: string) => void }): React.JSX.Element {
  const texts = useText()
  const { t } = texts
  const words = useGameWords()
  const character = useShownCharacter()
  const isInGame = useIsInGame()
  const log = useLog(({ state }) => state)
  const answered = useFallen((state) => state.answered)
  const ownLevel = useOwnLevel()
  const card = useLastCopied((state) => state.card)
  const notices = useCheckNotices()
  const build = useBuild((state) => state.build)
  const selection = useBuild((state) => state.selection)
  const isExample = character?.example === true
  const starters = useMemo(() => {
    const own = character && !isExample
    const notice = own ? notices?.[0] : undefined
    const skill = own && build && selection ? mainSkill(build, selection.skillSetId) : null
    return startersFor({
      hasCharacter: character !== null,
      died: isInGame && isOffered(log?.death, answered),
      levelled: own && isInGame && log?.levelNews ? ownLevel : null,
      copied: own && card && mayServe(card) ? askAboutCopied(card, texts) : null,
      alike: card && POE2_APP_IDENTITY.tradeValues ? askForAlike(card, texts) : null,
      level: own ? (ownLevel ?? character.level) : null,
      lack: notice ? { title: notice.title, question: notice.question } : null,
      isChaosImmune: character?.facts?.chaosImmune === true,
      skill: skill && words.name('gems', skill.name)
    })
  }, [
    character,
    isExample,
    isInGame,
    log,
    answered,
    ownLevel,
    card,
    texts,
    notices,
    build,
    selection,
    words
  ])
  return (
    <div className="starters">
      {starters.map(({ icon, text, question }) => {
        const said = 'said' in text ? text.said : t(text.key, text.values)
        return (
          <button key={said} type="button" onClick={() => onPick(question ?? said)}>
            <Icon name={icon} size={18} />
            <span>{said}</span>
            <Icon name="arrow" size={16} />
          </button>
        )
      })}
    </div>
  )
}
