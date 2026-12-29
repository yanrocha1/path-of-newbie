import { Fragment } from 'react'
import type { Poe2Texts } from '../i18n/texts'
import type { TipLine, TipView } from '../../../../shared/poe2/windows/tip-view'
import '../styles/poe2-game-tip.css'

const NUMBERS = /([+−-]?\d+(?:[.,]\d+)*%?)/

/** The game's sentence, with the numbers the build changed in their own colour. */
function Sentence(props: { text: string; altered?: readonly string[] }): React.JSX.Element {
  const { text, altered = [] } = props
  if (altered.length === 0) {
    return <>{text}</>
  }
  return (
    <>
      {text
        .split(NUMBERS)
        .map((part, index) =>
          index % 2 &&
          altered.some((number) => [number, `+${number}`].includes(part.replace('%', ''))) ? (
            <b key={index}>{part}</b>
          ) : (
            <Fragment key={index}>{part}</Fragment>
          )
        )}
    </>
  )
}

function Line({ line, t }: { line: TipLine; t: Poe2Texts['t'] }): React.JSX.Element {
  switch (line.kind) {
    case 'fact':
      return (
        <p className="tip-fact" data-look={line.look}>
          <span>{line.label}</span> <b>{line.value}</b>
        </p>
      )
    case 'head':
      return <h4>{line.text}</h4>
    case 'needs':
      return (
        <p className="tip-needs">
          {t('tipNeeds')}{' '}
          {line.needs.map(({ text, isShort, by }, index) => (
            <Fragment key={text}>
              {index > 0 ? ', ' : ''}
              {isShort ? (
                <b>
                  {text} ({by ? t('tipTooLowBy', { n: by }) : t('tipTooLow')})
                </b>
              ) : (
                <span>{text}</span>
              )}
            </Fragment>
          ))}
        </p>
      )
    default:
      return (
        <p data-look={line.look}>
          <Sentence text={line.text} altered={line.altered} />
        </p>
      )
  }
}

/** What the hint says; where it goes is the layer's work. */
export function TipCard({ view, t }: { view: TipView; t: Poe2Texts['t'] }): React.JSX.Element {
  return (
    <>
      <header>
        <h3 lang={view.lang}>{view.title}</h3>
        {view.base ? <p>{view.base}</p> : null}
        {view.type ? <small>{view.type}</small> : null}
      </header>
      {view.sections.map((lines, index) => (
        <section key={index} lang={index === 0 ? view.lang : undefined}>
          {lines.map((line, place) => (
            <Line key={place} line={line} t={t} />
          ))}
        </section>
      ))}
    </>
  )
}
