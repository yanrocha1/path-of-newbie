// Every piece of the system, in every state. How to use them: docs/path-of-newbie/VISUAL.md.
import { defineFixture, type ComponentFixture } from '../../../component-fixtures/component-fixture'
import { usePoe2Preferences } from '../../preferences/preferences-store'
import '../../styles/poe2-theme.css'
import '../../styles/poe2-base.css'
import '../../styles/poe2-controls.css'
import '../../styles/poe2-shell.css'
import '../../styles/poe2-edges.css'
import '../../styles/poe2-motion.css'
import '../../styles/poe2-silhouettes.css'
import { NumbersSheet } from './Numbers'
import { People } from './People'
import { Pieces, PlaceAndPoint } from './Pieces'
import { Press } from './Press'
import { Rules } from './Rules'
import { Catalogue, type SheetName } from './Sheet'
import { Whole } from './Whole'

const sheet = (start: SheetName, language: 'pt' | 'en' = 'pt'): ComponentFixture =>
  defineFixture({
    setup: () => usePoe2Preferences.setState({ language }),
    render: () => (
      <Catalogue
        start={start}
        sheets={{
          rules: <Rules />,
          press: <Press />,
          numbers: <NumbersSheet />,
          build: <Pieces />,
          pieces: <PlaceAndPoint />,
          people: <People />,
          whole: <Whole />
        }}
      />
    )
  })

export const rules = sheet('rules')
export const press = sheet('press')
export const numbers = sheet('numbers')
export const build = sheet('build')
export const pieces = sheet('pieces')
export const people = sheet('people')
export const whole = sheet('whole')
export const rulesEnglish = sheet('rules', 'en')
export const pressEnglish = sheet('press', 'en')
export const numbersEnglish = sheet('numbers', 'en')
export const buildEnglish = sheet('build', 'en')
export const piecesEnglish = sheet('pieces', 'en')
export const peopleEnglish = sheet('people', 'en')
export const wholeEnglish = sheet('whole', 'en')
