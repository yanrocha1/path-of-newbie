import { useMemo, useRef, useState } from 'react'
import { atlasWithin, findAtlasPoints, type AtlasPackage } from '../../../../../shared/poe2/atlas'
import { useText } from '../../i18n/use-text'
import { PointArt } from '../../map-room/PointArt'
import { ThenList } from '../../map-room/ThenList'
import { Field } from '../../system/Field'
import { ListRow, Rows } from '../../system/Rows'
import { usePoe2Preferences } from '../../preferences/preferences-store'
import { useAtlasData } from '../atlas-data'
import { AtlasNotices } from '../AtlasNotices'
import { AtlasPartHead } from '../AtlasNextStep'
import { RouteAsked } from '../RouteAsked'
import { useAtlasWords } from '../use-atlas-words'
import { MainFinish } from './MainFinish'
import { optionOf } from './mark-point'
import { PointCard } from './PointCard'
import { useEscape } from '../../map-room/use-escape'
import { useKeptFocus } from '../../map-room/use-kept-focus'
import type { MainAtlas } from './use-main-atlas'

const FOUND = 12

type Ask = {
  atlas: MainAtlas
  onOpen: (id: number) => void
  /** Lights on the map the one under the mouse or the keyboard. */
  onSpot: (id: number | null) => void
}
/** Of the route, the ones with a name of their own; the small ones between them are only steps. */
const isNamed = (tree: MainAtlas['tree'], id: number): boolean =>
  ['notable', 'choice'].includes(tree.nodes[String(id)]?.point ?? '')

function PointRows(
  props: Ask & {
    label: string
    ids: readonly number[]
    openId?: number | null
    /** How many points after the next one. */
    stepsTo?: (id: number) => number
  }
): React.JSX.Element {
  const { t } = useText()
  const { pointTitle } = useAtlasWords()
  const { atlas, ids, label, openId, onOpen, onSpot, stepsTo } = props
  const { tree, numbers, options, steps, placed } = atlas
  return (
    <Rows label={label}>
      {ids
        .flatMap((id) => tree.nodes[String(id)] ?? [])
        .map((node) => {
          const wanted = optionOf(options, steps, node.id)
          const at = node.options.findIndex(({ id }) => id === wanted)
          const away = stepsTo?.(node.id) ?? 0
          const option = at === -1 ? undefined : t('atlasChooseShort', { n: at + 1 })
          const isPlaced = placed.includes(node.id)
          return (
            <ListRow
              key={node.id}
              order={numbers.get(node.id)}
              picture={<PointArt icon={node.icon && `atlas/${node.icon}`} />}
              title={pointTitle(node, numbers.get(node.id))}
              text={stepsTo && option}
              aside={
                isPlaced
                  ? t('legendPlaced')
                  : stepsTo
                    ? away > 1
                      ? t('treeSteps', { n: away })
                      : undefined
                    : option
              }
              chosen={node.id === openId || undefined}
              onPress={() => onOpen(node.id)}
              onOver={(isOver) => onSpot(isOver ? node.id : null)}
            />
          )
        })}
    </Rows>
  )
}

function Found({ atlas, asked, onOpen, onSpot }: Ask & { asked: string }): React.JSX.Element {
  const { t } = useText()
  const { tree } = atlas
  const both = useAtlasData((state) => state.both)
  const spoilers = usePoe2Preferences((state) => state.spoilers)
  const twins = useMemo(
    () =>
      (both ? [both.en, both.pt] : [])
        .flatMap((one) => atlasWithin(one, spoilers))
        .filter(({ id }) => id === tree.id),
    [both, spoilers, tree.id]
  )
  const found = useMemo(() => findAtlasPoints(tree, asked, twins), [tree, asked, twins])
  const more = found.length - FOUND
  const hides = Object.values(tree.nodes).some((node) => node.hides)
  return (
    <section className="mr-part">
      <PointRows
        atlas={atlas}
        label={t('atlasSearch')}
        ids={found.slice(0, FOUND).map(({ id }) => id)}
        onOpen={onOpen}
        onSpot={onSpot}
      />
      <p className="mr-quiet" role="status">
        {found.length === 0
          ? t('atlasSearchNone')
          : more > 0
            ? t('atlasSearchMore', { n: more })
            : null}
      </p>
      {/* Always the same words: saying it only for some searches would tell what is hidden. */}
      {hides ? <p className="mr-quiet">{t('atlasSearchHidden')}</p> : null}
    </section>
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
export function AtlasSide(props: {
  atlas: MainAtlas
  file: AtlasPackage
  openId: number | null
  onNext: () => void
  /** Opens a point and takes the map to it. */
  onOpen: Ask['onOpen']
  onSpot: Ask['onSpot']
  onMore: () => void
  copied: 'yes' | 'no' | null
  /** In place of the point, while each is open. */
  more: React.ReactNode
  making: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const { atlas, file, openId, copied, making, more, onOpen, onSpot } = props
  const { tree, next, left } = atlas
  const [asked, setAsked] = useState('')
  /** The point whose other options are in sight. */
  const [listOf, setListOf] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const kept = useKeptFocus(box)
  const opened = tree.nodes[String(openId)]
  const node = opened ?? next
  const isOther = node?.id !== next?.id
  // With another point open, the next one has no place but here.
  const then = left.filter((id, at) => (at === 0 ? isOther : isNamed(tree, id)))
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
    <div className="mr-column ar-side" ref={box} {...kept}>
      {making ? null : (
        <div className="mr-search">
          <Field
            type="search"
            label={t('atlasSearch')}
            labelHidden
            symbol="find"
            placeholder={t('atlasSearch')}
            value={asked}
            onChange={(event) => setAsked(event.target.value)}
          />
        </div>
      )}
      <AtlasNotices />
      <p role="status" className={copied === 'no' ? 'mr-bad' : 'mr-quiet'}>
        {copied ? t(copied === 'yes' ? 'atlasCopied' : 'atlasNotCopied') : null}
      </p>
      <RouteAsked atlas={file} />
      {making ??
        (isSearching ? (
          <Found atlas={atlas} asked={asked} onOpen={open} onSpot={onSpot} />
        ) : (
          (more ?? (
            <>
              {node ? (
                <PointCard
                  atlas={atlas}
                  node={node}
                  isListed={isListed}
                  onList={(shown) => setListOf(shown ? node.id : null)}
                  onBack={isOther ? props.onNext : undefined}
                />
              ) : (
                <MainFinish atlas={atlas} file={file} onMore={props.onMore} />
              )}
              <PartWords atlas={atlas} />
              {then.length > 0 ? (
                <ThenList title={t('atlasThen')}>
                  <PointRows
                    atlas={atlas}
                    label={t('atlasThen')}
                    ids={then}
                    openId={openId}
                    stepsTo={(id) => left.indexOf(id)}
                    onOpen={open}
                    onSpot={onSpot}
                  />
                </ThenList>
              ) : null}
            </>
          ))
        ))}
    </div>
  )
}
