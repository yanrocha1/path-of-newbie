import { gemImage } from '../../build/gem-look'
import { itemKind } from '../../build/item-look'
import { pieceArt } from '../../build/piece-art'
import { GemStone } from '../../shell/GemStone'
import { Icon } from '../../shell/Icon'
import { ItemIcon } from '../../shell/ItemIcon'
import { PieceDrawing } from '../../shell/PieceFigure'
import type { KnownName } from './known-names'
import { usePage } from './page-context'

function Drawing({ known }: { known: KnownName }): React.JSX.Element {
  const { isFile } = usePage()
  const { kind, name } = known
  const kindOfPiece = kind === 'base' ? itemKind(name) : null
  const ours = kindOfPiece ? <ItemIcon kind={kindOfPiece} /> : <Icon name="charm" inherit />
  if (kind === 'gem') {
    // The game's pictures stay in the app: the file has only our own symbols.
    return isFile ? <Icon name="gems" inherit /> : <GemStone name={name} image={gemImage(name)} />
  }
  return isFile ? (
    ours
  ) : (
    <PieceDrawing
      art={pieceArt({
        isUnique: kind === 'unique',
        name: kind === 'unique' ? name : null,
        base: kind === 'base' ? name : null
      })}
    >
      {ours}
    </PieceDrawing>
  )
}

/** The place keeps the names in line; what the app does not know has no drawing in it. */
export function KnownPicture({ known }: { known: KnownName | null }): React.JSX.Element {
  return (
    <span className="doc-picture" data-kind={known?.kind ?? 'none'} aria-hidden="true">
      {known ? <Drawing known={known} /> : null}
    </span>
  )
}
