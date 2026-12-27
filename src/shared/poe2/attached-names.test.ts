import { expect, it } from 'vitest'
import { attachedNamesForPlaces } from './attached-names'

const PLACE =
  'C:\\Users\\Zé da Silva\\OneDrive\\App\\agent-session-attachments\\11111111-1111-4111-8111-111111111111'

it('never shows the place of an attached file in a title or a card', () => {
  const token = `@"${PLACE}\\Guia ação.build"`
  expect(attachedNamesForPlaces(`adapta\n\n${token}`)).toBe('adapta')
  expect(attachedNamesForPlaces(token)).toBe('Guia ação.build')
  expect(attachedNamesForPlaces('sem arquivo @alguem')).toBe('sem arquivo @alguem')
})
