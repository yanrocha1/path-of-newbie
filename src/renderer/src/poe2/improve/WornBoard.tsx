import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import type { OwnPlace } from '../../../../shared/poe2/live'
import { placeOf } from '../../../../shared/poe2/live/worn-place'
import { useText } from '../i18n/use-text'
import { PieceDrawing } from '../shell/PieceFigure'
import { Icon } from '../shell/Icon'
import { figureOf } from '../shopping/piece-look'
import { Leather } from '../system/Leather'
import { keepSquares } from '../system/PiecePlaces'
import { SetMark } from '../system/SetMark'
import type { Known } from './found-words'
import { VERDICT, whyWords } from './verdict-words'
import type { WornCell } from './worn-cells'

/** The three columns of the game's inventory, from top to bottom. */
const COLUMNS = [
  ['Weapon 1', 'Ring 1', 'Gloves'],
  ['Helmet', 'Body Armour', 'Belt'],
  ['Weapon 2', 'Amulet', 'Ring 2', 'Boots']
] as const satisfies readonly (readonly OwnPlace[])[]
const SECOND = ['Weapon 1 Swap', 'Weapon 2 Swap'] as const satisfies readonly OwnPlace[]
const BELT = ['Flask 1', 'Flask 2', 'Charm 1', 'Charm 2', 'Charm 3'] as const

/** The drawing of the piece, or the mark carved in its place. */
export function CellFigure({ cell }: { cell: WornCell }): React.JSX.Element {
  const { slot, item } = cell
  const place: ItemSlot | undefined = placeOf(slot)
  return place ? (
    figureOf(place, item)
  ) : (
    <PieceDrawing art={{ image: item.image, picture: item.picture ?? null }}>
      <Icon name="gems" inherit size={28} />
    </PieceDrawing>
  )
}

type Choosing = {
  readonly known: Known
  readonly chosen: OwnPlace | null
  readonly onChoose: (slot: OwnPlace) => void
}

/** One place: its piece at the size the game has it, and what the app thinks of it in words. */
function Cell(props: Choosing & { cell: WornCell; brief?: boolean }): React.JSX.Element {
  const { cell, known, chosen, onChoose, brief } = props
  const { t } = useText()
  const { slot, item, verdict, why, isTaken } = cell
  const { icon, word } = VERDICT[verdict]
  const set = slot.startsWith('Weapon') ? (slot.endsWith('Swap') ? 2 : 1) : null
  const said = why.is === 'ask' ? t('wornNotYet') : t(word)
  const reason = isTaken ? t('gearHandTaken') : whyWords(why, known)
  return (
    <button
      type="button"
      className="wn-cell"
      data-place={slot}
      data-tall={set !== null || slot === 'Body Armour' || undefined}
      data-small={/^(?:Ring|Amulet|Jewel|Belt|Charm)/.test(slot) || undefined}
      data-verdict={isTaken ? undefined : verdict}
      data-empty={item.name === null || undefined}
      aria-pressed={chosen === slot}
      aria-label={[
        set === 2 ? `${item.slotName}, ${t('wornSet', { n: 2 })}` : item.slotName,
        item.name,
        isTaken ? null : said,
        reason
      ]
        .filter(Boolean)
        .join('. ')}
      title={brief ? `${item.slotName}: ${said}. ${reason}` : undefined}
      onClick={() => onChoose(slot)}
    >
      <span className="wn-picture">
        <CellFigure cell={cell} />
      </span>
      {brief ? (
        <span className="wn-mark">
          <Icon name={icon} inherit size={14} />
        </span>
      ) : (
        <span className="wn-words">
          <span>
            {set ? <SetMark set={set} size="small" /> : null}
            {item.slotName}
          </span>
          {isTaken ? null : (
            <b>
              <Icon name={icon} inherit size={14} />
              {said}
            </b>
          )}
          <small>{reason}</small>
        </span>
      )}
    </button>
  )
}

/** Small pictures side by side, and under them one sentence: that of the one with most to say. */
function Group(
  props: Choosing & {
    title: string
    cells: readonly WornCell[]
    none: string
    /** In the place of what would be said of each. */
    notice?: string | null
  }
) {
  const { title, cells, none, known, notice } = props
  const { t } = useText()
  const order = ['first', 'better', 'unseen', 'empty', 'good', 'waiting', 'unmeasured'] as const
  const [top] = cells.toSorted((a, b) => order.indexOf(a.verdict) - order.indexOf(b.verdict))
  const alike = cells.filter(({ verdict }) => verdict === top?.verdict).length
  const said = top && (top.why.is === 'ask' ? t('wornNotYet') : t(VERDICT[top.verdict].word))
  return (
    <section className="wn-group">
      <h3>{title}</h3>
      {top ? (
        <div>
          {cells.map((cell) => (
            <Cell {...props} key={cell.slot} cell={cell} brief />
          ))}
        </div>
      ) : null}
      <p data-verdict={notice ? undefined : top?.verdict}>
        {notice ? (
          notice
        ) : top && said ? (
          <>
            <b>{alike > 1 ? `${said} (${alike})` : said}.</b> {whyWords(top.why, known)}
          </>
        ) : (
          none
        )}
      </p>
    </section>
  )
}

/** The whole equipment at once, where the game has it: the first set of weapons beside the body, the
 *  second one apart under it, with the jewels of the tree and the belt. */
export function WornBoard(
  props: Choosing & { cells: readonly WornCell[]; of: 'person' | 'build' }
): React.JSX.Element {
  const { cells, of } = props
  const { t } = useText()
  const jewels = cells.filter(({ slot }) => slot.startsWith('Jewel'))
  const unknown = jewels.filter(({ verdict }) => verdict === 'unseen').length
  const at = (slots: readonly OwnPlace[]): WornCell[] =>
    slots.flatMap((slot) => cells.find((cell) => cell.slot === slot) ?? [])
  return (
    <Leather className="wn-board" label={t(of === 'person' ? 'wornBoard' : 'wornBuildBoard')}>
      <div className="wn-places" onLoadCapture={keepSquares}>
        <div className="wn-body">
          {COLUMNS.map((slots, column) => (
            <div key={column}>
              {at(slots).map((cell) => (
                <Cell {...props} key={cell.slot} cell={cell} />
              ))}
            </div>
          ))}
        </div>
        <div className="wn-apart">
          <section className="wn-second" aria-label={t('wornSet', { n: 2 })}>
            {at(SECOND).map((cell) => (
              <Cell {...props} key={cell.slot} cell={cell} />
            ))}
          </section>
          <Group
            {...props}
            title={t('wornJewels')}
            cells={jewels}
            notice={
              unknown === 0
                ? null
                : t(unknown === jewels.length ? 'wornJewelsUnknown' : 'wornJewelsSome', {
                    n: unknown
                  })
            }
            none={t('wornJewelsNone')}
          />
          <Group {...props} title={t('wornBelt')} cells={at(BELT)} none="" />
        </div>
      </div>
    </Leather>
  )
}
