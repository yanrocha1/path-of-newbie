type Rgb = readonly [number, number, number]

const light = (value: number): number => {
  const part = value / 255
  return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
}

const luminance = ([red, green, blue]: Rgb): number =>
  0.2126 * light(red) + 0.7152 * light(green) + 0.0722 * light(blue)

/** The contrast of WCAG: 4.5 is the least for words. */
export function contrast(one: Rgb, other: Rgb): number {
  const [low = 0, high = 0] = [luminance(one), luminance(other)].sort((a, b) => a - b)
  return (high + 0.05) / (low + 0.05)
}

/** What the screen ends up with when these are painted one over the other, from the ground up. */
export function painted(colours: readonly string[], place: Element): Rgb {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const pen = canvas.getContext('2d', { willReadFrequently: true })
  const probe = document.createElement('i')
  place.append(probe)
  for (const colour of colours) {
    probe.style.color = `var(--poe2-${colour})`
    if (pen) {
      pen.fillStyle = getComputedStyle(probe).color
      pen.fillRect(0, 0, 1, 1)
    }
  }
  probe.remove()
  const [red = 0, green = 0, blue = 0] = pen?.getImageData(0, 0, 1, 1).data ?? []
  return [red, green, blue]
}
