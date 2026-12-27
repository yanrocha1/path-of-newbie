import { memo, useLayoutEffect, useRef } from 'react'
import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

const PLUGINS = [remarkGfm]
const ALLOWED = (
  'p strong em del ul ol li blockquote code pre br hr ' +
  'h1 h2 h3 h4 h5 h6 table thead tbody tr th td'
).split(' ')
const Heading = (props: { children?: React.ReactNode }): React.JSX.Element => (
  <h3>{props.children}</h3>
)
const PIECES: Components = {
  h1: Heading,
  h2: Heading,
  h3: Heading,
  h4: Heading,
  h5: Heading,
  h6: Heading
}

const Words = memo(function Words({ text }: { text: string }): React.JSX.Element {
  // Links become their words and pictures vanish: nothing here is opened or downloaded.
  return (
    <Markdown
      remarkPlugins={PLUGINS}
      allowedElements={ALLOWED}
      unwrapDisallowed
      skipHtml
      components={PIECES}
    >
      {text}
    </Markdown>
  )
})

/** The last answer, only to be read. A new question starts it from the top again. */
export function Answer(props: { text: string; question: string | null }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    box.current?.scrollTo(0, 0)
  }, [props.question])
  return (
    <div className="answer" ref={box} tabIndex={0}>
      <Words text={props.text} />
    </div>
  )
}
