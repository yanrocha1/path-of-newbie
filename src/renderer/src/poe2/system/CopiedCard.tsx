import { useId } from 'react'
import { useText } from '../i18n/use-text'
import { Icon } from '../shell/Icon'
import { IconButton } from './Button'
import { Engraving } from './Engraving'
import './common.css'
import './pieces.css'
import './path.css'

/** What the app says of the item just copied, over the game: its price, then whether to use it. */
export function CopiedCard(props: {
  /** `PieceFrame size="small"`. */
  picture: React.ReactNode
  name: string
  base?: string
  onClose: () => void
  price?: { value: string; text: string }
  verdict?: { good: boolean; title: string; text: string }
  /** `CompareLines`, and where it goes. */
  children?: React.ReactNode
}): React.JSX.Element {
  const { t } = useText()
  const id = useId()
  const { picture, name, base, onClose, price, verdict, children } = props
  return (
    <article className="po-copied" aria-labelledby={id}>
      <div>
        <Engraving />
        <header>
          {picture}
          <div>
            <h2 id={id}>{name}</h2>
            {base ? <p>{base}</p> : null}
          </div>
          <IconButton symbol="close" name={t('close')} onClick={onClose} />
        </header>
        {price ? (
          <div>
            <strong>{price.value}</strong>
            <small>{price.text}</small>
          </div>
        ) : null}
        {verdict ? (
          <div data-good={verdict.good}>
            <h3>
              <Icon name={verdict.good ? 'accept' : 'close'} inherit size={26} />
              {verdict.title}
            </h3>
            <p>{verdict.text}</p>
          </div>
        ) : null}
        {children}
      </div>
    </article>
  )
}
