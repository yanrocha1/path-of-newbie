import type { CopiedHead } from '../../../../shared/poe2/copied-item'
import type { ItemSlot } from '../../../../shared/poe2/highlight-targets'
import type { OwnSlot } from '../../../../shared/poe2/live'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { NO_ART, type PieceArt } from '../build/piece-art'
import { PieceFigure } from '../shell/PieceFigure'
import { SLOT_WORDS } from './slot-words'
import '../styles/poe2-gear.css'

export type BoardPiece = Pick<CopiedHead, 'name' | 'kind' | 'rarity'> & { readonly art: PieceArt }

/** In the game's own arrangement, as in the Build tab. */
const WORN = [
  ['Weapon 1', 'weapon'],
  ['Helmet', 'helmet'],
  ['Amulet', 'amulet'],
  ['Weapon 2', 'offhand'],
  ['Ring 1', 'ring1'],
  ['Body Armour', 'body'],
  ['Ring 2', 'ring2'],
  ['Gloves', 'gloves'],
  ['Belt', 'belt'],
  ['Boots', 'boots']
] as const satisfies readonly (readonly [OwnSlot, ItemSlot])[]
const ON_THE_BELT = [
  ['Flask 1', 'lifeFlask'],
  ['Flask 2', 'manaFlask'],
  ['Charm 1', 'charm1'],
  ['Charm 2', 'charm2'],
  ['Charm 3', 'charm3']
] as const satisfies readonly (readonly [OwnSlot, ItemSlot])[]

type BoardProps = {
  /** Copied just now, and lit; those kept from before are there without light. */
  copied: ReadonlyMap<OwnSlot, BoardPiece>
  kept: ReadonlyMap<OwnSlot, BoardPiece>
  chosen: OwnSlot | null
  onChoose: (slot: OwnSlot) => void
}

/** Where each piece goes: a mark in the stone while there is none, and the piece's own shape after. */
export function PieceBoard({ copied, kept, chosen, onChoose }: BoardProps): React.JSX.Element {
  const { t } = useText()
  const place = ([own, slot]: readonly [OwnSlot, ItemSlot], isOnBelt: boolean) => {
    const now = copied.get(own)
    const piece = now ?? kept.get(own)
    const name = piece ? (piece.name ?? t('copiedUnnamed')) : t('checkEmpty')
    const figure = (
      <PieceFigure
        slot={slot}
        {...(piece?.art ?? NO_ART)}
        kind={piece?.kind ?? null}
        empty={!piece}
      />
    )
    return (
      <button
        key={own}
        type="button"
        disabled={!piece}
        className={[
          isOnBelt ? '' : `slot ${slot}`,
          piece ? piece.rarity : 'empty',
          now ? 'lit' : '',
          chosen === own ? 'chosen' : ''
        ].join(' ')}
        data-state={now ? 'new' : piece ? 'kept' : undefined}
        aria-label={`${t(SLOT_WORDS[own])}: ${name}`}
        aria-pressed={piece ? chosen === own : undefined}
        title={t(SLOT_WORDS[own])}
        onClick={() => onChoose(own)}
      >
        {isOnBelt ? <i>{figure}</i> : figure}
        {now ? <Icon name="accept" size={16} /> : null}
      </button>
    )
  }
  return (
    <div className="piece-board">
      <div className="gear-board">
        <div className="inventory">{WORN.map((one) => place(one, false))}</div>
        <div className="flask-belt">{ON_THE_BELT.map((one) => place(one, true))}</div>
      </div>
    </div>
  )
}
