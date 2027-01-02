import { usePage } from './page-context'

/** Only its size: what shows is behind it. */
const empty = (width: number, height: number): string =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"/>`)}`

/** One picture of a page. In the file, one that shows in several places is there only once. */
export function Photo(props: {
  address: string
  alt: string
  onError?: () => void
}): React.JSX.Element {
  const { address, alt, onError } = props
  const shared = usePage().file?.shared(address)
  return shared ? (
    <img
      className="doc-photo"
      src={empty(shared.width, shared.height)}
      alt={alt}
      style={{ '--photo': `var(--photo-${shared.n})` } as React.CSSProperties}
    />
  ) : (
    <img src={address} alt={alt} onError={onError} />
  )
}
