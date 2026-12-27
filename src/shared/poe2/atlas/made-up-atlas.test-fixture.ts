import { readAtlasPackage } from './atlas-package'
import type { AtlasPackage } from './atlas-types'

const ARMS = 6
const LENGTH = 9
const STEP = 12

type Loose = Record<string, unknown>

const safe = (text: string): Loose => ({ text, safe: true })

function pointOf(arm: number, place: number): Loose {
  const id = arm * 100 + place
  const angle = ((arm - 1) / ARMS) * Math.PI * 2 + Math.sin(place * 0.8) * 0.22
  const last = place === LENGTH
  const secret = place === 3 || place === 6
  const point: Loose = {
    id,
    x: Math.cos(angle) * place * STEP,
    y: Math.sin(angle) * place * STEP,
    kind: place === 4 ? 'choice' : place === 8 ? 'free' : place % 3 === 0 ? 'notable' : 'small',
    name: safe(`Test Point ${arm}-${place}`),
    effects: [safe(`${place * 2}% increased Test Quantity`), safe('Invented effect')],
    // Only onwards: the reader adds the way back.
    edges: last ? [(arm % ARMS) * 100 + 100 + LENGTH] : [id + 1]
  }
  if (secret) {
    point.name = {
      text: `Secret Place ${arm}-${place}`,
      ...(place === 3 ? { neutral: `Test Area ${arm}` } : {})
    }
    point.effects = [`Secret Boss ${arm} appears`]
  }
  if (place === 4) {
    point.options = [
      { id: 'more', name: safe('Test More'), effects: [safe('10% more Test')] },
      { id: 'safer', name: safe('Test Safer'), effects: [safe('10% less Test Danger')] },
      { id: 'hidden', name: 'Secret Pact', effects: ['Secret Boss joins'] }
    ]
    point.requires = { text: `Beat Secret Boss ${arm}`, neutral: 'Finish a hard map' }
  }
  if (place === 5) {
    point.level = 3
  }
  return point
}

/** Invented stretches: one arm each, with the kinds of `fit` the rules know. */
const SEGMENTS: readonly Loose[] = [
  {
    id: 'calm-start',
    fit: { goals: ['safety', 'experience'] },
    title: safe('Calm start'),
    goal: safe('Easier maps first'),
    steps: [
      { point: 101, reason: safe('Opens the way') },
      { point: 102, reason: safe('Costs little') }
    ]
  },
  {
    id: 'coins',
    fit: { goals: ['currency'] },
    title: safe('Coins'),
    goal: safe('More currency in each map'),
    steps: [
      { point: 202, reason: safe('More currency from every map') },
      { point: 204, option: 'more', reason: safe('Pays more once maps are easy') }
    ]
  },
  {
    id: 'fast-coins',
    fit: { goals: ['currency'], clear: 'fast' },
    title: safe('Fast coins'),
    warning: safe('Maps get fuller'),
    steps: [
      {
        point: 304,
        option: 'more',
        reason: safe('Only pays off when you kill fast'),
        gate: safe('Were your last maps calm?')
      }
    ]
  },
  {
    id: 'hard-fights',
    fit: { goals: ['bosses'], survival: 'sturdy', damage: ['fire', 'cold'] },
    title: { text: 'Secret Boss hunt', neutral: 'Hard fights' },
    goal: 'Meet Secret Boss',
    warning: { text: 'Secret Boss hits hard', neutral: 'These fights hit hard' },
    steps: [
      { point: 405, reason: 'Secret Boss drops more', gate: 'Did you beat Secret Boss twice?' }
    ]
  },
  {
    id: 'shared-maps',
    fit: { goals: ['gear', 'currency'], company: 'group' },
    title: safe('Shared maps'),
    steps: [{ point: 502, reason: safe('Better with more people') }]
  },
  { id: 'nobody-knows', title: safe('Odd corner'), steps: [{ point: 602 }] }
]

const ROUTE: Loose = {
  id: 'made-by-hand',
  tree: 'main',
  name: { text: 'Secret Boss farm', neutral: 'Test route' },
  parts: [
    {
      title: safe('Start'),
      goal: safe('Open the first area'),
      warning: safe('Do not rush'),
      steps: [
        { point: 101, reason: safe('Opens the way') },
        { point: 102, reason: safe('Costs little') },
        { point: 103, reason: 'Finds Secret Place early' },
        {
          point: 104,
          option: 'safer',
          reason: safe('Keeps maps calm'),
          gate: safe('Were your last three maps calm?')
        },
        { point: 105, reason: safe('Stays on the way') }
      ]
    },
    {
      title: 'Secret Place',
      goal: { text: 'Reach Secret Place', neutral: 'Reach the next area' },
      warning: 'Secret Boss is near',
      steps: [
        { point: 106, reason: safe('Strong for its price') },
        { point: 201, reason: safe('Starts the second way') },
        { point: 202, gate: 'Is Secret Boss gone?' }
      ]
    }
  ]
}

/**
 * An invented file for tests and screenshots, never shown in the app: no real Atlas is here.
 * In the main tree six arms leave the start (1); each point is `arm * 100 + place`, and a ring ties
 * the arms' ends. Texts with "Secret" are the ones nobody marked as safe.
 */
export function madeUpAtlasFile(): Loose & {
  trees: (Loose & { nodes: Loose[] })[]
  routes: Loose[]
  segments: Loose[]
} {
  const arms = Array.from({ length: ARMS }, (_, index) => index + 1)
  const places = Array.from({ length: LENGTH }, (_, index) => index + 1)
  return structuredClone({
    format: 'path-of-newbie/atlas-package',
    schema: 1,
    version: 'test',
    language: 'en',
    source: 'made up for tests',
    trees: [
      {
        id: 'main',
        kind: 'main',
        name: safe('Test Atlas'),
        points: 16,
        nodes: [
          {
            id: 1,
            x: 0,
            y: 0,
            kind: 'start',
            name: safe('Start'),
            edges: arms.map((arm) => arm * 100 + 1)
          },
          ...arms.flatMap((arm) => places.map((place) => pointOf(arm, place)))
        ]
      },
      {
        id: 'test-ritual',
        kind: 'mechanic',
        name: { text: 'Secret Ritual', neutral: 'Test mechanic' },
        points: 4,
        nodes: [
          { id: 1, x: 0, y: 0, kind: 'start', name: safe('Start'), edges: [2, 4] },
          { id: 2, x: 5, y: 3, kind: 'small', name: safe('Test Left'), edges: [3] },
          { id: 3, x: 10, y: 5, kind: 'notable', name: safe('Test Left End'), edges: [] },
          { id: 4, x: 5, y: -3, kind: 'small', name: safe('Test Right'), edges: [5] },
          { id: 5, x: 10, y: -5, kind: 'notable', name: 'Secret End', edges: [] }
        ]
      }
    ],
    routes: [ROUTE],
    segments: SEGMENTS.map((segment) => ({ tree: 'main', ...segment }))
  })
}

export function madeUpAtlas(): AtlasPackage {
  const read = readAtlasPackage(JSON.stringify(madeUpAtlasFile()))
  if (!read.ok) {
    throw new Error(read.problem)
  }
  return read.atlas
}
