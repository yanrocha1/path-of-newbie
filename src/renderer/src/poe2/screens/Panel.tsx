import type { ReactNode } from 'react'
import { ClassArt } from '../art/ClassArt'
import type { CharacterClass } from '../art/class-art'
import { Icon, type IconName } from '../shell/Icon'
import '../styles/poe2-panels.css'

/** A title in the game's italic with a line that runs to the edge. */
export function RuledTitle(props: { children: ReactNode; end?: ReactNode }): React.JSX.Element {
  return (
    <div className="ruled">
      <h3>{props.children}</h3>
      <i />
      {props.end ? <span className="muted">{props.end}</span> : null}
    </div>
  )
}

/** One thing of a panel: what it is, a line about it, and what pressing it does. */
export function PanelRow(props: {
  icon: ReactNode
  title: string
  text?: string
  /** Shown at the end; with no action the row is only read. */
  end?: IconName
  label?: string
  onPress?: () => void
}): React.JSX.Element {
  const content = (
    <>
      {props.icon}
      <span>
        <b>{props.title}</b>
        {props.text ? <small>{props.text}</small> : null}
      </span>
      {props.end ? <Icon name={props.end} /> : null}
    </>
  )
  return props.onPress ? (
    <button type="button" className="panel-row" aria-label={props.label} onClick={props.onPress}>
      {content}
    </button>
  ) : (
    <div className="panel-row">{content}</div>
  )
}

/** A screen that explains itself: what it is for now, one main button, and what can be done. */
export function IntroScreen(props: {
  art: CharacterClass | null
  /** The screen's own title: the heading is then one more line of it. */
  title?: ReactNode
  /** The small label over the heading, when the heading is the title. */
  label?: string
  heading: string
  text: string
  action?: { label: string; icon: IconName; run: () => void; disabled?: boolean }
  children: ReactNode
}): React.JSX.Element {
  const { action } = props
  return (
    <div className="intro-screen">
      <ClassArt character={props.art} />
      <div className="intro">
        {props.title ? (
          <>
            {props.title}
            <h2>{props.heading}</h2>
          </>
        ) : (
          <header className="screen-title">
            <span className="eyebrow">{props.label}</span>
            <h1>{props.heading}</h1>
          </header>
        )}
        <p className="muted">{props.text}</p>
        {action ? (
          <div className="buttons">
            <button
              type="button"
              className="primary"
              disabled={action.disabled}
              onClick={action.run}
            >
              {action.label}
              <Icon name={action.icon} inherit />
            </button>
          </div>
        ) : null}
      </div>
      <section className="panel">{props.children}</section>
    </div>
  )
}
