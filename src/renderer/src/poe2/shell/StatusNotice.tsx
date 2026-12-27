import { Icon, type IconName } from './Icon'

/** What happened, in one line. The place it is in says it aloud. */
export function StatusNotice(props: {
  icon: IconName
  title: string
  text: string
}): React.JSX.Element {
  return (
    <section className="status-notice" aria-label={props.title}>
      <Icon name={props.icon} size={32} />
      <div>
        <h2>{props.title}</h2>
        {props.text}
      </div>
    </section>
  )
}
