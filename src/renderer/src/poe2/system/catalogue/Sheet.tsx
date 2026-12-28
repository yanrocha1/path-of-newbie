import { useState } from 'react'
import { GameTipLayer } from '../../game-tip/GameTipLayer'
import { usePoe2Preferences } from '../../preferences/preferences-store'
import { Brand } from '../../shell/Brand'
import { Button } from '../Button'
import { Tabs } from '../Tabs'
import { ProofPage } from './ProofPage'

/** The catalogue is only for who works on the app: its words live here, not in the app's texts. */
export function useSay(): (pt: string, en: string) => string {
  const language = usePoe2Preferences((state) => state.language)
  return (pt, en) => (language === 'pt' ? pt : en)
}

export type SheetName =
  | 'rules'
  | 'press'
  | 'numbers'
  | 'build'
  | 'pieces'
  | 'people'
  | 'whole'
  | 'screen'

/** The window of the catalogue, with one tab for each sheet. */
export function Catalogue(props: {
  sheets: Record<SheetName, React.ReactNode>
  start: SheetName
}): React.JSX.Element {
  const [open, setOpen] = useState(props.start)
  const say = useSay()
  return (
    <ProofPage className="cat">
      <header>
        <Brand />
        <Tabs
          label={say('Folhas do catálogo', 'Sheets of the catalogue')}
          open={open}
          onOpen={setOpen}
          tabs={[
            { id: 'rules', name: say('Regras', 'Rules') },
            { id: 'press', name: say('Apertar', 'Press') },
            { id: 'numbers', name: say('Números', 'Numbers') },
            { id: 'build', name: say('Quadro', 'Board') },
            { id: 'pieces', name: say('Peças', 'Pieces') },
            { id: 'people', name: say('Bots e chat', 'Bots and chat') },
            { id: 'whole', name: say('Juntas', 'Together') },
            { id: 'screen', name: say('Tela', 'Screen') }
          ]}
        />
        <Button
          kind="word"
          onClick={() => usePoe2Preferences.setState({ language: say('en', 'pt') as 'en' | 'pt' })}
        >
          {say('In English', 'Em português')}
        </Button>
      </header>
      <main>{props.sheets[open]}</main>
      <GameTipLayer />
    </ProofPage>
  )
}

/** One line of states: the same piece in each of them, with the state in words under it. */
export function States(props: {
  states: readonly { name: string; piece: React.ReactNode }[]
}): React.JSX.Element {
  return (
    <div className="cat-states">
      {props.states.map(({ name, piece }) => (
        <div key={name}>
          {piece}
          <small>{name}</small>
        </div>
      ))}
    </div>
  )
}
