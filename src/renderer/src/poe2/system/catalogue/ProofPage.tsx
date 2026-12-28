import '../../styles/poe2-theme.css'
import '../../styles/poe2-base.css'
import '../../styles/poe2-controls.css'
import '../../styles/poe2-shell.css'
import '../../styles/poe2-edges.css'
import '../../styles/poe2-motion.css'
import '../../styles/poe2-silhouettes.css'
import './catalogue.css'

/** The ground of a page of proof: the styles of the app, and the whole window. The page that shows a
 *  fixture is as tall as what is in it, so without this a screen would have no height. */
export function ProofPage(props: {
  className?: string
  children: React.ReactNode
}): React.JSX.Element {
  return <div className={`poe2 cat-proof ${props.className ?? ''}`}>{props.children}</div>
}
