import type { ItemKind } from '../build/item-look'

/** From the lightest metal (0) to the darkest (3); `glow` is a stone or what fills a flask. */
export type Metal = 0 | 1 | 2 | 3 | 'glow'
export type Layer = {
  readonly d: string
  readonly metal: Metal
  /** The left half is drawn and the right one mirrors it, a step darker. `down` mirrors top to
   *  bottom, and `none` is drawn as it is. */
  readonly mirror?: 'down' | 'none'
  /** A line this wide instead of a filled shape. */
  readonly line?: number
}
export type Silhouette = { readonly height: 64 | 128; readonly layers: readonly Layer[] }

const half = (metal: Metal, d: string): Layer => ({ metal, d })
const whole = (metal: Metal, d: string): Layer => ({ metal, d, mirror: 'none' })
const line = (metal: Metal, width: number, d: string): Layer => ({ metal, d, line: width })
const small = (...layers: readonly Layer[]): Silhouette => ({ height: 64, layers })
const tall = (...layers: readonly Layer[]): Silhouette => ({ height: 128, layers })

const haft = (from: number, to = 122, width = 2.6): Layer =>
  half(2, `M32 ${from}H${32 - width}V${to - 3}L32 ${to}Z`)
const wrap = (from: number, to: number, width = 3.6): readonly Layer[] => [
  half(3, `M32 ${from}H${32 - width}V${to}H32Z`),
  line(
    1,
    1.2,
    Array.from(
      { length: Math.floor((to - from) / 5) },
      (_, step) => `M${32 - width} ${from + 2 + step * 5}L32 ${from + 4.5 + step * 5}`
    ).join('')
  )
]
const pommel = (at: number, width = 6): Layer =>
  half(1, `M32 ${at}L${32 - width} ${at + 4}L${33 - width} ${at + 9}L32 ${at + 13}Z`)

/** Our own drawings of each kind of piece, on a grid 64 wide. */
export const SILHOUETTES = {
  helmet: small(
    half(1, 'M32 6C17 6 9 17 9 31L11 47L18 55L27 60V44L16 39V32L28 33L30 45L32 47Z'),
    half(2, 'M9 31L11 47L18 55L27 60V54L19 49L15 43L13 29Z'),
    half(0, 'M32 3L28.5 8V32L30 45L32 47Z'),
    line(3, 1.3, 'M10 27C17 25 22 25.5 28 27')
  ),
  body: small(
    half(2, 'M32 40L16 38L12 57L22 60L32 62Z'),
    half(1, 'M32 17C28 16 25 12 23 6L14 9L13 27L17 41L32 45Z'),
    half(0, 'M23 6C17 5 7 8 2 19L4 31L10 29L15 22L18 12Z'),
    half(3, 'M32 42L16.5 39L15.8 44L32 47.500Z'),
    half(0, 'M32 41L28 40V48L32 49Z'),
    line(
      3,
      1.3,
      'M32 18V41M17 28C21 32 27 33 32 31M3 24C7 23 11 21 14 17M20 47L18 59M27 48.500L26 61'
    )
  ),
  gloves: small(
    half(1, 'M6 42L5 27H22L24 34L23 43Z'),
    half(
      0,
      'M4.5 28L3.5 13Q3.5 10 5.8 10T8.3 13L8.8 28ZM9.3 28L9 8Q9 5 11.5 5T14 8V28ZM14.7 28L15 8.500Q15 6 17.2 6T19.5 9L18.8 28ZM19.6 28L20.5 14Q20.7 11.5 22.5 11.500T24.3 14.500L22.7 29Z'
    ),
    half(2, 'M22 32L27 23Q28.5 21 30 22.300T30.5 26L25.5 39L22.5 42Z'),
    half(2, 'M6 42H24L28 59L16 62L3 59Z'),
    half(3, 'M5.5 41H24V45.500H5.500Z'),
    line(3, 1.2, 'M6 34H22M4.3 20H8.500M9.2 17H14M14.9 18H19.200M20.2 20.500H23.700M16 46V61')
  ),
  boots: small(
    half(1, 'M10 8H26L25 34L28 47V56H3V50L13 42Z'),
    half(0, 'M8 5H28L26.5 14H9.500Z'),
    half(2, 'M3 50L13 42L19 47L14 56H3Z'),
    half(3, 'M2 55H29V60H22V58.500H17V60H2Z'),
    line(3, 1.3, 'M11 21L25.5 23M12 30L25.2 32M13 42C18 39 23 39.5 26.5 41')
  ),
  belt: small(
    half(2, 'M1 21L22 23V43L1 45Z'),
    line(3, 1.2, 'M2 25L20 27M2 41L20 39'),
    half(1, 'M32 13L19 16L15 33L19 50L32 53V45L23.5 42L21.5 33L23.5 24L32 21Z'),
    half(3, 'M32 21L23.5 24L21.5 33L23.5 42L32 45Z'),
    half('glow', 'M32 25L27 33L32 41Z'),
    half(0, 'M6 33L9 30L12 33L9 36Z')
  ),
  ring: small(
    half(1, 'M32 62A19.5 19.5 0 0 1 14 35L23 27L26 31A13 13 0 0 0 32 55.500Z'),
    half(2, 'M32 62A19.5 19.5 0 0 1 12.5 44L19 44A13 13 0 0 0 32 55.500Z'),
    half(0, 'M23 27L17 19L20 10L23 13L25 25L32 30V33L26 31Z'),
    half('glow', 'M32 3L23 8L21 15L32 28Z'),
    line(3, 1, 'M21 15L32 16M23 8L32 16')
  ),
  amulet: small(
    line(2, 2.6, 'M5 2C8 13 14 22 25 28'),
    line(3, 1, 'M5 6L9 4.500M8 13L12 10.500M13 19.500L16.5 16M19 25L22 21'),
    half(0, 'M32 21L27 24V29L32 31Z'),
    half(1, 'M32 28L20 35L18 46L32 62Z'),
    half(3, 'M32 33L24 38L23 45L32 55Z'),
    half('glow', 'M32 35.500L26 40L25.5 44.500L32 52.500Z')
  ),
  lifeFlask: small(
    half(2, 'M32 2H27.500V9H32Z'),
    half(0, 'M32 8H24.500V12.500H32Z'),
    half(3, 'M32 12H26V21C14 25 8 34 8 43C8 55 19 62 32 62Z'),
    half('glow', 'M32 34C25 31 17 34 11.5 38C10 49 19 58.5 32 58.500Z'),
    line(0, 1.4, 'M26 21C14 25 8 34 8 43C8 55 19 62 32 62'),
    line(0, 1.6, 'M14 42C14 47 16 50 19 52.5')
  ),
  manaFlask: small(
    half(2, 'M32 2H27.500V9H32Z'),
    half(0, 'M32 8H24.500V12.500H32Z'),
    half(3, 'M32 12H26V22L13 34L11 57L17 62H32Z'),
    half('glow', 'M32 36C26 33 21 36 15.7 37L14.3 55.500L18.5 58.500H32Z'),
    line(0, 1.4, 'M26 22L13 34L11 57L17 62H32'),
    line(0, 1.6, 'M18 43L17.3 52')
  ),
  charm: small(
    line(1, 2.4, 'M32 2C27 2 25.5 5 25.5 8C25.5 11 28 13 32 13'),
    half(1, 'M32 11L19 17L13 33L21 52L32 62Z'),
    half(3, 'M32 18L23 22L19 33L25 48L32 54.500Z'),
    line('glow', 2.6, 'M32 25V47M32 31L26 37M32 38L28 42')
  ),
  jewel: small(
    half(2, 'M4 23L15 23L32 61Z'),
    half(1, 'M15 23H32V61Z'),
    half(1, 'M17 6L4 23H15L22 6Z'),
    half('glow', 'M22 6L15 23H32V6Z')
  ),
  sword: tall(
    half(0, 'M32 3L26.5 14V84H32Z'),
    half(2, 'M32 20L30 25V84H32Z'),
    ...wrap(92, 111),
    half(1, 'M32 82L13 85L8 80L9 91L16 94L32 95Z'),
    pommel(110)
  ),
  twoHandSword: tall(
    half(0, 'M32 2L24.5 13V66L21 70L25 76V84H32Z'),
    half(2, 'M32 14L29.5 20V84H32Z'),
    ...wrap(90, 114),
    half(1, 'M32 81L10 86L4 81L7 93L14 92L32 93Z'),
    pommel(113, 7)
  ),
  dagger: tall(
    half(0, 'M32 22L24.5 42L27 82H32Z'),
    half(2, 'M32 36L30 44L30.5 82H32Z'),
    ...wrap(88, 104),
    half(1, 'M32 79L17 78L13 84L20 89L32 90Z'),
    pommel(102)
  ),
  claw: tall(
    whole(0, 'M31 84C24 62 25 38 34 18C35 40 36 62 38 84Z'),
    whole(1, 'M22 86C12 68 10 48 15 28C19 48 23 66 30 84Z'),
    whole(1, 'M42 86C51 70 54 50 50 32C46 50 41 66 36 84Z'),
    half(2, 'M32 80L16 84L13 96L20 104H32Z'),
    half(3, 'M32 90H21L20 99H32Z')
  ),
  axe: tall(
    haft(12),
    whole(1, 'M31 22L15 15C6 28 6 46 15 60L31 50Z'),
    whole(0, 'M15 12C2 28 2 47 15 63L18 55C11 44 11 31 18 20Z'),
    whole(2, 'M34 28L49 36L34 45Z'),
    half(3, 'M32 18H27.500V54H32Z'),
    ...wrap(92, 114),
    pommel(111, 5)
  ),
  twoHandAxe: tall(
    haft(6, 124, 3),
    half(1, 'M32 24L13 13C6 28 6 46 13 62L32 49Z'),
    half(0, 'M13 9C0 28 0 47 13 66L16.5 57C9 45 9 30 16.5 18Z'),
    half(3, 'M32 18H27V56H32Z'),
    half(0, 'M32 3L28 12V18H32Z'),
    ...wrap(84, 112)
  ),
  mace: tall(
    haft(46),
    half(2, 'M32 12L22 16V46L32 52Z'),
    half(0, 'M22 14L10 24V40L22 48L25 40V22Z'),
    half(1, 'M32 9L29 13V47L32 50Z'),
    half(1, 'M32 50H26V57H32Z'),
    ...wrap(90, 112),
    pommel(110, 5)
  ),
  twoHandMace: tall(
    haft(30, 124, 3.2),
    half(1, 'M32 16L12 18V54L32 56Z'),
    half(0, 'M14 14L4 19V53L14 58Z'),
    half(3, 'M32 14H25V59H32Z'),
    half('glow', 'M32 28L27.5 36L32 44Z'),
    ...wrap(82, 112, 4)
  ),
  flail: tall(
    haft(66),
    line(1, 2.4, 'M32 44C28.5 45 28.5 50 32 51M32 54C28.5 55 28.5 60 32 61'),
    half(0, 'M32 1L28 12L16 8L21 19L9 25L21 30L16 42L28 37L32 46Z'),
    half(2, 'M32 12A13 13 0 0 0 32 38Z'),
    half(1, 'M32 63L25 66V72H32Z'),
    ...wrap(88, 112),
    pommel(110, 5)
  ),
  spear: tall(
    haft(40, 126, 2.4),
    half(0, 'M32 2L21 28L28 42H32Z'),
    half(2, 'M32 14L29.5 28V42H32Z'),
    half(1, 'M29 42L17 36L21 50L32 56V42Z'),
    ...wrap(70, 88, 3.2)
  ),
  quarterstaff: tall(
    haft(6, 124, 3.2),
    half(1, 'M32 2L26 7V26L32 29Z'),
    half(1, 'M32 126L26 121V102L32 99Z'),
    half(3, 'M32 12H26V16H32ZM32 112H26V116H32Z'),
    ...wrap(52, 78, 4)
  ),
  staff: tall(
    haft(44, 126, 2.8),
    half(1, 'M32 50C16 47 9 30 16 6C19 20 23 31 32 35Z'),
    half(0, 'M16 6C9 30 16 47 32 50V45C21 42 15 28 16 6Z'),
    half('glow', 'M32 9L24.5 19L32 30Z'),
    half(3, 'M32 48L26 50V57H32Z'),
    ...wrap(74, 92, 3.8)
  ),
  wand: tall(
    half(1, 'M32 28L30 34L28.5 86H32Z'),
    half(0, 'M32 34C24 31 22 24 25 13C26 21 28 25 32 27Z'),
    half('glow', 'M32 7L27.5 16L32 27Z'),
    half(2, 'M32 80L26 84V90L32 92Z'),
    ...wrap(91, 110),
    pommel(108, 5)
  ),
  sceptre: tall(
    haft(48),
    half(1, 'M32 12L25 20L13 12L15 34L24 46L32 50Z'),
    half(3, 'M32 20L23 27L24 38L32 44Z'),
    half('glow', 'M32 23L26 29L27 36L32 41Z'),
    half(0, 'M32 49L24 50L25 56L32 58Z'),
    ...wrap(84, 108),
    pommel(106)
  ),
  bow: tall(
    { metal: 1, mirror: 'down', d: 'M19 58C17 34 28 16 48 4L50 9C37 19 28 36 28 58Z' },
    { metal: 0, mirror: 'down', d: 'M19 58C17 34 28 16 48 4C33 18 24 36 23.5 58Z' },
    { metal: 0, mirror: 'down', line: 1.2, d: 'M48.5 7V64' },
    whole(3, 'M17 54H29V74H17Z'),
    whole(1, 'M17 60H29V63H17ZM17 65.500H29V68.500H17Z')
  ),
  crossbow: tall(
    half(2, 'M32 26L28 32L26 104L32 116Z'),
    half(1, 'M32 26C19 26 8 34 3 47L8 48C14 40 22 37 32 38Z'),
    line(0, 1.2, 'M6 47L32 62'),
    half(0, 'M32 4L28 15L31 17V72H32Z'),
    half(3, 'M32 66H24V74H32Z'),
    half(1, 'M32 104L25 106L26 116L32 122Z')
  ),
  talisman: tall(
    half(1, 'M29 54C15 48 7 36 8 12L13 27L18 16L19 34C22 42 27 46 32 48Z'),
    half(0, 'M32 44L20 50L19 64L27 74L29 90L32 93Z'),
    half(3, 'M29 62L22 57L22.5 65L27 69ZM32 76L30 84L32 87Z'),
    line(2, 2, 'M32 93V104M26 94L24 108')
  ),
  shield: tall(
    half(1, 'M32 10L6 19C5 62 12 94 32 116Z'),
    half(3, 'M32 19L13 26C13 62 18 86 32 103Z'),
    half(2, 'M32 23L16.5 29C17 61 21 82 32 97Z'),
    half(0, 'M32 34L22 52L32 72Z'),
    line(0, 1.6, 'M32 24V34M32 72V96M17 50H23')
  ),
  buckler: tall(
    half(1, 'M32 35A29 29 0 0 0 32 93Z'),
    half(3, 'M32 42A22 22 0 0 0 32 86Z'),
    half(2, 'M32 45A19 19 0 0 0 32 83Z'),
    half(0, 'M32 54A10 10 0 0 0 32 74Z'),
    line(0, 1.6, 'M15 57L23 61M15 71L23 67M27 47L29 55M27 81L29 73')
  ),
  focus: tall(
    half(2, 'M32 82L26 88L29 106L32 120Z'),
    half('glow', 'M32 26L20 38L20 54L32 68Z'),
    half(1, 'M32 90C14 82 5 60 13 28C15 46 20 66 32 74Z'),
    half(0, 'M13 28C5 60 14 82 32 90V85C18 78 10 58 13 28Z'),
    half(0, 'M32 12L29 20L32 25Z')
  ),
  quiver: tall(
    line(2, 1.8, 'M23 44V20M30 44V14'),
    half(0, 'M23 12L18.5 18V30L23 34L26 30V18ZM30.5 5L27 11V24L30.5 28H32V5Z'),
    half(2, 'M32 40H15L19 106L32 118Z'),
    half(1, 'M32 37H13V47H32Z'),
    half(3, 'M32 60H16.500L17 68H32ZM32 88H18.300L18.8 95H32Z'),
    half(0, 'M32 58L28 64L32 70Z')
  )
} as const satisfies Partial<Record<ItemKind, Silhouette>>

export type SilhouetteKind = keyof typeof SILHOUETTES
