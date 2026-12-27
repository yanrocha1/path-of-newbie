import { useRef } from 'react'
import type { DocumentTab } from '../../../../shared/poe2/documents'
import type { Poe2Texts } from '../i18n/texts'
import { Icon } from '../shell/Icon'
import { PageWords } from './page/PageWords'

/** What a tab is called when its name would tell the story, or when it has none. */
export const hiddenTabName = ({ id }: DocumentTab, { t }: Pick<Poe2Texts, 't'>): string =>
  t('docPart', { n: Number(id.replace('tab-', '')) })

const STEP: Readonly<Record<string, number>> = { ArrowRight: 1, ArrowLeft: -1 }

export function DocumentTabs(props: {
  tabs: readonly DocumentTab[]
  open: string
  /** Of the document, so that two of them never share an id on the page. */
  prefix: string
  label: string
  isHidden: (tab: DocumentTab) => boolean
  nameOf: (tab: DocumentTab) => string
  onOpen: (id: string) => void
}): React.JSX.Element {
  const { tabs, open, prefix } = props
  const list = useRef<HTMLDivElement>(null)
  const move = (event: React.KeyboardEvent): void => {
    const at = tabs.findIndex(({ id }) => id === open)
    const last = tabs.length - 1
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? last
          : STEP[event.key]
            ? (at + STEP[event.key]! + tabs.length) % tabs.length
            : null
    if (next === null) {
      return
    }
    event.preventDefault()
    props.onOpen(tabs[next]!.id)
    list.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus()
  }
  return (
    <div ref={list} className="doc-tabs" role="tablist" aria-label={props.label} onKeyDown={move}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={`${prefix}-${tab.id}`}
          aria-selected={tab.id === open}
          aria-controls={`${prefix}-panel`}
          tabIndex={tab.id === open ? 0 : -1}
          onClick={(event) => {
            props.onOpen(tab.id)
            event.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' })
          }}
        >
          {props.isHidden(tab) ? <Icon name="locked" size={14} inherit /> : null}
          <span>
            {props.isHidden(tab) || tab.name.length === 0 ? (
              props.nameOf(tab)
            ) : (
              <PageWords words={tab.name} />
            )}
          </span>
        </button>
      ))}
    </div>
  )
}
