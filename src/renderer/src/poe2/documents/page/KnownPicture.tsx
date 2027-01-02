import { gemImage } from '../../build/gem-look'
import { itemKind } from '../../build/item-look'
import { pieceArt } from '../../build/piece-art'
import { GemStone } from '../../shell/GemStone'
import { Icon } from '../../shell/Icon'
import { ItemIcon } from '../../shell/ItemIcon'
import { PieceDrawing } from '../../shell/PieceFigure'
import type { KnownName } from './known-names'
import { usePage } from './page-context'
import { Photo } from './Photo'
import { keyOfKnown } from './picture-keys'

/** Already in the file, or else our own symbol. */
function InFile(props: { known: KnownName; children: React.ReactNode }): React.JSX.Element {
  const address = usePage().file?.picture([keyOfKnown(props.known)])
  return address ? <Photo address={address} alt="" /> : <>{props.children}</>
}

function Drawing({ known }: { known: KnownName }): React.JSX.Element {
  const { file } = usePage()
  const { kind, name } = known
  const kindOfPiece = kind === 'base' ? itemKind(name) : null
  const ours = kindOfPiece ? <ItemIcon kind={kindOfPiece} /> : <Icon name="charm" inherit />
  if (kind === 'gem') {
    return file ? (
      <InFile known={known}>
        <Icon name="gems" inherit />
      </InFile>
    ) : (
      <GemStone name={name} image={gemImage(name)} />
    )
  }
  return file ? (
    <InFile known={known}>{ours}</InFile>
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
