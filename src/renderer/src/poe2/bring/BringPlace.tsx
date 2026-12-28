import { useState } from 'react'
import { useBuild } from '../build/current-build'
import { useText } from '../i18n/use-text'
import { liveCharacter, useLive } from '../playing/live-character'
import { ownerOf } from '../playing/live-owner'
import { GuideBeside } from '../browser/GuideBeside'
import { Ember } from '../shell/Ember'
import { Button } from '../system/Button'
import { Field } from '../system/Field'
import { BringAnswers } from './BringAnswers'
import { BringDrop, BringLink } from './BringForm'
import { closeGuide, noButton, wentOutside } from './bring-guide'
import { useBring, type Line, type Say, type Wait } from './bring-state'
import { answerBring, askAboutBuild, closeBring } from './bring-store'
import { BuildCame } from './BuildCame'
import { NextStep } from './NextStep'

/** How to bring it: once the first phase is here, the list says it all. */
const HOW: ReadonlySet<Say['key']> = new Set<Say['key']>([
  'bringHere',
  'bringOutside',
  'bringMaxroll',
  'bringMobalytics',
  'partsHow',
  'partsArrive',
  'bringDrag'
])
const TAKES_FILES: ReadonlySet<Wait> = new Set<Wait>(['link', 'later', 'guide', 'offline', 'page'])

/** The guide opened again, or did not: what was said of it before no longer holds. */
const ANEW: ReadonlySet<Say['key'] | undefined> = new Set<Say['key']>([
  'bringHere',
  'bringOutside',
  'bringOffline'
])

/** What the app has to say now: all since the person last did something. */
function saidNow(lines: readonly Line[]): readonly Say[] {
  const last = lines.findLastIndex(({ who }) => who === 'me')
  const anew = lines.findLastIndex((line) => line.who === 'app' && ANEW.has(line.says[0]?.key))
  return lines
    .slice(Math.max(last + 1, anew, 0))
    .flatMap((line) => (line.who === 'app' ? line.says : []))
}

function Said({ says }: { says: readonly Say[] }): React.JSX.Element {
  const { t } = useText()
  const steps = says.filter(({ step }) => step)
  const [first, ...rest] = says.filter(({ step }) => !step)
  return (
    <>
      {first ? <p>{t(first.key, first.params)}</p> : null}
      {steps.length > 0 ? (
        <ol>
          {steps.map(({ key, params }) => (
            <li key={key}>{t(key, params)}</li>
          ))}
        </ol>
      ) : null}
      {rest.map(({ key, params }) => (
        <p key={key}>{t(key, params)}</p>
      ))}
    </>
  )
}

function LevelField(): React.JSX.Element {
  const { t } = useText()
  const [level, setLevel] = useState('')
  return (
    <form
      className="bring-link"
      data-short=""
      onSubmit={(event) => {
        event.preventDefault()
        if (level.trim()) {
          void answerBring(level)
        }
      }}
    >
      <Field
        label={t('bringLevel')}
        placeholder={t('bringFieldLevel')}
        inputMode="numeric"
        autoComplete="off"
        value={level}
        onChange={(event) => setLevel(event.target.value)}
      />
      <Button type="submit" disabled={!level.trim()}>
        {t('done')}
      </Button>
    </form>
  )
}

/** Bringing a build: a link or files, what came, and the guide beside. The app reads the build and has
 *  these words ready, so it is the same with an AI or without one. */
export function BringPlace(props: {
  /** An AI is connected and can be asked. */
  hasAi: boolean
  /** After the person pressed for the AI to say more. */
  onAsked?: () => void
  onSee?: () => void
}): React.JSX.Element {
  const { t } = useText()
  const { lines, wait, tray, guide, page } = useBring()
  const { reading, build } = useBuild()
  const hasCome = lines.some(({ who }) => who === 'build')
  const says = saidNow(lines).filter(
    ({ key }) => key !== 'bringLevel' && !(tray.length > 0 && HOW.has(key))
  )
  const present = (): void => {
    const { game, byHand } = useLive.getState()
    const level = build && liveCharacter({ game, byHand: byHand[ownerOf(build)] }, null).level
    askAboutBuild(
      [
        t('bringQuestion'),
        !level ? '' : t(level > 1 ? 'bringQuestionLevel' : 'bringQuestionStart', { n: level })
      ]
        .join(' ')
        .trim()
    )
    props.onAsked?.()
  }
  return (
    <GuideBeside address={guide} onClose={closeGuide} onNoButton={noButton} onOutside={wentOutside}>
      <section className="bring" aria-label={t('bringTalk')}>
        <BringLink key={page} page={page} />
        {TAKES_FILES.has(wait) ? <BringDrop isPage={wait === 'page'} /> : null}
        <div className="bring-said" role="log">
          {hasCome && !tray.length && (wait === 'level' || wait === 'next') ? <BuildCame /> : null}
          <Said says={says} />
          {wait === 'next' ? <NextStep /> : null}
          {reading ? (
            <p className="bring-reading" role="status">
              <Ember moving size={34} />
              {t('readingBuild')}
            </p>
          ) : null}
        </div>
        {wait === 'level' && !reading ? <LevelField /> : null}
        <BringAnswers
          onPresent={props.hasAi ? present : null}
          onSee={
            props.onSee
              ? () => {
                  closeBring()
                  props.onSee?.()
                }
              : null
          }
        />
      </section>
    </GuideBeside>
  )
}
