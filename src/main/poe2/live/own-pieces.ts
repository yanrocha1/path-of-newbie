import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { renameFileWithWindowsRetryAsync } from '../../../shared/file-write/windows-retry-file-operations'
import {
  jewelsOf,
  placesIn,
  type JewelSlot,
  type LastPut,
  type OwnPieces,
  type OwnPlace,
  type OwnSlot,
  type PiecesGiven,
  type PiecesMoved,
  type WeaponPass,
  type WornPiece
} from '../../../shared/poe2/live/own-pieces'
import type { JewelAsk } from '../../../shared/poe2/live/jewel-place'
import type { Held } from '../../../shared/poe2/live/own-places'
import {
  bareKept,
  changed,
  changedSince,
  countOf,
  isPileByBuild,
  joined,
  NO_PILE,
  NOBODY,
  NOTHING,
  only,
  ownerOfBuild,
  pileOf,
  readKept,
  seen,
  VERSION,
  withBare,
  withoutPlaces,
  withoutPiece,
  wornWith,
  type Kept,
  type Pile,
  type Texts
} from './piece-piles'
import { wornAndDisplaced } from './displaced-weapons'
import { undone, type NotBack } from './take-back'
import { passed, putInSocket, putOn, putRight, putWhereFits, type WornWhere } from './worn-places'

const FILE = 'poe2-own-pieces.json'

/** Who is being played, as far as the app knows. `known` are all of the person's characters. */
export type WhoPlays =
  | { readonly is: 'anyone' }
  | { readonly is: 'unsure'; readonly known: readonly string[] }
  | { readonly is: 'character'; readonly key: string; readonly known: readonly string[] }

/** Two characters between whom pieces may have strayed, and since when. */
export type Strayed = { readonly from: string; readonly to: string; readonly since: number }

const wornIn = (texts: Texts): readonly WornPiece[] =>
  placesIn(texts).map((slot) => ({ slot, text: texts[slot]! }))

/** The pieces the person said they wear, each character's apart. Copying an item once changes nothing
 *  here: only their click, or copying it twice in a row. While it is not known who is being played nothing is told nor changed. */
export function ownPieces(
  folder: string,
  who: () => WhoPlays,
  mayHaveStrayed: () => Strayed | null = () => null
) {
  const file = path.join(folder, FILE)
  let kept: Promise<Kept> | null = null
  let work: Promise<unknown> = Promise.resolve()
  /** What was there before the person had all of it forgotten, while nothing came after. */
  let forgotten: Kept | null = null

  async function read(): Promise<Kept> {
    try {
      return readKept(JSON.parse(await readFile(file, 'utf8')))
    } catch (error) {
      // A file that is there and does not open now is not an empty one: the next change would be
      // written over the pieces of everyone.
      if (error instanceof SyntaxError || (error as NodeJS.ErrnoException).code === 'ENOENT') {
        return NOTHING
      }
      kept = null
      throw error
    }
  }

  const now = (): Promise<Kept> => (kept ??= read())

  function change(to: (piles: Kept['piles']) => Kept['piles']): Promise<void> {
    const next = work.then(async () => {
      const before = await now()
      const wanted: Kept = { version: VERSION, piles: withBare(before.piles, to(before.piles)) }
      if (wanted.piles === before.piles) {
        return
      }
      await writeFile(`${file}.tmp`, JSON.stringify(wanted))
      await renameFileWithWindowsRetryAsync(`${file}.tmp`, file)
      kept = Promise.resolve(wanted)
      forgotten = null
    })
    work = next.catch(() => {})
    return next
  }

  /** Whose pile this is about, as it is when the person asks. */
  const mine = (): string | null => {
    const playing = who()
    return playing.is === 'unsure' ? null : playing.is === 'anyone' ? NOBODY : pileOf(playing.key)
  }

  async function textsIn(whose: () => string | null): Promise<readonly WornPiece[]> {
    const { piles } = await now()
    const id = whose()
    return wornIn((id !== null && piles[id]?.now) || {})
  }

  async function changeMine(to: (from: Pile) => Pile): Promise<void> {
    const id = mine()
    if (id !== null) {
      await change((piles) => {
        const from = piles[id] ?? NO_PILE
        const next = to(from)
        return next === from ? piles : { ...piles, [id]: next }
      })
    }
  }

  async function putFor(
    id: string | null,
    to: (from: Pile) => { readonly pile: Pile; readonly where: WornWhere } | null
  ): Promise<WornWhere | null> {
    let done: WornWhere | null = null
    await (id !== null &&
      change((piles) => {
        const from = piles[id] ?? NO_PILE
        const put = to(from)
        done = put?.where ?? null
        return !put || put.pile === from ? piles : { ...piles, [id]: put.pile }
      }))
    return done
  }

  /** Those no character of the person has: of an older version, kept while the app did not follow the
   *  game, or of a character the game no longer tells of. */
  function unclaimed(piles: Kept['piles']): string | null {
    const playing = who()
    if (playing.is === 'anyone' || playing.known.length === 0) {
      return null
    }
    const owned = new Set(playing.known.map(pileOf))
    const loose = Object.keys(piles).filter(
      (id) => !owned.has(id) && !isPileByBuild(id) && countOf(piles[id]!) > 0
    )
    return loose.includes(NOBODY) ? NOBODY : (loose[0] ?? null)
  }

  function strayedIn(piles: Kept['piles']): OwnPieces['strayed'] {
    const between = mayHaveStrayed()
    const pile = between && piles[pileOf(between.from)]
    const slots = pile ? changedSince(pile, between.since).slots : []
    return between && pile && slots.length > 0
      ? { from: between.from, to: between.to, worn: seen({ ...pile, now: only(pile.now, slots) }) }
      : null
  }

  return {
    whose: mine,
    async state(): Promise<OwnPieces> {
      const { piles } = await now()
      const playing = who()
      const pile = piles[mine() ?? ''] ?? NO_PILE
      const loose = unclaimed(piles)
      return {
        ...wornAndDisplaced(pile),
        jewels: jewelsOf(wornIn(pile.now)),
        canUndo: pile.before.length > 0 || (playing.is === 'anyone' && forgotten !== null),
        whose: playing.is,
        character: playing.is === 'character' ? playing.key : null,
        everyone: Object.values(piles).reduce((sum, one) => sum + countOf(one), 0),
        unclaimed: loose === null ? null : { id: loose, worn: seen(piles[loose]!) },
        strayed: strayedIn(piles)
      }
    },
    texts: (): Promise<readonly WornPiece[]> => textsIn(mine),
    /** Those of another of their characters, or of one known only by its build (`ownerOfBuild`). */
    textsOf: (character: string): Promise<readonly WornPiece[]> => textsIn(() => pileOf(character)),
    /** All of them in one change, so that one undo takes them all back. Where the one piece is, when
     *  another place has one with the very same words. */
    async wear(pieces: readonly WornPiece[]): Promise<WornWhere | null> {
      let done: WornWhere | null = null
      await changeMine((from) => {
        const put = putOn(from, pieces)
        done = put.where
        return put.pile
      })
      return done
    },
    /** The app chooses the place, by what the build has in each (`goal`), in the same change that fills it. Null while it is not known who is
     *  being played, and for what goes nowhere. */
    async wearWhereFits(
      text: string,
      compared: string | null,
      goal: Held = {},
      /** Of `whose`, when who is in play was settled before. */
      id = mine()
    ): Promise<WornWhere | null> {
      return putFor(id, (from) => putWhereFits(from, text, compared, goal))
    },
    /** Why it is kept nowhere, when only the person can say in which socket. Null when they have none. */
    async wearInSocket(
      text: string,
      sockets: readonly JewelSlot[],
      /** The app knows every line of it. */
      isAllRead: boolean,
      id = mine()
    ): Promise<WornWhere | JewelAsk | null> {
      let why: JewelAsk | null = null
      const where = await putFor(id, (from) => {
        const put = putInSocket(from, text, sockets, isAllRead)
        why = typeof put === 'string' ? put : null
        return typeof put === 'string' ? null : put
      })
      return where ?? why
    },
    /** The item just put in one place is in another one like it. Null when it is no longer there. */
    rightPlace: (piece: WornPiece, to: OwnPlace): Promise<WornWhere | null> =>
      putFor(mine(), (from) => putRight(from, piece, to)),
    /** Whether they went. */
    passWeapons: async (passes: readonly WeaponPass[]): Promise<boolean> =>
      (await putFor(mine(), (from) => passed(from, passes))) !== null,
    takeOff: (slots: readonly OwnPlace[]): Promise<void> =>
      changeMine((from) => withoutPlaces(from, slots)),
    /** They wear nothing there. A piece the app knows there stays. */
    sayBare: (slots: readonly OwnSlot[]): Promise<void> =>
      changeMine((from) => ({ ...from, bare: [...(from.bare ?? []), ...slots] })),
    /** `of`: only the change that left this there, and never another one that came after it. Null when
     *  all of it went back. */
    async undo(of: LastPut | null = null): Promise<NotBack | null> {
      const id = mine()
      const all = forgotten
      let notBack: NotBack | null = null
      if (id === NOBODY && all && !of) {
        await change(() => all.piles)
      } else if (id !== null) {
        await change((piles) => {
          const done = undone(piles, id, of)
          notBack = done.notBack
          return done.piles
        })
      }
      return notBack
    },
    /** The person said whose the ones with nobody are. What that character already has stays. */
    give: ({ from, to }: PiecesGiven): Promise<void> =>
      change((piles) => {
        const playing = who()
        const loose = piles[from]
        if (!loose || unclaimed(piles) !== from || playing.is === 'anyone') {
          return piles
        }
        const left = { ...piles, [from]: changed(loose, {}) }
        if (to === null) {
          return left
        }
        if (!playing.known.includes(to)) {
          return piles
        }
        const its = piles[pileOf(to)] ?? NO_PILE
        const gave = { from, texts: loose.now }
        return { ...left, [pileOf(to)]: joined(its, loose, gave) }
      }),
    /** The game now tells of the character the person had only a build for. True when it had pieces. */
    async adopt(character: string, build: string): Promise<boolean> {
      const from = pileOf(ownerOfBuild(build))
      if (countOf((await now()).piles[from] ?? NO_PILE) === 0) {
        return false
      }
      await change((piles) => {
        const loose = piles[from]
        if (!loose || countOf(loose) === 0) {
          return piles
        }
        const its = piles[pileOf(character)] ?? NO_PILE
        const gave = { from, texts: loose.now }
        return {
          ...piles,
          [from]: changed(loose, {}),
          [pileOf(character)]: joined(its, loose, gave)
        }
      })
      return true
    },
    /** Those of who is known only by this build, also for its newer version. The older one keeps its own. */
    alsoFor: (from: string, to: string): Promise<void> =>
      change((piles) => {
        const its = piles[pileOf(ownerOfBuild(from))]
        const id = pileOf(ownerOfBuild(to))
        return its && !piles[id] && countOf(its) > 0
          ? { ...piles, [id]: bareKept(changed(NO_PILE, its.now, undefined, its), its) }
          : piles
      }),
    move: ({ from, to, slot }: PiecesMoved): Promise<void> =>
      change((piles) => {
        const playing = who()
        const between = mayHaveStrayed()
        const pile = piles[pileOf(from)]
        const areKnown =
          playing.is !== 'anyone' &&
          (playing.known.includes(from) || (playing.is === 'character' && playing.key === from)) &&
          playing.known.includes(to)
        const isBetween = between?.from === from && between.to === to
        if (!pile || !areKnown || (slot === null && !isBetween)) {
          return piles
        }
        const since = slot === null && between ? changedSince(pile, between.since) : null
        const moved = only(pile.now, since?.slots ?? (slot ? [slot] : []))
        if (countOf({ ...pile, now: moved }) === 0) {
          return piles
        }
        const its = piles[pileOf(to)] ?? NO_PILE
        const left = since?.texts ?? withoutPiece(pile, slot!)
        return {
          ...piles,
          [pileOf(from)]: changed(pile, left),
          [pileOf(to)]: changed(
            its,
            wornWith(its.now, moved),
            { from: pileOf(from), texts: moved, isMoved: true, left },
            pile
          )
        }
      }),
    async forgetAll(): Promise<void> {
      const before = await now()
      await change(() => ({}))
      forgotten = before
    }
  }
}
