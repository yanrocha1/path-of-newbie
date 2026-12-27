import type { RouteWish } from './make-route'

// What an AI wrote for the two tools. Some of the free ones write a list as text, or a point as its
// name alone; what is not there is empty, and the app says what is wrong with the rest.

const MOST_POINTS = 90
const LONGEST_NAME = 120
const LONGEST_WHY = 400

const fields = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? Object(value) : {}

const text = (value: unknown, most = LONGEST_NAME): string =>
  typeof value === 'string' || typeof value === 'number'
    ? String(value).replace(/\s+/g, ' ').trim().slice(0, most)
    : ''

function list(value: unknown): readonly unknown[] {
  if (typeof value === 'string') {
    try {
      const read: unknown = JSON.parse(value)
      return Array.isArray(read) ? read : [read]
    } catch {
      return value.trim() ? value.split(/[,;\n]/) : []
    }
  }
  return Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]
}

const names = (value: unknown): readonly string[] =>
  list(value)
    .map((one) => text(one))
    .filter(Boolean)

const argsIn = (raw: string): Record<string, unknown> => {
  try {
    return fields(JSON.parse(raw))
  } catch {
    return {}
  }
}

export function readSearch(raw: string): { readonly text: string; readonly tree: string } {
  const args = argsIn(raw)
  return { text: text(args.text), tree: text(args.tree) }
}

export function readWish(raw: string): RouteWish {
  const args = argsIn(raw)
  return {
    back: args.back === true || /^(?:true|yes|sim|1)$/i.test(text(args.back)),
    name: text(args.name),
    why: text(args.why, LONGEST_WHY),
    points: list(args.points)
      .slice(0, MOST_POINTS)
      .map((one) => {
        const { point, name, tree, option, why } =
          typeof one === 'object' ? fields(one) : { point: one }
        return {
          point: text(point ?? name),
          tree: text(tree),
          option: text(option),
          why: text(why, LONGEST_WHY)
        }
      })
      .filter(({ point }) => point !== ''),
    trees: names(args.trees),
    drop: names(args.drop),
    limits: list(args.limits).flatMap((one) => {
      const said = typeof one === 'string' ? /^(.+?)[\s:=]+(\d+)$/.exec(one.trim()) : null
      const { tree, points } = said ? { tree: said[1], points: said[2] } : fields(one)
      const count = Number(points)
      return text(tree) && Number.isInteger(count) && count >= 0
        ? [{ tree: text(tree), points: count }]
        : []
    })
  }
}
