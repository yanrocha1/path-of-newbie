import { usePage } from './page-context'
import { isScene, type PaintingId } from './paintings'

/** A painting of ours behind the words, with the dark side under them. */
export function Backdrop({ id }: { id: PaintingId | null }): React.JSX.Element | null {
  const { painting } = usePage()
  const image = id && painting(id)
  return id && image ? (
    <div
      className="doc-art"
      data-art={isScene(id) ? id : 'class'}
      style={{ '--art': image } as React.CSSProperties}
      aria-hidden="true"
    />
  ) : null
}
