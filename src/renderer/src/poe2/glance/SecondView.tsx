import { useEffect, useState } from 'react'
import type { Poe2TreeVersion } from '../../../../shared/poe2/build'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import type { GlanceSnapshot, GlanceView } from '../../../../shared/poe2/windows/glance'
import { TipFrame } from '../game-tip/TipFrame'
import { useTip } from '../game-tip/tip-store'
import { textsIn, type Poe2Texts } from '../i18n/texts'
import { PlayingPanel } from '../playing/PlayingPanel'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import { useTreeArt } from '../tree/use-tree-art'
import { LastAnswer } from './LastAnswer'
import { act } from './MiniNotice'
import { CannotAsk, MiniQuestion } from './MiniQuestion'

const readTree = (version: Poe2TreeVersion): Promise<Poe2CompactTree | null> =>
  globalThis.poe2Glance.tree(version)

/** Undefined while it is read, null when the app does not have it. */
function useTreeOf(version: Poe2TreeVersion | null): Poe2CompactTree | null | undefined {
  const [read, setRead] = useState<{ version: string; tree: Poe2CompactTree | null } | null>(null)
  useEffect(() => {
    if (!version) {
      return
    }
    let gone = false
    const keep = (tree: Poe2CompactTree | null): void => {
      if (!gone) {
        setRead({ version, tree })
      }
    }
    readTree(version).then(keep, () => keep(null))
    return () => {
      gone = true
    }
  }, [version])
  return read?.version === version ? read?.tree : undefined
}

function Conversation(props: {
  snapshot: GlanceSnapshot
  question: GlanceView['question']
  texts: Poe2Texts
}): React.JSX.Element {
  const { snapshot, question, texts } = props
  const { chat } = snapshot
  const answering = chat.status === 'answering'
  const closed = chat.status === 'none' || chat.status === 'ended'
  return (
    <aside className="glance-chat" aria-label={texts.t('chat')}>
      <header>
        <h2 title={chat.title ?? undefined}>{chat.title ?? texts.t('newChat')}</h2>
        <small role="status">{answering ? texts.t('winAnswering') : ''}</small>
        {answering ? <Ember moving size={20} /> : null}
      </header>
      {chat.question ? <p className="asked">{chat.question}</p> : null}
      <LastAnswer snapshot={snapshot} question={question} texts={texts} />
      {closed ? (
        <CannotAsk ended={chat.status === 'ended'} question={question} texts={texts} />
      ) : (
        <MiniQuestion question={question} chat={chat} texts={texts} />
      )}
    </aside>
  )
}

/** The panel to play beside, on the other monitor; the conversation comes to its left when asked. */
export function SecondView(view: GlanceView): React.JSX.Element {
  const { snapshot, secondChat } = view
  const playing = snapshot?.playing ?? null
  const version = playing?.tree?.version ?? null
  const tree = useTreeOf(version)
  const art = useTreeArt(version, readTree)
  const hinted = useTip((state) => state.tip?.subject)
  if (!snapshot) {
    return (
      <div className="poe2 second-view waiting">
        <Ember size={72} />
      </div>
    )
  }
  const texts = textsIn(snapshot.language)
  const { t } = texts
  const label = t(secondChat ? 'playHideChat' : 'playShowChat')
  const toggleChat = (): void => act({ name: 'second-chat', value: !secondChat })
  const toggle = (
    <button
      type="button"
      className="pl-tool"
      aria-pressed={secondChat}
      aria-label={label}
      title={label}
      onClick={toggleChat}
    >
      <Icon name="chat" size={19} />
    </button>
  )
  return (
    <div
      className={secondChat ? 'poe2 second-view talking' : 'poe2 second-view'}
      lang={snapshot.language === 'pt' ? 'pt-BR' : 'en'}
    >
      {secondChat ? (
        <Conversation snapshot={snapshot} question={view.question} texts={texts} />
      ) : null}
      <main>
        {playing ? (
          <PlayingPanel
            view={playing}
            texts={texts}
            act={act}
            tree={tree}
            art={art}
            copied={view.lastCopied}
            tools={[{ symbol: 'chat', name: label, onPress: toggleChat }]}
          />
        ) : (
          <div className="glance-notice">
            <Ember size={56} />
            <h2>{t('winNoBuild')}</h2>
            <p className="muted">{t('winNoBuildText')}</p>
            <button type="button" className="primary" onClick={() => act({ name: 'open-app' })}>
              {t('winOpenApp')}
            </button>
            {toggle}
          </div>
        )}
      </main>
      <TipFrame view={hinted?.kind === 'ready' ? hinted.view : null} texts={texts} />
    </div>
  )
}
