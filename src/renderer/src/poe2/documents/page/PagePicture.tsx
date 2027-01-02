import { useState } from 'react'
import { captionOf, type Picture } from '../../../../../shared/poe2/documents'
import type { PictureKey } from '../../../../../shared/poe2/game-pictures'
import { isScene, paintingOf, type PaintingId } from './paintings'
import { usePage } from './page-context'
import { PageLink, PageWords } from './PageWords'
import { isPictureShown, keysOf } from './picture-keys'
import { useFirstPicture } from './use-first-picture'

const WIKI_PAGE = 'https://www.poe2wiki.net/wiki/File:'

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

function Framed(props: {
  picture: Picture
  address: string
  wikiKey?: PictureKey | null
}): React.JSX.Element | null {
  const { picture, address, wikiKey = null } = props
  const { t } = usePage()
  const [broken, setBroken] = useState<string | null>(null)
  if (broken === address) {
    return null
  }
  const hasCredit = picture.from === 'wiki' && wikiKey !== null
  return (
    <figure className="doc-figure" data-from={picture.from}>
      <span className="doc-plate">
        <img
          src={address}
          onError={() => setBroken(address)}
          alt={captionOf(picture) || (picture.from === 'name' ? picture.name : '')}
        />
      </span>
      {picture.caption.length > 0 || hasCredit ? (
        <figcaption>
          <PageWords words={picture.caption} />
          {hasCredit ? (
            <small>
              <PageLink
                url={`${WIKI_PAGE}${encodeURIComponent(wikiKey.slice('wiki:'.length))}`}
                text={t('docFromWiki')}
              />
            </small>
          ) : null}
        </figcaption>
      ) : null}
    </figure>
  )
}

const wikiIn = (keys: readonly PictureKey[]): PictureKey | null =>
  keys.find((key) => key.startsWith('wiki:')) ?? null

function LivePicture({ picture }: { picture: Picture }): React.JSX.Element | null {
  const keys = keysOf(picture, usePage().known)
  const { came, mark } = useFirstPicture(keys)
  return came ? (
    <Framed picture={picture} address={came.address} wikiKey={wikiIn([came.key])} />
  ) : (
    mark
  )
}

/** What the AI asked for, at its own size at most. Until it comes, and when there is none, nothing of
 *  it is on the page: what is around closes the place. */
export function PagePicture({ picture }: { picture: Picture | null }): React.JSX.Element | null {
  const context = usePage()
  if (!picture || !isPictureShown(picture, context)) {
    return null
  }
  if (picture.from === 'painting') {
    const id = paintingOf({ ...picture, spoiler: false })
    return id && context.painting(id) ? (
      <figure className="doc-figure" data-from="painting">
        <Backdrop id={id} />
        {picture.caption.length > 0 ? (
          <figcaption>
            <PageWords words={picture.caption} />
          </figcaption>
        ) : null}
      </figure>
    ) : null
  }
  if (picture.from === 'attached') {
    const address = context.own(picture.name)
    return address ? <Framed picture={picture} address={address} /> : null
  }
  if (!context.file) {
    return <LivePicture picture={picture} />
  }
  const keys = keysOf(picture, context.known)
  const address = context.file.picture(keys)
  return address ? <Framed picture={picture} address={address} wikiKey={wikiIn(keys)} /> : null
}
