import { useState } from 'react'
import { captionOf, type Picture, type Words } from '../../../../../shared/poe2/documents'
import type { PictureKey } from '../../../../../shared/poe2/game-pictures'
import { Backdrop } from './Backdrop'
import { ourGem } from './gem-drawing'
import { usePage } from './page-context'
import { PageLink, PageWords } from './PageWords'
import { Photo } from './Photo'
import { isPictureShown, keysOf } from './picture-keys'
import { paintingOf } from './paintings'
import { useFirstPicture } from './use-first-picture'

const WIKI_PAGE = 'https://www.poe2wiki.net/wiki/File:'

export type Drawn = {
  /** The picture, or the mark that asks for it once its place is seen. */
  readonly figure: React.ReactNode
  /** What stays as words when there is no picture, and after how many paragraphs. */
  readonly rest: { readonly words: Words; readonly at: number | undefined } | null
}

const wikiIn = (keys: readonly PictureKey[]): PictureKey | null =>
  keys.find((key) => key.startsWith('wiki:')) ?? null

function Figure(props: {
  picture: Picture
  kind?: string
  wikiKey?: PictureKey | null
  children: React.ReactNode
}): React.JSX.Element {
  const { picture, kind, wikiKey = null, children } = props
  const { t } = usePage()
  return (
    <figure className="doc-figure" data-from={picture.from} data-kind={kind}>
      {children}
      {picture.caption.length > 0 || wikiKey ? (
        <figcaption>
          <PageWords words={picture.caption} />
          {wikiKey ? (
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

/** What the AI asked for, at its own size at most. Without one there is no place kept for it, and its
 *  words go back to the text. `isOpened`: the person opened what hid it. */
export function usePicture(picture: Picture | null, isOpened = false): Drawn {
  const page = usePage()
  const { known, file } = page
  const isAllowed =
    picture !== null && isPictureShown(picture, { known, spoilers: page.spoilers || isOpened })
  const keys = isAllowed ? keysOf(picture, known) : []
  const item = picture?.from === 'name' ? known(picture.name) : null
  const ours = isAllowed && !file && item?.kind === 'gem' ? ourGem(item.name) : null
  const live = useFirstPicture(file || ours ? [] : keys)
  const [broken, setBroken] = useState<string | null>(null)
  if (!picture) {
    return { figure: null, rest: null }
  }
  const words = picture.instead && !item ? picture.instead : picture.caption
  const rest = words.length > 0 ? { words, at: picture.at } : null
  if (!isAllowed) {
    return { figure: null, rest }
  }
  if (picture.from === 'painting') {
    const id = paintingOf({ ...picture, spoiler: false })
    return id && page.painting(id)
      ? {
          figure: (
            <Figure picture={picture}>
              <Backdrop id={id} />
            </Figure>
          ),
          rest: null
        }
      : { figure: null, rest }
  }
  const address =
    picture.from === 'attached'
      ? page.own(picture.name)
      : file
        ? file.picture(keys)
        : (ours ?? live.came?.address ?? null)
  if (!address) {
    // Until the site answers, neither: the words would only flash.
    return { figure: live.mark, rest: live.isAsking ? null : rest }
  }
  if (address === broken) {
    return { figure: null, rest }
  }
  const wikiKey =
    picture.from !== 'wiki' ? null : file ? wikiIn(keys) : live.came && wikiIn([live.came.key])
  return {
    figure: (
      <Figure picture={picture} kind={item?.kind} wikiKey={wikiKey}>
        <span className="doc-plate">
          <Photo
            address={address}
            alt={captionOf(picture) || (picture.from === 'name' ? picture.name : '')}
            onError={() => setBroken(address)}
          />
        </span>
      </Figure>
    ),
    rest: null
  }
}

/** The paragraphs with the words of a picture back in their place. */
export const withRest = (of: readonly Words[], rest: Drawn['rest']): readonly Words[] =>
  rest ? of.toSpliced(rest.at ?? of.length, 0, rest.words) : of
