import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { meetAgent } from '../agent/just-thought'
import { AiName } from '../ai/AiName'
import { AI_GUIDES } from '../ai/ai-guide'
import { keyStepWords } from '../api-keys/key-words'
import { aiById, AIS } from '../ai/ai-registry'
import { useProgramDownload } from '../ai/use-program-download'
import { artUrl, type ArtId } from '../art/class-art'
import { BringTalk } from '../bring/BringTalk'
import { useBring } from '../bring/bring-state'
import { closeGuide, noButton, wentOutside } from '../bring/bring-guide'
import { closeBring, startBring } from '../bring/bring-store'
import { GuideBeside } from '../browser/GuideBeside'
import { AccountStep } from '../chat/AccountStep'
import { ConnectorStep } from '../chat/ConnectorStep'
import { useAccount, useNoticedProgress, type Account } from '../chat/use-account'
import { useText, type TextKey } from '../i18n/use-text'
import { pickAi, updatePreferences, usePoe2Preferences } from '../preferences/preferences-store'
import { Brand } from '../shell/Brand'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import { applyDraft, forgetDraft } from '../ready-to-play/ready-draft'
import { ReadyToPlayStep } from '../ready-to-play/ReadyStep'
import { shownThings, type Known, type ShownThing, type ThingId } from '../ready-to-play/things'
import { useKnownThings } from '../ready-to-play/use-things'
import { ChoiceCards } from './ChoiceCards'
import {
  countedPath,
  countedStep,
  isSolved,
  setupPath,
  stepAfter,
  stepAfterSkipping,
  stepBefore,
  type SetupStep,
  type Solved
} from './setup-path'
import { LanguageStep } from './LanguageStep'
import { NameStep } from './NameStep'
import { ReadyStep, type ConnectionProps } from './ReadyStep'
import { SetupTrail } from './SetupTrail'
import { useSetupMoves } from './use-setup-moves'
import '../styles/poe2-setup.css'

export type { SetupStep } from './setup-path'

const TITLES: Record<SetupStep, TextKey> = {
  name: 'setupName',
  language: 'setupLanguage',
  spoilers: 'setupSpoilers',
  character: 'setupCharacter',
  ai: 'setupAi',
  connector: 'setupConnector',
  account: 'setupAccount',
  play: 'setupPlay',
  ready: 'setupReady'
}
const NOTES: Record<SetupStep, TextKey> = {
  name: 'setupNameNote',
  language: 'setupChangeLater',
  spoilers: 'setupChangeLater',
  character: 'setupCharacterNote',
  ai: 'setupAiNote',
  connector: 'noAppNeeded',
  account: 'passwordText',
  play: 'setupPlayNote',
  ready: 'setupReadyNote'
}
/** Starting classes only: every player sees them on the game's first screen. */
const ART: Record<SetupStep, ArtId> = {
  name: 'monk',
  language: 'ranger',
  spoilers: 'druid',
  character: 'huntress',
  ai: 'sorceress',
  connector: 'warrior',
  account: 'mercenary',
  play: 'huntress',
  ready: 'witch'
}
const NOTHING_TO_CONNECT: Solved = { connector: true, account: true }
/** Long enough to read that it worked before the next screen. */
const SOLVED_PAUSE_MS = 1_400

/** The same talk as in the conversation, once there is someone to have it with. */
function CharacterStep(props: { hasAi: boolean; onAsked: () => void }): React.JSX.Element {
  const guide = useBring((state) => state.guide)
  useEffect(startBring, [])
  return (
    <GuideBeside address={guide} onClose={closeGuide} onNoButton={noButton} onOutside={wentOutside}>
      <BringTalk {...props} />
    </GuideBeside>
  )
}

function Solution({ text }: { text: string }): React.JSX.Element {
  return (
    <p className="solution" role="status">
      <Icon name="accept" size={30} />
      {text}
    </p>
  )
}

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
    onAsked: () => void
    play: PlayStep
  }
): React.JSX.Element {
  const { t } = useText()
  const { step, ai, account, solved, withoutAi } = props
  const { spoilers } = usePoe2Preferences()
  const { notice } = AI_GUIDES[ai.id]
  switch (step) {
    case 'name':
      return <NameStep onEnter={props.onNext} />
    case 'language':
      return <LanguageStep />
    case 'spoilers':
      return (
        <ChoiceCards
          label={t(TITLES[step])}
          value={spoilers ? 'with' : 'without'}
          options={[
            {
              value: 'without',
              label: t('withoutSpoilers'),
              hint: t('noSpoilersHint'),
              picture: <Icon name="locked" size={30} />
            },
            {
              value: 'with',
              label: t('withSpoilers'),
              hint: t('spoilersHint'),
              picture: <Icon name="overview" size={30} />
            }
          ]}
          onChange={(value) => updatePreferences({ spoilers: value === 'with' })}
        />
      )
    case 'character':
      return (
        <CharacterStep
          hasAi={solved.connector && solved.account && !withoutAi}
          onAsked={props.onAsked}
        />
      )
    case 'ai':
      return (
        <>
          <ChoiceCards
            label={t(TITLES[step])}
            value={ai.id}
            options={AIS.map((entry) => ({
              value: entry.id,
              label: <AiName ai={entry} explained />,
              tag: t(AI_GUIDES[entry.id].cost),
              hint: t(AI_GUIDES[entry.id].needs),
              picture: <img src={entry.logo} width={34} height={34} alt="" />
            }))}
            onChange={(value) => pickAi(value)}
          />
          {notice ? <p className="fine-print">{t(notice)}</p> : null}
        </>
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
      return <ReadyStep ai={ai} solved={solved} withoutAi={withoutAi} things={props.play.things} />
    case 'play':
      return <ReadyToPlayStep {...props.play} />
  }
}

export function SetupWizard(props: {
  /** Reopens one piece from the preferences instead of the whole way. */
  only: SetupStep | null
  onDone: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { ai: aiId, aiLater, character, art, asksName } = usePoe2Preferences()
  const [cameWithoutAi] = useState(aiLater)
  const ai = aiById(aiId)
  const account = useAccount(ai)
  const { cancel: cancelDownload } = useProgramDownload(ai)
  const solved: Solved = {
    connector: account.installed === true && account.notice !== 'outdated',
    account: account.signedIn && account.notice !== 'connecting'
  }
  const path = setupPath(ai, props.only, asksName)
  const [step, setStep] = useState<SetupStep>(props.only ?? path[0] ?? 'language')
  /** Said that they want none for now: nothing is downloaded, and nothing is left to finish. */
  const withoutAi = aiLater && !(solved.connector && solved.account)
  /** What the way steps over: without an AI, all that is about one, until they choose again. */
  const settled = withoutAi && step !== 'ai' ? NOTHING_TO_CONNECT : solved
  const counted = countedPath(path)
  const position = counted.indexOf(countedStep(step))
  const nowSolved = isSolved(step, solved)
  useNoticedProgress(ai, (step === 'connector' || step === 'account') && !nowSolved)

  const known = useKnownThings()
  const things = shownThings(known)
  const [failed, setFailed] = useState<readonly ThingId[]>([])
  const [isTurning, setTurning] = useState(false)
  /** Asked the AI about the build: after this step comes the conversation. */
  const [hasAsked, setAsked] = useState(false)
  useEffect(() => forgetDraft, [])

  const finish = (): void => {
    closeBring()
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
    const notDone = await applyDraft(things)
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
    if (step === 'ai') {
      pickAi(aiId)
    }
    go(stepAfter(path, step, settled))
  }
  /** One already connected stays the AI in use: there is nothing to leave for later. */
  const canLeaveAi =
    step === 'ai' && (!props.only || cameWithoutAi) && !(solved.connector && solved.account)
  const leaveAi = (): void => {
    updatePreferences({ aiLater: true })
    go(stepAfterSkipping(path, step, solved))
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
  const heading = useRef<HTMLHeadingElement>(null)
  const first = useRef(true)
  useEffect(() => {
    // A new screen is read from its title; the very first one leaves the focus alone.
    if (!first.current) {
      heading.current?.focus()
    }
    first.current = false
  }, [step])

  const missing = path.filter(
    (entry) => (entry === 'connector' || entry === 'account') && !isSolved(entry, solved)
  )
  const [named, note] = keyStepWords(step, ai) ?? [TITLES[step], NOTES[step]]
  const title = step === 'ready' && missing.length > 0 && !withoutAi ? 'setupAlmostReady' : named
  const prior = stepBefore(path, step, settled)
  const last = stepAfter(path, step, settled) === null
  const skips =
    ((step === 'connector' || step === 'account') && !nowSolved) ||
    (step === 'character' && character === 'none' && !props.only)
  const url = art === 'off' ? null : artUrl(ART[step])
  return (
    <div ref={screen} className="setup" data-step={step}>
      {url ? (
        <div
          key={url}
          className="setup-art"
          style={{ '--art': `url("${url}")` } as CSSProperties}
          aria-hidden="true"
        />
      ) : null}
      <header>
        <Brand />
        {counted.length > 1 ? (
          <span className="eyebrow">{t('step', { n: position + 1, total: counted.length })}</span>
        ) : null}
      </header>
      <main key={step}>
        {step === 'ready' ? <Ember moving size={104} /> : null}
        <h1 ref={heading} tabIndex={-1}>
          {t(title, { ai: ai.name })}
        </h1>
        <p className="muted">
          {t(step === 'connector' && AI_GUIDES[ai.id].byHand ? 'byHandNote' : note)}
        </p>
        <div className="setup-body">
          <StepBody
            step={step}
            ai={ai}
            account={account}
            solved={solved}
            withoutAi={withoutAi}
            onNext={advance}
            onAsked={() => {
              if (props.only) {
                finish()
              } else {
                setAsked(true)
                setStep('play')
              }
            }}
            play={{ known, things, failed, disabled: isTurning }}
          />
        </div>
        <footer>
          <button
            type="button"
            disabled={isTurning}
            className={!skips ? 'primary' : step === 'character' ? 'secondary' : 'action'}
            onClick={({ detail }) => {
              // The second press of a double click falls on the next screen, which nobody read yet.
              if (detail > 1) {
                return
              }
              if (skips) {
                if (step === 'account') {
                  abandon()
                }
                go(stepAfterSkipping(path, step, settled))
              } else {
                advance()
              }
            }}
          >
            {t(
              skips
                ? 'skip'
                : props.only && last
                  ? 'done'
                  : step === 'ready'
                    ? 'start'
                    : step === 'play'
                      ? 'readyGo'
                      : 'next'
            )}
          </button>
          {canLeaveAi ? (
            <button type="button" className="action" onClick={leaveAi}>
              {t('goWithoutAi')}
            </button>
          ) : null}
          {prior ? (
            <button type="button" className="action" onClick={() => returnTo(prior)}>
              {t('back')}
            </button>
          ) : null}
        </footer>
      </main>
      {counted.length > 1 ? (
        <SetupTrail
          path={path}
          step={step}
          skipped={withoutAi ? ['ai', ...missing] : missing}
          onReturn={returnTo}
        />
      ) : null}
    </div>
  )
}
