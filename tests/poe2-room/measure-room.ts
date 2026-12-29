/** What the eye sees too close on a page: runs inside the page, so it can use nothing from outside. */
export type RoomKind = 'controls' | 'words' | 'edge' | 'blocks'
export type CloseThing = { kind: RoomKind; gap: number; what: string; words: string }
export type RoomRules = {
  /** Several buttons drawn as one control, or a drawing: `within` is never measured inside. */
  together: readonly string[]
  /** Labels of one line, dots and numbers in a circle: not a box with text in it. */
  marks: readonly string[]
  control: number
  edge: number
  block: number
}

export function measureRoom(rules: RoomRules): CloseThing[] {
  type Box = { left: number; top: number; right: number; bottom: number }
  const CONTROLS =
    'button, a[href], input, select, textarea, summary, [role="button"], [role="switch"], label.choice'
  const BLOCKS = 'section, article, fieldset, dl, form, details, li, div, header, footer, aside'
  // Three float over what scrolls under them: the button under a long list of phases, the way back to
  // the newest message, and the item just copied, which the person closes.
  const LAYERS =
    'dialog, [role="dialog"], [role="menu"], [popover], .pl-over, .pl-opened, .pl-level, .pl-skill, .game-tip, .piece-keep, .setup-layer, .setup-roll .parts-end, .app-notices[data-fold="open"], [class*="worker-jump-lift"], .copied-corner'
  const SMALLEST_BLOCK = { width: 120, height: 36 }
  const together = rules.together.join(', ')
  const marks = rules.marks.join(', ')
  const found: CloseThing[] = []

  const isClear = (color: string): boolean =>
    color === 'transparent' || /(?:,|\/)\s*0(?:\.0\d*)?\)$/.test(color)
  const isShown = (element: Element): boolean =>
    element.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  const meet = (a: Box, b: Box): Box => ({
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom)
  })
  const isEmpty = (box: Box): boolean => box.right - box.left < 1 || box.bottom - box.top < 1

  type Seen = {
    /** What only has to be scrolled to counts as seen. */
    whole: Box
    /** What is seen without scrolling, for things that do not scroll together. */
    now: Box
    scroller: Element | null
  }
  function seenOf(from: Element | null, box: Box): Seen | null {
    let [whole, now] = [box, box]
    let scroller: Element | null = null
    for (let around = from; around; around = around.parentElement) {
      const { overflowX, overflowY, position } = getComputedStyle(around)
      const edge = around.getBoundingClientRect()
      const within = (cuts: (overflow: string) => boolean): Box => ({
        left: cuts(overflowX) ? edge.left : -Infinity,
        right: cuts(overflowX) ? edge.right : Infinity,
        top: cuts(overflowY) ? edge.top : -Infinity,
        bottom: cuts(overflowY) ? edge.bottom : Infinity
      })
      whole = meet(
        whole,
        within((overflow) => overflow === 'hidden' || overflow === 'clip')
      )
      now = meet(
        now,
        within((overflow) => overflow !== 'visible')
      )
      const rolls = [overflowX, overflowY].some((one) => one === 'auto' || one === 'scroll')
      scroller ??= rolls ? around : null
      if (isEmpty(whole)) {
        return null
      }
      if (position === 'fixed') {
        break
      }
    }
    return { whole, now, scroller }
  }

  type Sides = { left: boolean; top: boolean; right: boolean; bottom: boolean }
  function drawnSides(element: Element): Sides {
    const style = getComputedStyle(element)
    const filled =
      !isClear(style.backgroundColor) &&
      style.backgroundColor !==
        (element.parentElement && getComputedStyle(element.parentElement).backgroundColor)
    const has = (width: string, color: string): boolean =>
      filled || (Number.parseFloat(width) > 0 && !isClear(color))
    return {
      left: has(style.borderLeftWidth, style.borderLeftColor),
      top: has(style.borderTopWidth, style.borderTopColor),
      right: has(style.borderRightWidth, style.borderRightColor),
      bottom: has(style.borderBottomWidth, style.borderBottomColor)
    }
  }
  const isBoxed = (element: Element): boolean => Object.values(drawnSides(element)).every(Boolean)

  type Line = { box: Box; seen: Seen; owner: Element }
  function linesIn(element: Element): Line[] {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    const lines: Line[] = []
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const owner = node.parentElement
      if (!node.textContent?.trim() || !owner || !isShown(owner)) {
        continue
      }
      const range = document.createRange()
      range.selectNodeContents(node)
      for (const box of range.getClientRects()) {
        const seen = isEmpty(box) ? null : seenOf(owner, box)
        if (seen) {
          lines.push({ box, seen, owner })
        }
      }
    }
    return lines
  }

  /** A button without a line or a fill is as big as its words and its symbol. */
  function visibleBox(element: Element): Seen | null {
    if (isBoxed(element) || element.matches('input, select, textarea')) {
      return seenOf(element.parentElement, element.getBoundingClientRect())
    }
    const parts = [
      ...linesIn(element).map(({ seen }) => seen.whole),
      ...[...element.querySelectorAll('*')]
        // A mark over a button is no part of its box, and takes no press.
        .filter((part) => !marks || !part.matches(marks))
        .filter((part) => (part.matches('img, svg, canvas') || isBoxed(part)) && isShown(part))
        .map((part) => part.getBoundingClientRect())
    ].filter((box) => !isEmpty(box))
    return parts.length === 0
      ? null
      : seenOf(element.parentElement, {
          left: Math.min(...parts.map(({ left }) => left)),
          top: Math.min(...parts.map(({ top }) => top)),
          right: Math.max(...parts.map(({ right }) => right)),
          bottom: Math.max(...parts.map(({ bottom }) => bottom))
        })
  }

  const layerOf = (element: Element): Element | null => element.closest(LAYERS)
  const openLayer = [...document.querySelectorAll('dialog:modal, .pl-over, .setup-layer')].findLast(
    isShown
  )
  const counts = (element: Element): boolean =>
    isShown(element) && (!openLayer || openLayer.contains(element))
  const isOneControl = (a: Element, b: Element): boolean => {
    const group = together ? a.closest(together) : null
    return group !== null && group.contains(b)
  }
  const gapOf = (a: Box, b: Box): number => {
    const across = Math.max(a.left - b.right, b.left - a.right)
    const down = Math.max(a.top - b.bottom, b.top - a.bottom)
    return across > 0 && down > 0 ? Math.hypot(across, down) : Math.max(across, down)
  }
  const between = (a: Seen, b: Seen): number =>
    a.scroller === b.scroller
      ? gapOf(a.whole, b.whole)
      : isEmpty(a.now) || isEmpty(b.now)
        ? Infinity
        : gapOf(a.now, b.now)
  const nameOf = (element: Element): string => {
    const names = [...element.classList].slice(0, 2).join('.')
    return names ? `.${names}` : element.tagName.toLowerCase()
  }
  const placeOf = (element: Element): string =>
    `${element.parentElement ? nameOf(element.parentElement) : ''}>${nameOf(element)}`
  const wordsOf = (element: Element): string =>
    (element.getAttribute('aria-label') ?? element.textContent ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 34)
  const isTooClose = (gap: number, least: number): boolean => gap < least - 0.5
  const round = (gap: number): number => Math.round(gap * 10) / 10

  function compare(all: readonly Element[], kind: RoomKind, least: number): void {
    const seen = all
      .filter(counts)
      .map((element) => ({ element, seen: visibleBox(element) }))
      .filter((one): one is { element: Element; seen: Seen } => one.seen !== null)
    seen.forEach((a, index) => {
      for (const b of seen.slice(index + 1)) {
        const gap = between(a.seen, b.seen)
        if (
          isTooClose(gap, least) &&
          !a.element.contains(b.element) &&
          !b.element.contains(a.element) &&
          layerOf(a.element) === layerOf(b.element) &&
          !isOneControl(a.element, b.element)
        ) {
          found.push({
            kind,
            gap: round(gap),
            what: `${placeOf(a.element)} + ${placeOf(b.element)}`,
            words: `${wordsOf(a.element)} | ${wordsOf(b.element)}`
          })
        }
      }
    })
  }

  const all = [...document.body.querySelectorAll('*')].filter(isShown)
  const controls = all.filter((element) => element.matches(CONTROLS))
  compare(controls, 'controls', rules.control)

  // Words against the outside of a button or a field that has a line or a fill.
  const boxedControls = controls
    .filter((one) => counts(one) && isBoxed(one))
    .map((control) => ({ control, seen: visibleBox(control) }))
  for (const { seen, owner } of linesIn(document.body)) {
    if (!counts(owner) || owner.closest(CONTROLS)) {
      continue
    }
    for (const { control, seen: box } of boxedControls) {
      const gap = box ? between(seen, box) : Infinity
      if (
        isTooClose(gap, rules.control) &&
        !control.contains(owner) &&
        layerOf(control) === layerOf(owner) &&
        !isOneControl(control, owner)
      ) {
        found.push({
          kind: 'words',
          gap: round(gap),
          what: `${placeOf(owner)} + ${placeOf(control)}`,
          words: `${wordsOf(owner)} | ${wordsOf(control)}`
        })
      }
    }
  }

  const isMark = (element: Element): boolean => marks !== '' && element.closest(marks) !== null
  const boxed = all.filter((element) => element.matches(BLOCKS) && isBoxed(element))
  compare(
    boxed.filter((element) => {
      const { width, height } = element.getBoundingClientRect()
      return (
        width >= SMALLEST_BLOCK.width &&
        height >= SMALLEST_BLOCK.height &&
        !element.closest(CONTROLS) &&
        !isMark(element)
      )
    }),
    'blocks',
    rules.block
  )

  for (const element of all) {
    const sides = drawnSides(element)
    if (!Object.values(sides).some(Boolean) || !counts(element) || isMark(element)) {
      continue
    }
    const box = element.getBoundingClientRect()
    if (box.width >= innerWidth && box.height >= innerHeight) {
      continue
    }
    const isWritten = element.matches('input:not([type=radio], [type=checkbox], [type=range])')
    const style = getComputedStyle(element)
    const gaps = isWritten
      ? [Number.parseFloat(style.paddingLeft), Number.parseFloat(style.paddingRight)]
      : linesIn(element)
          .filter(({ box: line, seen, owner }) => {
            // Half a line is one that rolls out of sight, not one too close.
            const isWhole =
              Math.abs(line.bottom - line.top - (seen.whole.bottom - seen.whole.top)) < 1
            if (!isWhole || line.bottom > box.bottom || line.top < box.top) {
              return false
            }
            // Its own words only: those of a box inside belong to that box.
            for (let at: Element | null = owner; at && at !== element; at = at.parentElement) {
              if (isBoxed(at) || isMark(at) || getComputedStyle(at).position === 'absolute') {
                return false
              }
            }
            return true
          })
          .flatMap(({ seen: { whole: text, scroller } }) => {
            // Where words roll inside the box they may stop at any height.
            const rolls =
              scroller !== null &&
              element.contains(scroller) &&
              scroller.scrollHeight > scroller.clientHeight + 1
            return [
              sides.left ? text.left - box.left : Infinity,
              sides.right ? box.right - text.right : Infinity,
              sides.top && !rolls ? text.top - box.top : Infinity,
              sides.bottom && !rolls ? box.bottom - text.bottom : Infinity
            ]
          })
    const gap = Math.min(Infinity, ...gaps)
    if (isTooClose(gap, rules.edge)) {
      found.push({ kind: 'edge', gap: round(gap), what: placeOf(element), words: wordsOf(element) })
    }
  }
  return found
}
