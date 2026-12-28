import { useEffect, useRef, useState } from 'react'
import { BOT_OF_FACE } from '../agent/bot-look'
import { Bot } from '../system/Bot'
import { useAgent } from '../agent/use-agent'
import { useBuild } from '../build/current-build'
import { useText } from '../i18n/use-text'
import { liveCharacter, useLive } from '../playing/live-character'
import { ownerOf } from '../playing/live-owner'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import { BringAnswers } from './BringAnswers'
import { useBring, type Line } from './bring-state'
import { answerBring, askAboutBuild, bringFiles, closeBring, isBuildFile } from './bring-store'
import { BuildCame } from './BuildCame'
import { NextStep } from './NextStep'
import '../styles/poe2-talk.css'

function Words(props: {
  line: Exclude<Line, { who: 'build' | 'next' }>
  /** The build came: how to bring it was read, and only the first words stay. */
  done?: boolean
}): React.JSX.Element {
  const { line, done } = props
  const { t } = useText()
  if (line.who === 'me') {
    return <p>{'text' in line ? line.text : t(line.say.key, line.say.params)}</p>
  }
  const steps = line.says.filter(({ step }) => step)
  const plain = line.says.filter(({ step }) => !step)
  const [first, ...rest] = plain
  if (done && first) {
    return <p>{t(first.key, first.params)}</p>
  }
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

/** Bringing a build, as a conversation. The app reads the build and has these words ready, so it is
 *  the same with an AI or without one, and spends nothing of its limit. */
export function BringTalk(props: {
  /** An AI is connected and can be asked. */
  hasAi: boolean
  /** After the person pressed for the AI to say more. */
  onAsked?: () => void
  onSee?: () => void
  /** Leaves the talk where there is a conversation behind it. */
  leaves?: boolean
}): React.JSX.Element {
  const { t } = useText()
  const { face } = useAgent()
  const { lines, wait } = useBring()
  const { reading, build } = useBuild()
  const [written, setWritten] = useState('')
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' })
  }, [lines.length, reading, wait])
  // Neither a smaller window nor words that come late may hide the last thing said.
  useEffect(() => {
    const said = end.current?.parentElement
    if (!said?.parentElement) {
      return
    }
    const watch = new ResizeObserver(() => end.current?.scrollIntoView({ block: 'nearest' }))
    watch.observe(said)
    watch.observe(said.parentElement)
    return () => watch.disconnect()
  }, [])
  const came = lines.findLastIndex(({ who }) => who === 'build')
  const next = lines.findLastIndex(({ who }) => who === 'next')
  const send = (): void => {
    if (written.trim() && !reading) {
      setWritten('')
      void answerBring(written)
    }
  }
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
  const label = t(
    wait === 'level' ? 'bringFieldLevel' : wait === 'link' ? 'bringField' : 'bringFieldOther'
  )
  return (
    <section className="talk" aria-label={t('bringTalk')}>
      {props.leaves ? (
        <button type="button" className="talk-leave" onClick={closeBring}>
          <Icon name="undo" size={16} />
          {t('bringBack')}
        </button>
      ) : null}
      <div className="talk-lines" role="log">
        <div className="talk-said">
          {lines.map((line, at) =>
            line.who === 'me' ? (
              <div key={at} className="talk-me">
                <Words line={line} />
              </div>
            ) : (
              <div key={at} className="talk-app">
                <Bot look={BOT_OF_FACE[face]} size={34} silent />
                <div>
                  {/* Only the last one: the app has one build at a time. */}
                  {line.who === 'app' ? (
                    <Words line={line} done={at < came} />
                  ) : line.who === 'next' ? (
                    next === at ? (
                      <NextStep />
                    ) : (
                      <p>{t('bringNext')}</p>
                    )
                  ) : came === at ? (
                    <BuildCame />
                  ) : (
                    <p>{t('bringArrived')}</p>
                  )}
                </div>
              </div>
            )
          )}
          {reading ? (
            <p className="talk-reading" role="status">
              <Ember moving size={34} />
              {t('readingBuild')}
            </p>
          ) : null}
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
          <div ref={end} />
        </div>
      </div>
      <form
        className="talk-field"
        onSubmit={(event) => {
          event.preventDefault()
          send()
        }}
      >
        <textarea
          rows={1}
          aria-label={label}
          placeholder={label}
          spellCheck={false}
          value={written}
          onChange={(event) => setWritten(event.target.value)}
          onPaste={(event) => {
            const files = [...event.clipboardData.files].filter(({ name }) => isBuildFile(name))
            if (files.length > 0 && !reading) {
              event.preventDefault()
              void bringFiles(files)
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              send()
            }
          }}
        />
        <button
          type="submit"
          className="primary"
          aria-label={t('send')}
          disabled={reading || !written.trim()}
        >
          <Icon name="send" inherit />
        </button>
      </form>
    </section>
  )
}
