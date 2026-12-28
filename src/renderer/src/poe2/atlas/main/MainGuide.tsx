import { useMemo, useRef, useState } from 'react'
import { findAtlasPoints } from '../../../../../shared/poe2/atlas'
import { useText } from '../../i18n/use-text'
import { Icon } from '../../shell/Icon'
import { AtlasGameQuestion } from '../AtlasGameQuestion'
import { AtlasNotices } from '../AtlasNotices'
import { AtlasPartHead } from '../AtlasNextStep'
import { undoAtlas } from '../atlas-progress'
import { useGameInAtlas } from '../game-in-atlas'
import { useAtlasWords } from '../use-atlas-words'
import { AskedOption } from './AskedOption'
import { MainFinish } from './MainFinish'
import { MainMenu, type MenuEntry } from './MainMenu'
import { optionOf } from './mark-point'
import { PointCard } from './PointCard'
import { useEscape } from './use-escape'
import { useKeptFocus } from './use-kept-focus'
import type { MainAtlas } from './use-main-atlas'

const THEN = 2
const FOUND = 12

type Ask = { atlas: MainAtlas; onOpen: (id: number) => void }

function PointRows({ atlas, ids, onOpen }: Ask & { ids: readonly number[] }): React.JSX.Element {
  const { t } = useText()
  const { pointTitle } = useAtlasWords()
  const { tree, numbers, options, steps, placed } = atlas
  return (
    <ol className="main-then">
      {ids
        .flatMap((id) => tree.nodes[String(id)] ?? [])
        .map((node) => {
          const wanted = optionOf(options, steps, node.id)
          const at = node.options.findIndex(({ id }) => id === wanted)
          const isPlaced = placed.includes(node.id)
          return (
            <li key={node.id}>
              <button type="button" onClick={() => onOpen(node.id)}>
                <b>{isPlaced ? '✓' : numbers.get(node.id)}</b>
                <span lang={node.name ? tree.language : undefined}>
                  {pointTitle(node, numbers.get(node.id))}
                </span>
                {at === -1 || isPlaced ? null : (
                  <small>{t('atlasChooseShort', { n: at + 1 })}</small>
                )}
              </button>
            </li>
          )
        })}
    </ol>
  )
}

function Found({ atlas, asked, onOpen }: Ask & { asked: string }): React.JSX.Element {
  const { t } = useText()
  const { tree } = atlas
  const found = useMemo(() => findAtlasPoints(tree, asked), [tree, asked])
  const more = found.length - FOUND
  const hides = Object.values(tree.nodes).some((node) => node.hides)
  return (
    <>
      <PointRows atlas={atlas} ids={found.slice(0, FOUND).map(({ id }) => id)} onOpen={onOpen} />
      <p className="muted" role="status">
        {found.length === 0
          ? t('atlasSearchNone')
          : more > 0
            ? t('atlasSearchMore', { n: more })
            : null}
      </p>
      {/* Always the same words: saying it only for some searches would tell what is hidden. */}
      {hides ? <p className="muted">{t('atlasSearchHidden')}</p> : null}
    </>
  )
}

/** What an AI or a file wrote about the stretch of the next point; the app's own route has nothing. */
function PartWords({ atlas }: { atlas: MainAtlas }): React.JSX.Element | null {
  const { parts, next } = atlas
  const index = parts.findIndex(({ steps }) => steps.some(({ point }) => point === next?.id))
  const part = parts[index]
  return part && (part.title || part.goal || part.warning !== null || part.why.length > 0) ? (
    <AtlasPartHead part={part} index={index} count={parts.length} />
  ) : null
}

/** Beside the map and always in the same place: the next point, or the one the person pressed. */
export function MainGuide(props: {
  atlas: MainAtlas
  openId: number | null
  onClose: () => void
  /** Opens a point and takes the map to it. */
  onOpen: (id: number) => void
  entries: readonly MenuEntry[]
  copied: 'yes' | 'no' | null
  /** In place of all of it, while a route is being made. */
  making: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const { atlas, openId, copied, making, onOpen } = props
  const { tree, next, left, canUndo } = atlas
  // One question at a time, and whose the points are comes first.
  const isAsked = useGameInAtlas(({ question }) => question !== null)
  const [asked, setAsked] = useState('')
  /** The point whose other options are in sight. */
  const [listOf, setListOf] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const kept = useKeptFocus(box)
  const opened = tree.nodes[String(openId)]
  const node = opened ?? next
  const isOther = node?.id !== next?.id
  // With another point open, the next one is in no card.
  const first = isOther ? 0 : 1
  const then = left.slice(first, first + THEN)
  const isSearching = !making && asked.trim() !== ''
  const isListed = !making && !isSearching && node !== undefined && listOf === node.id
  useEscape(isListed, () => setListOf(null))
  useEscape(isSearching, () => setAsked(''))
  const open = (id: number): void => {
    setAsked('')
    setListOf(null)
    onOpen(id)
  }
  return (
    <div className="main-side" ref={box} {...kept}>
      {making ? null : (
        <div className="main-bar">
          <input
            type="search"
            aria-label={t('atlasSearch')}
            placeholder={t('atlasSearch')}
            value={asked}
            onChange={(event) => setAsked(event.target.value)}
          />
          {canUndo ? (
            <button
              type="button"
              className="secondary square"
              aria-label={t('undo')}
              title={t('undo')}
              onClick={() => undoAtlas(tree.id)}
            >
              <Icon name="undo" />
            </button>
          ) : null}
          <MainMenu entries={props.entries} />
        </div>
      )}
      <div className="main-guide">
        <AtlasNotices />
        <p role="status" className={copied === 'no' ? 'loss' : 'muted'}>
          {copied ? t(copied === 'yes' ? 'atlasCopied' : 'atlasNotCopied') : null}
        </p>
        {making ??
          (isSearching ? (
            <Found atlas={atlas} asked={asked} onOpen={open} />
          ) : (
            <>
              {node ? (
                <PointCard
                  atlas={atlas}
                  node={node}
                  isListed={isListed}
                  onList={(shown) => setListOf(shown ? node.id : null)}
                  onClose={isOther ? props.onClose : undefined}
                />
              ) : (
                <MainFinish atlas={atlas} />
              )}
              <PartWords atlas={atlas} />
              {then.length > 0 ? (
                <>
                  <h3>{t('atlasThen')}</h3>
                  <PointRows atlas={atlas} ids={then} onOpen={open} />
                </>
              ) : null}
            </>
          ))}
      </div>
      {making ? null : isAsked ? (
        <AtlasGameQuestion isAside />
      ) : (
        <AskedOption atlas={atlas} onOpen={open} />
      )}
    </div>
  )
}
