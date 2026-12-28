import { useText } from '../i18n/use-text'
import { IconButton } from '../system/Button'

/** Closer, farther and all of it, one over the other beside the map. */
export function MapZoom(props: {
  onCloser: () => void
  onFarther: () => void
  onAll: () => void
  /** What "all of it" is in this map. */
  all: string
}): React.JSX.Element {
  const { t } = useText()
  return (
    <div className="mr-zoom">
      <IconButton raised symbol="new" name={t('zoomIn')} tip="left" onClick={props.onCloser} />
      <IconButton raised symbol="less" name={t('zoomOut')} tip="left" onClick={props.onFarther} />
      <IconButton raised symbol="fitAll" name={props.all} tip="left" onClick={props.onAll} />
    </div>
  )
}
