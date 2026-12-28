import { use, useEffect, useState } from 'react'
import type { ToGameLook, ToGameRequest } from '../../../../shared/poe2/to-game'
import { useText } from '../i18n/use-text'
import { CleanCard } from '../session-help/CleanNews'
import { useAfterAnswer } from '../session-help/use-after-answer'
import { useDialog } from '../shell/dialog'
import { NoticeShown } from '../shell/notice-shown'
import { useShellPlace } from '../shell/shell-place'
import type { TabId } from '../shell/tabs'
import { ToGameDialog } from './ToGameDialog'
import { chooseToGame, lookAgain, takeToGame, useToGame } from './to-game-store'
import '../styles/poe2-to-game.css'

/** Where the build is what the person looks at. */
const ABOUT_THE_BUILD: ReadonlySet<TabId> = new Set<TabId>(['playing', 'build', 'tree'])

/** One press; whatever still needs an answer goes on in the window of the button. */
function useTake(look: ToGameLook): {
  busy: boolean
  take: (to: ToGameRequest['to']) => () => void
} {
  const { t } = useText()
  const { open } = useDialog()
  const [busy, setBusy] = useState(false)
  const run = async (to: ToGameRequest['to']): Promise<void> => {
    setBusy(true)
    const saved = await takeToGame(look, to)
    setBusy(false)
    if (saved.status === 'saved' && saved.isInGame) {
      useToGame.setState({ taken: look.name })
    } else if (saved.status !== 'cancelled') {
      open({ title: t('toGame'), body: <ToGameDialog first={saved} /> })
    }
  }
  return { busy, take: (to) => () => void run(to) }
}

function Offer({ look }: { look: ToGameLook }): React.JSX.Element {
  const { t } = useText()
  const { busy, take } = useTake(look)
  const isShown = use(NoticeShown)
  useEffect(() => {
    if (isShown) {
      void chooseToGame('offered')
    }
  }, [isShown])
  return (
    <CleanCard
      icon="tree"
      title={t('toGameOffer')}
      lines={[t('toGameOfferGain'), ...(look.mayFollow ? [t('toGameOfferAlong')] : [])]}
      main={{ words: t('toGame'), press: take('game') }}
      other={{
        words: t('toGameNo'),
        press: () => void chooseToGame('no-offer').then(lookAgain)
      }}
      isQuestion
      isBusy={busy}
    />
  )
}

function Touched({ look, name }: { look: ToGameLook; name: string }): React.JSX.Element {
  const { t } = useText()
  const { busy, take } = useTake(look)
  return (
    <CleanCard
      icon="alert"
      title={t('toGameTouched')}
      lines={[t('toGameTouchedText', { name })]}
      main={{ words: t('toGameChoose'), press: take('same') }}
      other={{
        words: t('toGameLeave'),
        press: () => void chooseToGame('leave-file').then(lookAgain)
      }}
      isQuestion
      isBusy={busy}
    />
  )
}

/** The build inside the game: offered once, what to do there after it goes, and the question when
 *  somebody else changed its file. */
export function ToGameNotice(): React.JSX.Element | null {
  const { t } = useText()
  const { look, taken } = useToGame()
  const isHere = useShellPlace(({ tab }) => ABOUT_THE_BUILD.has(tab))
  const written = look?.written
  const isTouched = written?.isOld === true && written.follows && written.isTouched
  const about = isTouched ? 'touched' : look?.offers ? 'offer' : null
  const isAfter = useAfterAnswer(about)
  if (taken !== null) {
    return (
      <CleanCard
        icon="accept"
        title={t('toGameTaken')}
        lines={[t('toGameStepOne'), t('toGameStepTwo', { name: taken })]}
        main={{ words: t('toGameGotIt'), press: () => useToGame.setState({ taken: null }) }}
      />
    )
  }
  if (!look || !about || !isAfter || !isHere) {
    return null
  }
  return written && isTouched ? (
    <Touched look={look} name={written.fileName} />
  ) : (
    <Offer look={look} />
  )
}
