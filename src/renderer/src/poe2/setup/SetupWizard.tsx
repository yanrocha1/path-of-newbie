import { useEffect, useRef, useState } from 'react'
import { meetAgent } from '../agent/just-thought'
import { AI_GUIDES } from '../ai/ai-guide'
import { keyStepWords } from '../api-keys/key-words'
import { aiById } from '../ai/ai-registry'
import { useProgramDownload } from '../ai/use-program-download'
import { BringPlace } from '../bring/BringPlace'
import { startBring } from '../bring/bring-store'
import { AccountStep } from '../chat/AccountStep'
import { ConnectorStep } from '../chat/ConnectorStep'
import { useAccount, useNoticedProgress, type Account } from '../chat/use-account'
import { useText, type TextKey } from '../i18n/use-text'
import { pickAi, updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { useDialog } from '../shell/dialog'
import { Icon } from '../shell/Icon'
import { useShellPlace } from '../shell/shell-place'
import { Button } from '../system/Button'
import { ScreenTitle } from '../system/ScreenTitle'
import { Tabs } from '../system/Tabs'
import { applyDraft, forgetDraft } from '../ready-to-play/ready-draft'
import { ReadyToPlayStep } from '../ready-to-play/ReadyStep'
import { shownThings, type Known, type ShownThing, type ThingId } from '../ready-to-play/things'
import { useKnownThings } from '../ready-to-play/use-things'
import {
  countedStep,
  type CountedStep,
  isSolved,
  setupPath,
  stepAfter,
  stepAfterSkipping,
  stepBefore,
  type SetupStep,
  type Solved
} from './setup-path'
import { ToldThings, useTold, type Told } from '../told/ToldThings'
import { AiStep } from './AiStep'
import { Basics } from './Basics'
import { BotStep } from './BotStep'
import { SetupPage, SetupScreen, titleParts } from './SetupScreen'
import { WantStep } from './WantStep'
import { ReadyStep, type ConnectionProps } from './ReadyStep'
import { useSetupMoves } from './use-setup-moves'

export type { SetupStep } from './setup-path'

const TITLES: Record<SetupStep, TextKey> = {
  want: 'setupWant',
  ai: 'setupAi',
  connector: 'setupConnector',
  account: 'setupAccount',
  bot: 'setupBot',
  character: 'setupCharacter',
  told: 'setupTold',
  play: 'setupPlay',
  ready: 'setupReady'
}
/** The bots and the fields for a build say it themselves. */
const NOTES: Record<Exclude<SetupStep, 'bot' | 'character'>, TextKey> = {
  want: 'setupWantNote',
  ai: 'setupAiNote',
  connector: 'noAppNeeded',
  account: 'passwordText',
  told: 'toldBoth',
  play: 'setupPlayNote',
  ready: 'setupReadyNote'
}
const TRAIL: readonly { id: CountedStep; name: TextKey }[] = [
  { id: 'ai', name: 'trailAi' },
  { id: 'bot', name: 'trailBot' },
  { id: 'character', name: 'trailBuild' }
]
/** Long enough to read that it worked before the next screen. */
const SOLVED_PAUSE_MS = 1_400

function CharacterStep(props: { hasAi: boolean; onAsked: () => void }): React.JSX.Element {
  useEffect(startBring, [])
  return <BringPlace {...props} />
}

function Solution({ text }: { text: string }): React.JSX.Element {
  return (
    <p className="solution" role="status">
      <Icon name="accept" size={30} />
      {text}
    </p>
  )
}

/** The search for prices was told and turned off in the step before. */
const isAskedInPlay = ({ id }: ShownThing): boolean => id !== 'value'

type PlayStep = {
  known: Known
  things: readonly ShownThing[]
  failed: readonly ThingId[]
  disabled: boolean
}

function StepBody(
  props: ConnectionProps & {
    step: SetupStep
    account: Account
    onNext: () => void
    onWithoutAi: () => void
    /** Pressed to create the bot with no name yet. */
    lacksName: boolean
    onAsked: () => void
    play: PlayStep
    has: Told
  }
): React.JSX.Element {
  const { t } = useText()
  const { step, ai, account, solved, withoutAi } = props
  const things = props.play.things.filter(isAskedInPlay)
  switch (step) {
    case 'want':
      return <WantStep onWant={props.onNext} onLater={props.onWithoutAi} />
    case 'bot':
      return <BotStep problem={props.lacksName} onDone={props.onNext} />
    case 'ai':
      return <AiStep ai={ai} />
    case 'character':
      return (
        <CharacterStep
          hasAi={solved.connector && solved.account && !withoutAi}
          onAsked={props.onAsked}
        />
      )
    case 'connector':
      return account.installed === null ? (
        <p role="status">{t('lookingForConnector')}</p>
      ) : solved.connector ? (
        <Solution text={t('connectorHere', { ai: ai.name })} />
      ) : (
        <ConnectorStep
          ai={ai}
          autoStart
          onReplaced={account.notice === 'outdated' ? account.checkAgain : undefined}
        />
      )
    case 'account':
      return solved.account ? (
        <Solution text={t(ai.account === 'key' ? 'keyHere' : 'accountHere', { ai: ai.name })} />
      ) : (
        <AccountStep ai={ai} account={account} />
      )
    case 'ready':
      return <ReadyStep ai={ai} solved={solved} withoutAi={withoutAi} things={things} />
    case 'told':
      return <ToldThings has={props.has} />
    case 'play':
      return <ReadyToPlayStep {...props.play} things={things} />
  }
}

export function SetupWizard(props: {
  /** Reopens one piece from the preferences instead of the whole way. */
  only: SetupStep | null
  onDone: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { ai: aiId, aiLater, character, agentFace, agentName } = usePoe2Preferences()
  const { open: openDialog } = useDialog()
  const [cameWithoutAi] = useState(aiLater)
  const ai = aiById(aiId)
  const account = useAccount(ai)
  const { cancel: cancelDownload } = useProgramDownload(ai)
  const has = useTold()
  const solved: Solved = {
    told: !has.price && !has.count,
    connector: account.installed === true && account.notice !== 'outdated',
    account: account.signedIn && account.notice !== 'connecting'
  }
  const path = setupPath(ai, props.only)
  const [step, setStep] = useState<SetupStep>(props.only ?? 'want')
  /** Said that they want none for now: nothing is downloaded, and nothing is left to finish. */
  const withoutAi = aiLater && !props.only
  /** What the way steps over: without an AI, all that is about one, until they choose again. */
  const settled = { ...solved, withoutAi: withoutAi && countedStep(step) !== 'ai' }
  const position = path.indexOf(step)
  const nowSolved = isSolved(step, solved)
  useNoticedProgress(ai, (step === 'connector' || step === 'account') && !nowSolved)

  const known = useKnownThings()
  const things = shownThings(known)
  const [failed, setFailed] = useState<readonly ThingId[]>([])
  const [isTurning, setTurning] = useState(false)
  /** Asked the AI about the build: after this step comes the conversation. */
  const [hasAsked, setAsked] = useState(false)
  const [lacksName, setLacksName] = useState(false)
  useEffect(() => forgetDraft, [])

  const finish = (): void => {
    // What still waits for the person goes on in the app.
    useShellPlace.setState({ bringing: false })
    if (!props.only) {
      meetAgent()
    }
    updatePreferences({ setupDone: true, ...(props.only ? {} : { readyToPlaySeen: true }) })
    props.onDone()
  }
  const go = (next: SetupStep | null): void => (next ? setStep(next) : finish())
  /** One that could not be turned on is said once, and does not hold the person here. */
  const goOnToPlay = async (): Promise<void> => {
    setTurning(true)
    const notDone = await applyDraft(things.filter(isAskedInPlay))
    setTurning(false)
    setFailed(notDone)
    if (notDone.length === 0 || failed.length > 0) {
      go(hasAsked ? null : stepAfter(path, step, settled))
    }
  }
  const advance = (): void => {
    if (step === 'play') {
      void goOnToPlay()
      return
    }
    if (step === 'bot' && !agentName.trim()) {
      setLacksName(true)
      document.querySelector<HTMLInputElement>('.setup-bot input:not([type])')?.focus()
      return
    }
    if (step === 'ai') {
      pickAi(aiId)
    }
    go(stepAfter(path, step, settled))
  }
  /** One already connected stays the AI in use: there is nothing to leave for later. */
  const canLeaveAi =
    step === 'ai' && props.only !== null && cameWithoutAi && !(solved.connector && solved.account)
  const leaveAi = (): void => {
    updatePreferences({ aiLater: true })
    go(stepAfter(path, step, { ...solved, withoutAi: true }))
  }
  /** Leaving without finishing: nothing of it keeps running behind another screen. */
  const abandon = (): void => {
    if (step === 'account' && account.notice === 'connecting') {
      account.cancel()
    }
    if (step === 'connector' && !solved.connector) {
      cancelDownload()
    }
  }
  const returnTo = (prior: SetupStep): void => {
    abandon()
    setStep(prior)
  }

  // Moves on by itself only when it was solved with the person watching, not when they came back.
  const watched = useRef<SetupStep | null>(null)
  const advanceNow = useRef(advance)
  useEffect(() => {
    advanceNow.current = advance
  })
  useEffect(() => {
    if (step !== 'connector' && step !== 'account') {
      watched.current = null
    } else if (!nowSolved) {
      watched.current = step
    } else if (watched.current === step) {
      const timer = setTimeout(() => advanceNow.current(), SOLVED_PAUSE_MS)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [step, nowSolved])

  const screen = useRef<HTMLDivElement>(null)
  useSetupMoves(screen, position)
  const first = useRef(true)
  useEffect(() => {
    // A new screen is read from its title; the very first one leaves the focus alone.
    if (!first.current) {
      const heading = screen.current?.querySelector('h1')
      heading?.setAttribute('tabindex', '-1')
      heading?.focus()
    }
    first.current = false
  }, [step])

  const missing = path.filter(
    (entry) => (entry === 'connector' || entry === 'account') && !isSolved(entry, solved)
  )
  const [named, note] = keyStepWords(step, ai) ?? [
    TITLES[step],
    step === 'bot' || step === 'character'
      ? null
      : step === 'told' && !(has.price && has.count)
        ? 'toldOne'
        : NOTES[step]
  ]
  const title = step === 'ready' && missing.length > 0 && !withoutAi ? 'setupAlmostReady' : named
  const prior = stepBefore(path, step, settled)
  const last = stepAfter(path, step, settled) === null
  const skips =
    ((step === 'connector' || step === 'account') && !nowSolved) ||
    (step === 'character' && character === 'none' && !props.only)
  const open = countedStep(step)
  const behind = TRAIL.findIndex(({ id }) => id === open)
  /** The second press of a double click falls on the next screen, which nobody read yet. */
  const once =
    (act: () => void) =>
    ({ detail }: React.MouseEvent): void => {
      if (detail <= 1) {
        act()
      }
    }
  const skip = (): void => {
    if (step === 'account') {
      abandon()
    }
    go(stepAfterSkipping(path, step, settled))
  }
  return (
    <SetupScreen
      ref={screen}
      step={step}
      painting={step === 'character' ? 'table' : 'camp'}
      bot={step === 'bot' ? agentFace : null}
      aside={
        props.only ? null : (
          <Button
            kind="word"
            onClick={() => openDialog({ title: t('setupBasics'), body: <Basics /> })}
          >
            {t('setupBasics')}
          </Button>
        )
      }
    >
      <SetupPage
        key={step}
        footer={
          step === 'want' ? null : (
            <>
              <Button
                kind={skips ? 'plain' : 'main'}
                disabled={isTurning}
                onClick={once(skips ? skip : advance)}
              >
                {t(
                  skips
                    ? 'skip'
                    : step === 'bot'
                      ? 'botCreate'
                      : props.only && last
                        ? 'done'
                        : step === 'ready'
                          ? 'start'
                          : step === 'play'
                            ? 'readyGo'
                            : 'next'
                )}
              </Button>
              {step === 'bot' ? <Button onClick={once(skip)}>{t('notNow')}</Button> : null}
              {canLeaveAi ? <Button onClick={leaveAi}>{t('goWithoutAi')}</Button> : null}
              {prior && step !== 'bot' ? (
                <Button kind="word" onClick={() => returnTo(prior)}>
                  {t('back')}
                </Button>
              ) : null}
            </>
          )
        }
      >
        {props.only ? null : (
          <Tabs
            label={t('trail')}
            open={open}
            tabs={TRAIL.map(({ id, name }, at) => ({
              id,
              name: t(name),
              done: at < behind && !(withoutAi || (id === 'ai' && missing.length > 0)),
              // What was stepped over without an AI opens again from the first question.
              disabled: at > behind || (id === 'bot' && at < behind && withoutAi)
            }))}
            onOpen={(id) => {
              if (id !== open) {
                returnTo(id === 'ai' ? 'want' : id)
              }
            }}
          />
        )}
        <ScreenTitle long={step !== 'want'} overPicture {...titleParts(t(title, { ai: ai.name }))}>
          {note ? (
            <p>{t(step === 'connector' && AI_GUIDES[ai.id].byHand ? 'byHandNote' : note)}</p>
          ) : null}
        </ScreenTitle>
        <div className="setup-body">
          <StepBody
            step={step}
            ai={ai}
            account={account}
            solved={solved}
            withoutAi={withoutAi}
            lacksName={lacksName && !agentName.trim()}
            onNext={advance}
            onWithoutAi={leaveAi}
            onAsked={() => {
              if (props.only) {
                finish()
              } else {
                setAsked(true)
                setStep(stepAfter(path, 'character', solved) ?? 'play')
              }
            }}
            play={{ known, things, failed, disabled: isTurning }}
            has={has}
          />
        </div>
      </SetupPage>
    </SetupScreen>
  )
}
