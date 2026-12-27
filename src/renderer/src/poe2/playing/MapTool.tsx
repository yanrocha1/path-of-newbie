import { Icon, type IconName } from '../shell/Icon'

export function MapTool(props: {
  icon: IconName
  label: string
  isCalling?: boolean
  onPress: (event: React.MouseEvent) => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      className={props.isCalling ? 'pl-tool calling' : 'pl-tool'}
      aria-label={props.label}
      title={props.label}
      onClick={props.onPress}
    >
      <Icon name={props.icon} size={19} />
    </button>
  )
}
