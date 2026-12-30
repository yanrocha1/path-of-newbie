import type { Poe2Build } from './build-types'
import { mainGemOf } from './main-gem'

/** The game's data leaves a hole for the monster or the item: "Spectre: {0}". */
const withoutHole = (name = ''): string => name.replace(/[:\s]*\{\d+\}/g, '').trim()

/** Of several files, no one's name is the build's: the guide's is, when it is known. */
const isJoined = ({ source }: Poe2Build): boolean =>
  source.kind === 'planner' && (source.parts?.length ?? 0) > 1

/** What to call a build: the name of its file or, for one that came by a code or a link, what it is, as
 *  "Lich · Spark". Empty when the file says neither. */
export function buildName(build: Poe2Build): string {
  const { source, character } = build
  const file = isJoined(build)
    ? ('title' in source && source.title) || ''
    : 'fileName' in source
      ? (('renamed' in source && source.renamed) || source.fileName).replace(
          /\.(?:xml|build)$/i,
          ''
        )
      : ''
  const { className, ascendancy } = character
  return (
    file.replace(/_+/g, ' ').trim() ||
    [ascendancy === 'None' ? className : ascendancy || className, withoutHole(mainGemOf(build))]
      .filter(Boolean)
      .join(' · ')
  )
}
