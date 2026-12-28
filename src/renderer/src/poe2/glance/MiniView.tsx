import { useEffect, useRef, useState } from 'react'
import type { GlanceView } from '../../../../shared/poe2/windows/glance'
import { LEAST_OPACITY } from '../../../../shared/poe2/windows/windows-state'
import { BOT_OF_FACE } from '../agent/bot-look'
import { Bot } from '../system/Bot'
import { CopiedItem } from '../copied-item/CopiedItem'
import { textsIn } from '../i18n/texts'
import { jewelNote } from '../live/jewel-note'
import { WearCopied, WearerButton, wornIn } from '../live/WearCopied'
import { Ember } from '../shell/Ember'
import { Icon, type IconName } from '../shell/Icon'
import { LastAnswer } from './LastAnswer'
import { act, Notice, OpenApp } from './MiniNotice'
import { MiniPlaying } from './MiniPlaying'

function Tool(props: {
  icon: IconName
  label: string
  pressed?: boolean
  onPress: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-label={props.label}
      aria-pressed={props.pressed}
      title={props.label}
      onClick={props.onPress}
    >
      <Icon name={props.icon} size={17} />
    </button>
  )
}

/** The small window over the game: where the character is, the item just copied or the last answer.
 *  Asking is only in the app. */
export function MiniView(view: GlanceView): React.JSX.Element {
  const { snapshot, opacity, clicksPass, shortcut, shortcutTaken, copied } = view
  const status = snapshot?.chat.status
  const texts = textsIn(snapshot?.language ?? 'pt')
  const { t } = texts
  const [fading, setFading] = useState(false)
  const slider = useRef<HTMLInputElement>(null)
  const answering = status === 'answering'
  const playing = snapshot?.playing
  const note = jewelNote(playing?.jewels, texts)
  const known = typeof playing?.copied === 'object' ? playing.copied : null
  const wornJewel = copied?.head.kind === 'jewel' && known?.id === copied.id ? known.worn : null

  useEffect(() => {
    const leave = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !event.isComposing) {
        act({ name: 'leave' })
      }
    }
    addEventListener('keydown', leave)
    return () => removeEventListener('keydown', leave)
  }, [])

  return (
    <div
      className={clicksPass ? 'poe2 mini-view passing' : 'poe2 mini-view'}
      lang={snapshot?.language === 'en' ? 'en' : 'pt-BR'}
    >
      <header>
        <Bot look={BOT_OF_FACE[snapshot?.agent.face ?? 'newbie']} size={32} silent />
        <span className="who" role="status">
          {answering ? t('winAnswering') : (snapshot?.agent.name ?? '')}
        </span>
        {answering ? <Ember moving size={18} /> : null}
        {clicksPass ? null : (
          <span className="tools">
            <Tool
              icon="fade"
              label={t('winOpacity')}
              pressed={fading}
              onPress={() => {
                setFading(!fading)
                requestAnimationFrame(() => slider.current?.focus())
              }}
            />
            {shortcutTaken ? null : (
              <Tool
                icon="letPass"
                label={t('winLetPass')}
                onPress={() => act({ name: 'let-clicks-pass' })}
              />
            )}
            <Tool
              icon="openOutside"
              label={t('winOpenApp')}
              onPress={() => act({ name: 'open-app' })}
            />
            <Tool
              icon="close"
              label={shortcutTaken ? t('winHideNoKeys') : t('winHide', { keys: shortcut })}
              onPress={() => act({ name: 'hide' })}
            />
          </span>
        )}
      </header>
      {fading && !clicksPass ? (
        <label className="fading">
          {t('winOpacity')}
          <input
            ref={slider}
            type="range"
            min={0}
            max={100 - LEAST_OPACITY}
            step={5}
            value={100 - opacity}
            onChange={(event) => act({ name: 'opacity', value: 100 - Number(event.target.value) })}
          />
          <b>{100 - opacity}%</b>
        </label>
      ) : null}
      {shortcutTaken ? (
        <Notice kind="no-keys" role="status" words={t('winNoKeys', { keys: shortcut })}>
          <OpenApp texts={texts} />
        </Notice>
      ) : null}
      {copied ? (
        <CopiedItem
          key={copied.id}
          card={copied}
          texts={texts}
          still={clicksPass}
          settle={<OpenApp texts={texts} />}
          wear={
            <WearCopied
              card={copied}
              texts={texts}
              worn={wornIn(copied) ?? wornJewel}
              owner={snapshot?.playing?.wearer}
              goesTo={
                snapshot?.playing?.wearer ? (
                  <WearerButton
                    wearer={snapshot.playing.wearer}
                    texts={texts}
                    onPress={() => act({ name: 'playing-open', place: 'pieces' })}
                  />
                ) : null
              }
              onWear={(slot) => act({ name: 'item-wear', id: copied.id, slot })}
              onUndo={() => act({ name: 'playing-unwear' })}
              onJewel={() => act({ name: 'playing-jewel', id: copied.id })}
              jewelNote={
                note && (
                  <>
                    {note} <OpenApp texts={texts} />
                  </>
                )
              }
              onRight={(slot) => act({ name: 'item-wear', id: copied.id, slot })}
            />
          }
          onAsk={() => act({ name: 'item-ask', id: copied.id })}
          onSearch={() => act({ name: 'item-search', id: copied.id })}
          onClose={() => act({ name: 'item-dismiss', id: copied.id })}
        />
      ) : (
        <>
          {snapshot?.playing ? (
            <MiniPlaying view={snapshot.playing} texts={texts} still={clicksPass} />
          ) : null}
          {snapshot ? (
            <LastAnswer snapshot={snapshot} question={view.question} texts={texts} />
          ) : (
            <p className="quiet">{t('winWaiting')}</p>
          )}
        </>
      )}
      {clicksPass ? (
        <small className="escape">
          {t(view.alwaysPass ? 'winPassingAlways' : 'winPassing', { keys: shortcut })}
        </small>
      ) : null}
    </div>
  )
}
