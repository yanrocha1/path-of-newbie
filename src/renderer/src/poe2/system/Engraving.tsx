/* Our own drawing, made here with rings, stars and dots; no picture file. */
const CENTRE = 200

const at = (radius: number, turn: number): string => {
  const angle = (turn - 0.25) * 2 * Math.PI
  return `${(CENTRE + radius * Math.cos(angle)).toFixed(1)} ${(CENTRE + radius * Math.sin(angle)).toFixed(1)}`
}

const around = (count: number, draw: (turn: number) => string): string =>
  Array.from({ length: count }, (_, place) => draw(place / count)).join('')

const ring = (radius: number): string =>
  `M${at(radius, 0)}A${radius} ${radius} 0 1 1 ${at(radius, 0.5)}A${radius} ${radius} 0 1 1 ${at(radius, 0)}`

const star = (points: number, outer: number, inner: number, shift = 0): string =>
  `M${Array.from({ length: points * 2 }, (_, place) =>
    at(place % 2 ? inner : outer, shift + place / (points * 2))
  ).join('L')}Z`

const dots = (count: number, radius: number, size: number, shift = 0): string =>
  around(count, (turn) => {
    const [x, y] = at(radius, turn + shift).split(' ')
    return `M${x} ${Number(y) - size}a${size} ${size} 0 1 1 0 ${size * 2}a${size} ${size} 0 1 1 0 ${-size * 2}`
  })

const rays = (count: number, from: number, to: number): string =>
  around(count, (turn) => `M${at(from, turn)}L${at(to, turn)}`)

const LINES = [
  ring(34),
  ring(38),
  rays(24, 38, 44),
  star(12, 78, 52),
  star(8, 126, 66),
  star(8, 126, 66, 1 / 16),
  ring(128),
  ring(133),
  dots(16, 105, 4),
  star(4, 176, 92),
  star(4, 176, 92, 1 / 8),
  ring(150),
  dots(32, 158, 2.5),
  dots(8, 176, 9, 1 / 16),
  ring(192),
  ring(198),
  rays(72, 198, 206),
  ring(224),
  dots(24, 236, 5),
  ring(248),
  rays(8, 248, 320)
].join('')

/** The medallion engraved in the leather: one behind everything on it, never one for each piece. */
export function Engraving(): React.JSX.Element {
  return (
    <svg className="po-engraving" viewBox="0 0 400 400" aria-hidden="true">
      <path d={LINES} />
    </svg>
  )
}
