import { useMemo, useRef, useState } from 'react'
import type { CopiedItemCard } from '../../../../shared/poe2/copied-item'
import type { Poe2CompactTree } from '../../../../shared/poe2/tree'
import { ClassArt } from '../art/ClassArt'
import type { TreeArt } from '../art/game-art/tree-art'
import { UnsaidLine } from '../build/UnsaidLine'
import { sayCard } from '../copied-item/kept-words'
import { useWordsIn } from '../game-tip/game-texts'
import { Icon } from '../shell/Icon'
import { MoreMenu, type MoreItem } from '../system/MoreMenu'
import { inGameWords } from '../tree/tree-words'
import { AheadLine } from './AheadLine'
import type { FallenHelp } from './Fallen'
import { copiedHere, PlayingCopied } from './PlayingCopied'
import { PlayingGear } from './PlayingGear'
import { PlayingHappened, type Happened } from './PlayingHappened'
import { PlayingLevel } from './PlayingLevel'
import { PlayingNext } from './PlayingNext'
import { PlayingNumbers } from './PlayingNumbers'
import { PlayingPath } from './PlayingPath'
import { PlayingProgress } from './PlayingProgress'
import { PlayingSkill } from './PlayingSkill'
import { PlayingStep } from './PlayingStep'
import { PlayingWhere } from './PlayingWhere'
import type { PlayingTreeData } from './playing-scene'
import { iconNamed } from './known-icon'
import type { PlayingPart } from './playing-part'
import { useAfterHand } from './step-in-playing'
import { useNewLevel, useNewPhase } from './use-new-phase'
import { useRoomSize } from './use-room-size'
import { usePointAhead } from './use-point-ahead'

/** Only the worst of what is missing; the Build tab has the rest. */
function Lack({ view, texts, act }: PlayingPart): React.JSX.Element | null {
  const [lack] = view.lacks ?? []
  return lack ? (
    <button
      type="button"
      className="pl-lack"
      data-basis={lack.basis}
      title={texts.t('playOpenBuild')}
      onClick={() => act({ name: 'playing-open', place: 'build' })}
    >
      <Icon name={iconNamed(lack.icon)} size={20} />
      <span>{lack.title}</span>
    </button>
  ) : null
}

/** A file of the game's planner says neither: what lacks would be only that, once for each piece. */
function Unsaid(props: PlayingPart): React.JSX.Element | null {
  const { view, texts, act } = props
  return view.unsaid ? (
    <div className="pl-unsaid">
      <UnsaidLine
        unsaid={view.unsaid}
        t={texts.t}
        onFollow={view.canFollow ? () => act({ name: 'playing-open', place: 'follow-game' }) : null}
        onPieces={() => act({ name: 'playing-open', place: 'pieces' })}
        button="action"
      />
    </div>
  ) : (
    <Lack {...props} />
  )
}

/** Where the answer of an item goes, while a copied item gets none. */
function CopyOff({ texts, act }: PlayingPart): React.JSX.Element {
  const { t } = texts
  return (
    <div className="pl-unsaid pl-copy-off">
      <p>{t('playCopyOff')}</p>
      <p>{t('besideCopy')}</p>
      <button
        type="button"
        className="action"
        onClick={() => act({ name: 'playing-open', place: 'copied-setting' })}
      >
        {t('liveTurnOn')}
      </button>
    </div>
  )
}

/** What the person needs while the game is on: the same in the tab and on the second screen. It
 *  knows nothing of where it is; everything comes in and goes out through here. */
export function PlayingPanel(
  props: PlayingPart & {
    /** Undefined while it is read, null when it cannot be. */
    tree: Poe2CompactTree | null | undefined
    /** The game's drawings for that tree; null while they are read. */
    art: TreeArt | null
    copied: CopiedItemCard | null
    /** The answer of that item, where the window has it. */
    whole?: React.ReactNode
    /** The search of the item copied last, for the person to change. */
    adjust?: React.ReactNode
    /** Looks closer at its value, where the window may ask that. */
    onCheck?: (id: string) => void
    /** The way to the list of what was copied, and the list once it is open, where the window has it. */
    many?: React.ReactNode
    manyOpen?: React.ReactNode
    /** Help after a death, where the window has it. */
    fallen?: FallenHelp | null
    /** One thing to ask of the campaign, where the window may ask. */
    asks?: React.ReactNode
    /** For how long, where the window has it. */
    time?: React.ReactNode
    tools?: readonly MoreItem[]
  }
): React.JSX.Element {
  const { view, texts, act, tree, art, copied, fallen } = props
  const { t } = texts
  const part = { view, texts, act }
  const words = useWordsIn(view.gameLanguage, view.gameTexts)
  const data = useMemo(
    (): PlayingTreeData | null | undefined =>
      tree && { shown: inGameWords(tree, words), english: tree, art, words },
    [tree, art, words]
  )
  const [reading, setReading] = useState<string | null>(null)
  const [more, setMore] = useState(false)
  /** The line it is open for: what comes after it, once solved, is another. */
  const [where, setWhere] = useState<string | null>(null)
  const openWhere = (): void => {
    act({ name: 'playing-where' })
    setMore(false)
    setWhere(view.ahead?.line ?? null)
  }
  const ahead = usePointAhead(part, data)
  const lack = view.ahead
  const isWhere = lack !== undefined && where === lack.line
  /** What the person opened stays until they close it; the rest waits for its turn. */
  const opened =
    fallen?.answer ??
    (isWhere ? (
      <PlayingWhere texts={texts} ahead={lack} onAgain={openWhere} onClose={() => setWhere(null)} />
    ) : null)
  // One at a time: a death, then a new level, then what comes next.
  const line =
    fallen?.line ??
    (lack && !fallen && (isWhere || !view.levelNews) ? (
      <AheadLine ahead={lack} texts={texts} onWhere={openWhere} />
    ) : (
      props.asks
    ))
  const trial = view.tree?.ascendancy ?? null
  const card = copiedHere(view, copied)
  // With a few pieces brought, their numbers come before the word on the others.
  const hasOwnNumbers = view.numbersAre === 'mine' && view.unsaid !== undefined
  const room = useRef<HTMLDivElement>(null)
  const size = useRoomSize(room)
  const road = useAfterHand(room, view.road?.id ?? '', view.road ?? null)
  const panel = useRef<HTMLDivElement>(null)
  const top = useRef<HTMLDivElement>(null)
  useNewPhase(top, view)
  // After it: a new phase ends whatever was still moving.
  useNewLevel(panel, view)
  const item = card ? (
    <PlayingCopied
      {...part}
      card={card}
      open={reading}
      onOpen={setReading}
      whole={props.whole}
      onCheck={props.onCheck}
      adjust={props.adjust}
      many={props.many}
    />
  ) : null
  const { levelNews } = view
  const all: Happened[] = [
    ...(card
      ? [
          {
            key: `item ${card.id}`,
            title: card.head.name ?? t('copiedUnnamed'),
            answer: sayCard(card, texts)?.answer ?? t('copiedLooking'),
            whole: item
          }
        ]
      : []),
    ...(levelNews && !fallen
      ? [
          {
            key: `level ${levelNews.of} ${levelNews.level}`,
            title: levelNews.title,
            answer: null,
            whole: <PlayingLevel {...part} />
          }
        ]
      : [])
  ]
  const isWide = size === 'wide'
  const happened = isWide ? null : <PlayingHappened all={all} />

  return (
    <div ref={room} className="pl-room">
      <div ref={panel} className="pl-panel">
        <ClassArt character={{ className: view.who, ascendancy: view.who }} />
        <div ref={top} className="pl-top">
          {road ? (
            <PlayingStep road={road} texts={texts} act={act} notice={line} />
          ) : (
            <PlayingNext
              {...part}
              ahead={ahead}
              notice={line}
              ascendancy={trial === null ? null : (data?.shown.nodes[String(trial)]?.name ?? null)}
            />
          )}
          <PlayingProgress {...part} time={props.time} />
        </div>
        {size === 'narrow' ? happened : null}
        <PlayingPath
          {...part}
          data={data}
          ahead={ahead}
          isResting={road !== null}
          opened={opened}
          isLevelQuiet={Boolean(fallen) || !isWide}
          tools={
            <MoreMenu
              name={t('playMoreTools')}
              className="pl-tool"
              items={[
                { symbol: 'book', name: t('playMoreOf'), onPress: () => setMore(!more) },
                ...(props.tools ?? [])
              ]}
            />
          }
        />
        <PlayingNumbers {...part} />
        <div className="pl-side">
          {size === 'low' ? happened : null}
          <PlayingGear {...part} />
          {card ? (
            isWide && item
          ) : (
            <>
              {view.copied === 'off' ? <CopyOff {...part} /> : null}
              {props.many}
              {hasOwnNumbers ? null : <Unsaid {...part} />}
            </>
          )}
          {!card && hasOwnNumbers ? <Unsaid {...part} /> : null}
        </div>
        {more ? <PlayingSkill {...part} onClose={() => setMore(false)} /> : null}
        {props.manyOpen}
      </div>
    </div>
  )
}
