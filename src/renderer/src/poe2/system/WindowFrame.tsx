import { useId } from 'react'
import { useText } from '../i18n/use-text'
import { Icon, type IconName } from '../shell/Icon'
import { IconButton } from './Button'
import './common.css'
import './window.css'

/** The inside of a window over the app; the window itself is the `dialog` of ../shell. */
export function WindowFrame(props: {
  /** What the window is, over the name of the open page. */
  above?: string
  title: string
  /** What the open page is for, on top of it. */
  about?: string
  /** The way back to the menu, where the two do not fit side by side. */
  back?: React.ReactNode
  /** What the close button says it closes. */
  closeName?: string
  /** What scrolls, to take it back to the top. */
  scroller?: React.Ref<HTMLDivElement>
  onClose: () => void
  /** At the left, a `SideMenu`. */
  menu?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const id = useId()
  const { above, title, about, back, closeName, scroller, onClose, menu, children } = props
  return (
    <section className="po-window" aria-labelledby={id}>
      {menu}
      <div>
        <header>
          {back}
          <div>
            {above ? <p>{above}</p> : null}
            <h2 id={id}>{title}</h2>
          </div>
          <IconButton symbol="close" name={closeName ?? t('close')} onClick={onClose} />
        </header>
        <div ref={scroller}>
          {about ? <p>{about}</p> : null}
          {children}
        </div>
      </div>
    </section>
  )
}

/** One of ours, or the drawing the page has today (settings/settings-pages.ts). */
export type MenuSymbol =
  | IconName
  | React.ComponentType<{
      className?: string
      strokeWidth?: number
      'aria-hidden'?: boolean
    }>

export function SymbolOf({ of: Symbol }: { of: MenuSymbol }): React.JSX.Element {
  return typeof Symbol === 'string' ? (
    <Icon name={Symbol} inherit size={18} />
  ) : (
    <Symbol className="po-symbol" strokeWidth={1.5} aria-hidden />
  )
}

/** The pages of a window, in groups, with the field that searches them on top. */
export function SideMenu<Id extends string>(props: {
  label: string
  search?: React.ReactNode
  groups: readonly {
    name?: string
    pages: readonly {
      id: Id
      name: string
      /** Under the name, where it is. */
      text?: string
      symbol?: MenuSymbol
      disabled?: boolean
    }[]
  }[]
  /** Null while what is listed is only what was found. */
  open: Id | null
  onOpen: (id: Id) => void
  /** Under the pages, or in place of them. */
  children?: React.ReactNode
}): React.JSX.Element {
  const { label, search, groups, open, onOpen, children } = props
  return (
    <nav className="po-menu" aria-label={label}>
      {search}
      <div>
        {groups.map(({ name, pages }) => (
          <div key={name ?? pages[0]?.id} role="group" aria-label={name}>
            {name ? <h3>{name}</h3> : null}
            {pages.map((page) => (
              <button
                key={page.id}
                type="button"
                disabled={page.disabled}
                aria-current={page.id === open ? 'page' : undefined}
                onClick={() => onOpen(page.id)}
              >
                {page.symbol ? <SymbolOf of={page.symbol} /> : null}
                {page.text ? (
                  <span>
                    {page.name}
                    <small>{page.text}</small>
                  </span>
                ) : (
                  page.name
                )}
              </button>
            ))}
          </div>
        ))}
        {children}
      </div>
    </nav>
  )
}
