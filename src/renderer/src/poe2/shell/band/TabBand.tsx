import { useLayoutEffect, useRef } from 'react'
import { useCheckedClass } from '../../check-up/check-light'
import { useDocuments } from '../../documents/documents-store'
import { useText } from '../../i18n/use-text'
import { moveOnce } from '../../motion/motion'
import type { ShellTab, TabId } from '../tabs'
import { Icon } from '../Icon'
import '../../styles/poe2-band.css'

const middle = (button: HTMLElement): number => button.offsetLeft + button.offsetWidth / 2

/** The block of the open screen is already in its place, and slides there from the one before. */
function useSlidingBlock(tab: TabId): React.RefObject<HTMLElement | null> {
  const band = useRef<HTMLElement>(null)
  const last = useRef<{ tab: TabId; move: Animation | null }>({ tab, move: null })
  useLayoutEffect(() => {
    const nav = band.current
    const { tab: before, move: old } = last.current
    if (!nav || before === tab) {
      return
    }
    const buttonOf = (id: TabId) => nav.querySelector<HTMLElement>(`[data-tab="${id}"]`)
    const [from, to] = [buttonOf(before), buttonOf(tab)]
    // Pressed again on the way, it leaves from where it is.
    const shift =
      old?.playState === 'running'
        ? new DOMMatrixReadOnly(getComputedStyle(nav, '::after').transform).m41
        : 0
    old?.cancel()
    const way = from && to ? middle(from) + shift - middle(to) : 0
    const move = moveOnce(nav, [{ transform: `translateX(${way}px)` }, { transform: 'none' }], {
      duration: 240,
      pseudoElement: '::after'
    })
    last.current = { tab, move }
  }, [tab])
  return band
}

/** The screens, always in the same order and with their names in sight. */
export function TabBand(props: {
  tabs: readonly ShellTab[]
  tab: TabId
  onOpen: (tab: TabId) => void
}): React.JSX.Element {
  const { t } = useText()
  const band = useSlidingBlock(props.tab)
  const treeChecked = useCheckedClass('tree')
  const hasNews = useDocuments((state) => state.hasNews)
  const buttonOf = ({ id, label, short, icon, small }: ShellTab): React.JSX.Element => (
    <button
      key={id}
      type="button"
      data-tab={id}
      className={small ? 'small' : id === 'tree' && treeChecked ? treeChecked : undefined}
      title={t(label)}
      aria-label={small ? t(id === 'documents' && hasNews ? 'documentsNew' : label) : undefined}
      aria-current={props.tab === id ? 'page' : undefined}
      onClick={() => props.onOpen(id)}
    >
      <Icon name={icon} inherit />
      {id === 'documents' && hasNews ? <i className="band-news" aria-hidden="true" /> : null}
      {small ? null : (
        <>
          <span className="full">{t(label)}</span>
          <span className="short">{t(short)}</span>
        </>
      )}
    </button>
  )
  return (
    <nav ref={band} className="tab-band" aria-label={t('tabs')}>
      {props.tabs.filter(({ small }) => !small).map(buttonOf)}
      <div className="band-end">{props.tabs.filter(({ small }) => small).map(buttonOf)}</div>
    </nav>
  )
}
