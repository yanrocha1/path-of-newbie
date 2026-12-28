import { useEffect, useRef, useState } from 'react'
import type { ListedCopy } from '../../../../shared/poe2/copied-item'
import { Drawing } from '../copied-item/CopiedItem'
import { sayCopied } from '../copied-item/copied-words'
import { WearHere } from '../copied-item/WearHere'
import { useGameWords } from '../game-tip/use-game-words'
import { useText } from '../i18n/use-text'
import type { Poe2Texts, TextKey } from '../i18n/texts'
import { useOwnPieces } from '../live/own-pieces-store'
import { usePlayed } from '../live/played'
import { PlayedChoices } from '../live/WhichBuild'
import { shortValue } from '../prices/price-words'
import { Ember } from '../shell/Ember'
import { Icon } from '../shell/Icon'
import {
  cardOf,
  closeCopiedList,
  dropCopy,
  lookAtList,
  restartCopies,
  useCopiedList
} from './copied-list-store'
import { inPlaces } from './in-places'
import { sayInstead, sayWarnings, sayNumbers, sayOf, sayPlace } from './list-words'
import '../styles/poe2-copied-item.css'
import '../styles/poe2-copied-list.css'

/** Beside the first one; the others are one press away. */
const SHORT = 4

const nameOf = ({ head }: ListedCopy, { t }: Poe2Texts): string =>
  (head.said ?? head).name ?? t('copiedUnnamed')

const listed = (...said: readonly (string | null)[]): string => said.filter(Boolean).join(' · ')

function Drop({ item }: { item: ListedCopy }): React.JSX.Element {
  const texts = useText()
  const label = texts.t('listDropOf', { name: nameOf(item, texts) })
  return (
    <button
      type="button"
      className="cl-drop"
      aria-label={label}
      title={label}
      onClick={() => dropCopy(item.id)}
    >
      <Icon name="close" size={15} />
    </button>
  )
}

/** How the best one is called: never better than what is known of it. */
function sayBest({ group }: ListedCopy, isWhole: boolean): TextKey {
  return group === 'later'
    ? 'listBestLater'
    : group === 'takes'
      ? 'listBestChoice'
      : isWhole
        ? 'listBest'
        : 'listBestSoFar'
}

function Best(props: {
  item: ListedCopy
  isWhole: boolean
  /** The best of one says nothing: it goes by its own answer. */
  isOnly: boolean
}): React.JSX.Element {
  const { item, isWhole, isOnly } = props
  const texts = useText()
  const { t } = texts
  const words = useGameWords()
  const value = shortValue(cardOf(item), texts)
  const { base } = item.head.said ?? item.head
  const numbers = sayNumbers(item, texts, words)
  return (
    <article className="cl-best" data-group={item.group} data-rarity={item.head.rarity}>
      <Drawing head={item.head} />
      <div>
        <small className="cl-label">
          {isOnly && item.result
            ? sayCopied({ result: item.result }, texts).answer
            : t(sayBest(item, isWhole))}
        </small>
        <h3>{nameOf(item, texts)}</h3>
        {base ? <small className="cl-base">{base}</small> : null}
        <p className="cl-gives">{sayOf(item, texts, words)}</p>
        <p>{listed(sayPlace(item, texts), sayInstead(item, texts), sayWarnings(item, texts))}</p>
        {numbers || value ? (
          <p className="cl-numbers">
            {numbers ? <span>{numbers}</span> : null}
            {value ? <b>{value}</b> : null}
          </p>
        ) : null}
        <footer>
          <WearHere card={cardOf(item)} />
          <button type="button" className="quiet" onClick={() => dropCopy(item.id)}>
            {t('listDrop')}
          </button>
        </footer>
      </div>
    </article>
  )
}

const canWear = ({ group, result }: ListedCopy): boolean =>
  group !== 'worn' && result?.why !== 'unidentified'

function Row(props: {
  item: ListedCopy
  /** As good as the first. */
  isTie: boolean
  /** What the heading over it already says. */
  under: string | null
  /** False when none of them is worth wearing: no place in the order is said. */
  isOrdered: boolean
  isOpen: boolean
  onOpen: () => void
}): React.JSX.Element {
  const { item, isTie, under, isOrdered, isOpen, onOpen } = props
  const texts = useText()
  const { t } = texts
  const words = useGameWords()
  const value = shortValue(cardOf(item), texts)
  const said = item.rank === null ? null : sayPlace(item, texts)
  const place = said === under ? null : said
  const opens = canWear(item)
  const body = (
    <>
      <span className="cl-rank" aria-hidden="true">
        {isOrdered ? item.rank : null}
      </span>
      <Drawing head={item.head} />
      <span className="cl-said">
        {isOrdered && item.rank !== null ? (
          <span className="sr-only">{t('listPosition', { n: item.rank })}: </span>
        ) : null}
        <b>{nameOf(item, texts)}</b>
        <span>{listed(isTie ? t('listTie') : sayOf(item, texts, words), place)}</span>
      </span>
      {value ? <span className="cl-value">{value}</span> : null}
    </>
  )
  return (
    <li data-group={item.group} data-rarity={item.head.rarity} data-open={isOpen || undefined}>
      <div className="cl-line">
        {opens ? (
          <button type="button" className="cl-row" aria-expanded={isOpen} onClick={onOpen}>
            {body}
            <span className="cl-chevron" aria-hidden="true" />
          </button>
        ) : (
          <div className="cl-row">{body}</div>
        )}
        <Drop item={item} />
      </div>
      {isOpen && opens ? (
        <div className="cl-more">
          <p>
            {listed(
              sayNumbers(item, texts, words),
              sayInstead(item, texts),
              sayWarnings(item, texts)
            )}
          </p>
          <WearHere card={cardOf(item)} />
        </div>
      ) : null}
    </li>
  )
}

const NO_BETTER: readonly ListedCopy['group'][] = ['nothing', 'worn', 'not-for']

/** Said in place of a best one, when there is none. That none improves is said only when all of them
 *  were judged. */
function sayNone(
  items: readonly ListedCopy[],
  waiting: number
): readonly [TextKey, TextKey | null] {
  return waiting > 0
    ? ['listMeasuring', null]
    : items.every(({ group }) => NO_BETTER.includes(group))
      ? ['listNone', null]
      : [
          'listUnsure',
          items.some(({ result }) => result?.answer === 'alone')
            ? 'listUnsureText'
            : 'listUnsureReasons'
        ]
}

const WHOSE = {
  'character-without-build': 'copiedNoBuildYet',
  'which-build': 'copiedWhichBuild',
  'which-character': 'copiedWhichCharacter'
} as const satisfies Record<string, TextKey>

/** The items copied from the stash, the best for the build of now first and much larger. */
export function CopiedList(): React.JSX.Element {
  const texts = useText()
  const { t, n } = texts
  const { items, waiting, why } = useCopiedList((state) => state.list)
  const worn = useOwnPieces((state) => state.worn)
  const who = usePlayed()
  const [isAll, setAll] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  useEffect(() => lookAtList(), [])
  const [first] = items
  const best = first && first.rank !== null && first.group !== 'nothing' ? first : null
  const rest = best ? items.slice(1) : items
  const none = best ? null : sayNone(items, waiting)
  const shown = isAll || rest.length <= SHORT + 1 ? rest : rest.slice(0, SHORT)
  // The best one and an open line have their own way to undo it.
  const justWorn = items.find(
    (item) =>
      item.id === worn?.card &&
      item.id !== best?.id &&
      !(item.id === open && canWear(item) && shown.includes(item))
  )
  const groups = inPlaces(shown, isAll, texts)
  return (
    <section className="copied-list" aria-label={t('listTitle')}>
      <header>
        <div>
          <h2>{t('listTitle')}</h2>
          {items.length > 0 ? (
            <p role="status">
              {waiting > 0 && !why ? (
                <>
                  <Ember moving size={16} />
                  {t('listComparing', { n: n(items.length - waiting), all: n(items.length) })}
                </>
              ) : (
                best && items.length > 1 && t('listText')
              )}
            </p>
          ) : null}
        </div>
        {items.length > 0 ? (
          <button type="button" className="quiet" onClick={restartCopies}>
            {t('listRestart')}
          </button>
        ) : null}
        <button
          type="button"
          className="cl-drop"
          aria-label={t('listClose')}
          title={t('listClose')}
          onClick={closeCopiedList}
        >
          <Icon name="close" size={18} />
        </button>
      </header>
      <div className="cl-body">
        {items.length === 0 && !why ? (
          <div className="cl-none" data-empty>
            <Icon name="build" size={44} />
            <h3>{t('listEmpty')}</h3>
            <p>{t('listEmptyText')}</p>
          </div>
        ) : (
          <>
            {justWorn ? (
              <p className="cl-worn">
                <b>{nameOf(justWorn, texts)}</b> <WearHere card={cardOf(justWorn)} />
              </p>
            ) : null}
            {why ? (
              <div className="cl-none">
                <h3>{t(WHOSE[why])}</h3>
                <PlayedChoices who={who} />
              </div>
            ) : best ? (
              <Best item={best} isWhole={waiting === 0} isOnly={items.length === 1} />
            ) : (
              <div className="cl-none">
                <h3>{none && t(none[0])}</h3>
                {none?.[1] ? <p>{t(none[1])}</p> : null}
              </div>
            )}
            {best && items.length === 1 ? <p className="cl-hint">{t('listOneMore')}</p> : null}
            {groups.map(({ title, items: of }) => (
              <section key={title ?? ''} aria-label={title ?? undefined}>
                {title ? <h4>{title}</h4> : null}
                <ol>
                  {of.map((item) => (
                    <Row
                      key={item.id}
                      item={item}
                      isTie={best !== null && item.rank === 1}
                      under={title}
                      isOrdered={best !== null}
                      isOpen={open === item.id}
                      onOpen={() => setOpen(open === item.id ? null : item.id)}
                    />
                  ))}
                </ol>
              </section>
            ))}
            {shown.length < rest.length || (isAll && rest.length > SHORT + 1) ? (
              <button type="button" className="secondary cl-all" onClick={() => setAll(!isAll)}>
                {isAll ? t('listFewer') : t('listAll', { n: n(items.length) })}
              </button>
            ) : null}
          </>
        )}
      </div>
    </section>
  )
}

/** Over what is seen of the tab, as the whole answer of one item. */
export function CopiedListOver(): React.JSX.Element | null {
  const isOpen = useCopiedList((state) => state.isOpen)
  const box = useRef<HTMLDivElement>(null)
  // Another tab, or the item of another moment: it does not come back open by itself.
  useEffect(() => closeCopiedList, [])
  useEffect(() => {
    const over = box.current
    if (isOpen && over) {
      over.style.setProperty('--seen-from', `${over.closest('.pl-room')?.scrollTop ?? 0}px`)
      over.focus({ preventScroll: true })
    }
  }, [isOpen])
  useEffect(() => {
    // The pressed button may leave the list, and the focus goes to the page itself.
    const onKey = ({ key, target }: KeyboardEvent): void => {
      if (key === 'Escape' && target === document.body) {
        closeCopiedList()
      }
    }
    if (isOpen) {
      document.addEventListener('keydown', onKey)
      return () => document.removeEventListener('keydown', onKey)
    }
    return undefined
  }, [isOpen])
  return isOpen ? (
    <div
      ref={box}
      className="pl-over"
      tabIndex={-1}
      onKeyDown={(event) => event.key === 'Escape' && closeCopiedList()}
      onClick={(event) => event.target === event.currentTarget && closeCopiedList()}
    >
      <CopiedList />
    </div>
  ) : null
}
