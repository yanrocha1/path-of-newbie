import { ICON_SHAPES } from './icon-shapes'

export type IconName = keyof typeof ICON_SHAPES

/** Decorative: the control around it carries the name. `inherit` takes the text colour. */
export function Icon(props: {
  name: IconName
  size?: number
  inherit?: boolean
}): React.JSX.Element {
  const { name, size = 20, inherit = false } = props
  const { tone, line } = ICON_SHAPES[name]
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      style={{ '--size': size } as React.CSSProperties}
      viewBox="0 0 24 24"
      fill="none"
      stroke={inherit ? 'currentColor' : `var(--poe2-${tone}, currentColor)`}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={line} />
    </svg>
  )
}
