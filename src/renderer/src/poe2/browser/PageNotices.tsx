import { useEffect, useState } from 'react'
import type { WebAnswer } from '../../../../shared/poe2/web'
import { siteName, tradePage } from '../../../../shared/poe2/web'
import { useText } from '../i18n/use-text'
import { openOutside } from '../screens/open-outside'
import { Icon, type IconName } from '../shell/Icon'
import {
  dropFile,
  dropQuestion,
  keepFile,
  patchTab,
  useBrowser,
  type PageQuestion,
  type SavedFile,
  type WebTab
} from './browser-store'
import { openBeside, openPage } from './open-page'
import { REFUSED_WORDS } from './page-trouble'

function answer(id: string, value: WebAnswer): void {
  window.api.poe2Web
    .answer(id, value)
    .catch((error: unknown) => console.error('[poe2] the page did not get the answer', error))
}

/** Long enough to read that the notice changed. A second click meant for the last one finds nothing. */
export const NOTICE_WAITS_MS = 700

/** Give each notice its own `key`, so the wait starts again when another takes its place. */
function Notice(props: {
  icon: IconName
  text: string
  warning?: string
  children: React.ReactNode
}): React.JSX.Element {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), NOTICE_WAITS_MS)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div className="page-notice" role="status">
      <Icon name={props.icon} size={22} />
      <p>
        {props.text}
        {props.warning ? <b>{props.warning}</b> : null}
      </p>
      <fieldset disabled={!ready}>{props.children}</fieldset>
    </div>
  )
}

function Question({ tab, question }: { tab: WebTab; question: PageQuestion }): React.JSX.Element {
  const { t } = useText()
  const reply = (yes: boolean): void => {
    dropQuestion(tab, question)
    if (question.kind === 'page') {
      if (yes) {
        const { beside } = useBrowser.getState()
        if (tab.id === beside) {
          openBeside(tab.id, question.url)
        } else {
          openPage(question.url)
        }
      }
      return
    }
    if (yes && question.kind === 'file') {
      keepFile(question)
    }
    answer(question.id, yes ? 'yes' : 'no')
  }
  const trade = question.kind === 'page' && tradePage(question.url) !== null
  const words = {
    page: {
      icon: trade ? 'openOutside' : 'new',
      text: () =>
        trade
          ? t('asksTrade')
          : t('asksPage', { site: question.kind === 'page' ? siteName(question.url) : '' }),
      yes: trade ? 'openInMyBrowser' : 'openHere'
    },
    copy: {
      icon: 'copy',
      text: () => t('asksCopy', { site: question.kind === 'copy' ? question.site : '' }),
      yes: 'asksCopyYes'
    },
    file: {
      icon: 'download',
      text: () =>
        question.kind === 'file' ? t('asksFile', { site: question.site, name: question.name }) : '',
      yes: 'asksFileYes'
    }
  } as const
  const { icon, text, yes } = words[question.kind]
  return (
    <Notice
      icon={icon}
      text={text()}
      warning={question.kind === 'file' && question.program ? t('asksProgram') : undefined}
    >
      <button type="button" className="action" onClick={() => reply(true)}>
        {t(yes)}
      </button>
      <button type="button" className="action" onClick={() => reply(false)}>
        {t('asksNo')}
      </button>
    </Notice>
  )
}

function File({ file }: { file: SavedFile }): React.JSX.Element {
  const { t, n } = useText()
  if (file.state !== 'coming') {
    const saved = file.state === 'saved'
    return (
      <Notice
        key={file.state}
        icon={saved ? 'accept' : 'alert'}
        text={t(saved ? 'fileSaved' : 'fileFailed', { name: file.name })}
      >
        {saved ? (
          <button type="button" className="action" onClick={() => answer(file.id, 'show')}>
            {t('showFile')}
          </button>
        ) : null}
        <button
          type="button"
          className="square"
          aria-label={t('close')}
          onClick={() => dropFile(file.id)}
        >
          <Icon name="close" size={16} />
        </button>
      </Notice>
    )
  }
  return (
    <Notice
      key="coming"
      icon="download"
      text={
        file.part === null
          ? t('fileComing', { name: file.name })
          : t('fileComingPart', { name: file.name, n: n(file.part * 100) })
      }
    >
      <button
        type="button"
        className="action"
        onClick={() => {
          dropFile(file.id)
          answer(file.id, 'cancel')
        }}
      >
        {t('cancel')}
      </button>
    </Notice>
  )
}

/** What the page asked for, above it: the app's words, never the site's. */
export function PageNotices(props: {
  tab: WebTab | null
  /** The page went to the person's own browser. */
  onOutside?: () => void
}): React.JSX.Element | null {
  const { t } = useText()
  const { tab } = props
  const files = useBrowser((state) => state.files)
  const refused = useBrowser((state) => state.refused)
  const question = tab?.questions[0]
  return (
    <>
      {tab && question ? (
        <Question
          key={`${tab.id} ${question.kind === 'page' ? question.url : question.id}`}
          tab={tab}
          question={question}
        />
      ) : null}
      {tab && refused ? (
        <Notice
          key={`${tab.id} ${refused}`}
          icon={refused === 'trade' ? 'openOutside' : 'alert'}
          text={t(REFUSED_WORDS[refused])}
        >
          <button
            type="button"
            className="square"
            aria-label={t('close')}
            onClick={() => useBrowser.setState({ refused: null })}
          >
            <Icon name="close" size={16} />
          </button>
        </Notice>
      ) : null}
      {tab?.refusedWith && !tab.trouble ? (
        <Notice
          key={`${tab.id} ${tab.address}`}
          icon={tab.refusedWith === 'person' ? 'locked' : 'alert'}
          text={
            tab.refusedWith === 'person'
              ? t('siteAsksPerson')
              : t('siteRefused', { n: tab.refusedWith })
          }
        >
          <button
            type="button"
            className="action"
            onClick={() => {
              openOutside(tab.address)
              props.onOutside?.()
            }}
          >
            {t('openInMyBrowser')}
          </button>
          <button
            type="button"
            className="square"
            aria-label={t('close')}
            onClick={() => patchTab(tab.id, { refusedWith: null })}
          >
            <Icon name="close" size={16} />
          </button>
        </Notice>
      ) : null}
      {files.map((file) => (
        <File key={file.id} file={file} />
      ))}
    </>
  )
}
