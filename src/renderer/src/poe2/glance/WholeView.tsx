import { useEffect, useRef } from 'react'
import type { GlanceAct, GlanceView } from '../../../../shared/poe2/windows/glance'
import { textsIn } from '../i18n/texts'
import { OnItsOwn } from './OnItsOwn'
import { useAppAlive } from './use-app-alive'
import { WholeItem } from './WholeItem'

const act = (what: GlanceAct): void =>
  void globalThis.poe2Glance
    .act(what)
    .catch((error: unknown) => console.error('[poe2] the press did nothing', error))
const hide = (): void => act({ name: 'hide' })

/** The search with all the lines of the item, over the game. A press beside it closes it: the game is
 *  behind, and never gets that press. */
export function WholeView({ whole, language }: GlanceView): React.JSX.Element | null {
  const texts = textsIn(language)
  const isAlive = useAppAlive()
  /** Pressed there, and not dragged from the letters of a field. */
  const isBeside = useRef(false)
  useEffect(() => {
    const press = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        hide()
      }
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [])
  if (!whole || !isAlive) {
    return null
  }
  return (
    <div
      className="poe2 whole-view"
      data-form={whole.form}
      lang={language === 'en' ? 'en' : 'pt-BR'}
      onPointerDown={(event) => {
        isBeside.current = event.target === event.currentTarget
      }}
      // Once it is up again: the game would get the rest of the press.
      onPointerUp={(event) => {
        if (isBeside.current && event.target === event.currentTarget) {
          hide()
        }
      }}
    >
      <OnItsOwn>
        <WholeItem whole={whole} texts={texts} act={act} />
      </OnItsOwn>
    </div>
  )
}
