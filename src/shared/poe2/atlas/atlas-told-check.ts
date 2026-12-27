import {
  fields,
  list,
  maybe,
  oneOf,
  pointId,
  refuse,
  Refused,
  whole,
  words,
  type Fields
} from './atlas-file-fields'

/** The shape of what the AI is told: `atlasTold` writes within it, and nothing else is let through. */
export const ATLAS_TOLD = {
  kind: 'path-of-newbie-atlas',
  trees: 20,
  points: 3000,
  /** The next steps told of each route. */
  next: 5,
  near: { main: 40, mechanic: 8 },
  touches: 12,
  effects: 6,
  options: 12,
  nameLetters: 120
} as const

const TREE =
  'tree name totalPoints totalPointsNotInformed pointsPlaced routePointsLeft pointsFreeAfterRoute routeNext canPropose'
const POINT = 'point name hiddenName kind touches effects options effectsTooLong'
const NEXT_POINT = `${POINT} routeAsksOption onlyOptionMissing`
const OPTION = 'option name hiddenName effects'
const KINDS = ['start', 'free', 'choice', 'notable'] as const

const yes = (value: unknown, where: string): true =>
  value === true ? value : refuse(where, 'must be true')

const name = (value: unknown, where: string): string => {
  const said = words(value, where)
  return said.length <= ATLAS_TOLD.nameLetters ? said : refuse(where, 'is too long')
}

const effects = (value: unknown, where: string): readonly string[] =>
  list(value, where, ATLAS_TOLD.effects, words)

const optionNumber = (value: unknown, where: string): number =>
  whole(value, where, 1, ATLAS_TOLD.options)

function option(value: unknown, where: string): object {
  const from = fields(value, where, OPTION.split(' '))
  return {
    option: optionNumber(from.option, `${where}.option`),
    ...maybe(from, 'name', where, name),
    ...maybe(from, 'hiddenName', where, yes),
    ...maybe(from, 'effects', where, effects)
  }
}

function pointOf(from: Fields, where: string): object {
  return {
    point: pointId(from.point, `${where}.point`),
    ...maybe(from, 'name', where, name),
    ...maybe(from, 'hiddenName', where, yes),
    ...maybe(from, 'kind', where, (kind, at) => oneOf(kind, at, KINDS)),
    ...maybe(from, 'touches', where, (ids, at) => list(ids, at, ATLAS_TOLD.touches, pointId)),
    ...maybe(from, 'effects', where, effects),
    ...maybe(from, 'options', where, (all, at) => list(all, at, ATLAS_TOLD.options, option)),
    ...maybe(from, 'effectsTooLong', where, yes)
  }
}

const nearPoint = (value: unknown, where: string): object =>
  pointOf(fields(value, where, POINT.split(' ')), where)

function nextPoint(value: unknown, where: string): object {
  const from = fields(value, where, NEXT_POINT.split(' '))
  return {
    ...pointOf(from, where),
    ...maybe(from, 'routeAsksOption', where, optionNumber),
    ...maybe(from, 'onlyOptionMissing', where, yes)
  }
}

function tree(value: unknown, where: string): object {
  const from = fields(value, where, TREE.split(' '))
  const count = (field: string): number =>
    whole(from[field], `${where}.${field}`, 0, ATLAS_TOLD.points)
  // Either both counts or the word that nobody knows them, never a mix.
  const noTotal = 'totalPointsNotInformed' in from
  if (noTotal && ('totalPoints' in from || 'pointsFreeAfterRoute' in from)) {
    refuse(where, 'has a total and says it has none')
  }
  return {
    tree: whole(from.tree, `${where}.tree`, 1, ATLAS_TOLD.trees),
    ...maybe(from, 'name', where, name),
    ...(noTotal
      ? { totalPointsNotInformed: yes(from.totalPointsNotInformed, where) }
      : { totalPoints: count('totalPoints') }),
    pointsPlaced: count('pointsPlaced'),
    routePointsLeft: count('routePointsLeft'),
    ...(noTotal ? {} : { pointsFreeAfterRoute: count('pointsFreeAfterRoute') }),
    routeNext: list(from.routeNext, `${where}.routeNext`, ATLAS_TOLD.next, nextPoint),
    canPropose: list(from.canPropose, `${where}.canPropose`, ATLAS_TOLD.near.main, nearPoint)
  }
}

/** Copied field by field; null when any of them is not what the app writes. */
export function checkedAtlasTold(written: string): object | null {
  try {
    const from = fields(JSON.parse(written), 'told', ['kind', 'trees'])
    return {
      kind: oneOf(from.kind, 'kind', [ATLAS_TOLD.kind]),
      trees: list(from.trees, 'trees', ATLAS_TOLD.trees, tree)
    }
  } catch (error) {
    if (error instanceof Refused || error instanceof SyntaxError) {
      return null
    }
    throw error
  }
}
