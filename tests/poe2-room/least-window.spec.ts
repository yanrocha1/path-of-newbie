// The smallest each window gets, and what is left when a small monitor makes it smaller still:
// nothing is cut at the sides, and every button can be reached and pressed.
import { expect, test } from '@playwright/test'

const SCREENS = [
  'screens/approved-screens:playing',
  'screens/approved-screens:playingWithChat',
  'playing/weapon-sets:playingEnglish',
  'screens/approved-screens:leveling',
  'screens/approved-screens:build',
  'screens/approved-screens:buildWithChat',
  'screens/approved-screens:improve',
  'screens/approved-screens:improveWithChat',
  'map-room/map-rooms:treeLong',
  'map-room/map-rooms:treeLongEnglish',
  'map-room/map-rooms:atlasLong',
  'map-room/map-rooms:atlasLongEnglish',
  'atlas/masters/Masters:opened',
  'screens/approved-screens:settingsGeneral'
]
/** Width, height and how much the app was enlarged: the least follows it, so the page is the same. */
const LEAST = [
  [1093, 614, 1],
  [1093, 614, 1.2],
  [1093, 614, 1.3],
  [1130, 640, 1]
] as const
/** 1366 by 768 at 130%, then with Windows at 150% too, alone and at 130%. */
const SMALL_MONITORS = [
  [1050, 560, 1.3],
  [910, 472, 1],
  [700, 363, 1.3]
] as const
const WINDOWS = {
  second: [
    ['playing/playing:second', 'playing/playing:secondTalking', 'playing/weapon-sets:second'],
    [
      [380, 540, 1],
      [420, 600, 1],
      [740, 540, 1]
    ]
  ],
  mini: [
    ['playing/playing:mini', 'playing/playing:miniItem', 'playing/weapon-sets:mini'],
    [
      [320, 320, 1],
      [360, 340, 1]
    ]
  ]
} as const

const cases = [
  ...SCREENS.flatMap((id) => [...LEAST, ...SMALL_MONITORS].map((size) => ({ id, size }))),
  ...Object.values(WINDOWS).flatMap(([ids, sizes]) =>
    ids.flatMap((id) => sizes.map((size) => ({ id, size })))
  )
]

for (const { id, size } of cases) {
  const [width, height, enlarged] = size
  test(`${id} ${width}x${height} at ${enlarged * 100}%`, async ({ browser, baseURL }) => {
    const page = await browser.newPage({
      baseURL,
      viewport: { width, height },
      deviceScaleFactor: enlarged,
      reducedMotion: 'reduce'
    })
    await page.goto(`/fixtures.html?id=poe2/${id}&theme=dark`)
    await page.waitForFunction(() => document.documentElement.dataset.fixtureState === 'ready')
    await page.waitForTimeout(900)
    const wrong = await page.evaluate(() => {
      const found: string[] = []
      const root = document.querySelector('dialog[open]') ?? document.querySelector('.poe2')!
      const seen = (element: Element): boolean =>
        element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
        !element.closest('[inert], .poe2-native, .sr-only, .notice-spoken, [aria-hidden="true"]')
      const say = (element: Element): string =>
        `${element.className || element.tagName}: ${(element.textContent ?? '').trim().slice(0, 30)}`
      for (const element of root.querySelectorAll<HTMLElement>('*')) {
        const words = [...element.childNodes].find(
          (node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim()
        )
        if (!words || !seen(element)) {
          continue
        }
        const range = document.createRange()
        range.selectNodeContents(words)
        const text = range.getBoundingClientRect()
        if (text.width < 2 || text.height < 2) {
          continue
        }
        // Up to what hides it at the side. Words that end in three dots were meant to.
        for (let box: Element | null = element; box; box = box.parentElement) {
          const look = getComputedStyle(box)
          if (look.textOverflow === 'ellipsis' || look.position === 'fixed') {
            break
          }
          const edge = box.getBoundingClientRect()
          // One pixel wide: only for who listens to the screen.
          if (edge.width < 2) {
            break
          }
          const hides = box === document.body || ['hidden', 'clip'].includes(look.overflowX)
          if (['auto', 'scroll'].includes(look.overflowX) && box.scrollWidth > box.clientWidth) {
            break
          }
          if (hides && (text.right > edge.right + 1.5 || text.left < edge.left - 1.5)) {
            found.push(`cut ${say(element)}`)
            break
          }
        }
      }
      for (const button of root.querySelectorAll<HTMLElement>('button, a[href], input, textarea')) {
        if (!seen(button) || button.matches(':disabled') || button.closest('canvas')) {
          continue
        }
        button.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' })
        const box = button.getBoundingClientRect()
        if (box.width < 2 || box.height < 2) {
          continue
        }
        const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)
        if (
          !top ||
          !(button.contains(top) || top.contains(button) || top.closest('label')?.contains(button))
        ) {
          found.push(`under ${top ? say(top) : 'nothing'} — ${button.ariaLabel ?? say(button)}`)
        }
      }
      return [...new Set(found)]
    })
    await page.close()
    expect(wrong).toEqual([])
  })
}
