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
  onClose: () => void
  /** At the left, a `SideMenu`. */
  menu?: React.ReactNode
  children: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const id = useId()
  const { above, title, onClose, menu, children } = props
  return (
    <section className="po-window" aria-labelledby={id}>
      {menu}
      <div>
        <header>
          <div>
            {above ? <p>{above}</p> : null}
            <h2 id={id}>{title}</h2>
          </div>
          <IconButton symbol="close" name={t('close')} onClick={onClose} />
        </header>
        <div>{children}</div>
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
    pages: readonly { id: Id; name: string; symbol?: MenuSymbol; disabled?: boolean }[]
  }[]
  open: Id
  onOpen: (id: Id) => void
}): React.JSX.Element {
  const { label, search, groups, open, onOpen } = props
  return (
    <nav className="po-menu" aria-label={label}>
      {search}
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
              {page.name}
            </button>
          ))}
        </div>
      ))}
    </nav>
  )
}
