import { expect, it } from 'vitest'
import { companionChoices, companionInstructions } from '../companion-choices'
import { playerProfile } from '../player'

const written = (choices: object, build: string | null, notebook: string | null): string =>
  companionInstructions(
    companionChoices(choices),
    build,
    playerProfile(null),
    null,
    notebook,
    true,
    true
  )

// What a company's cache charges less for: nothing of the player may come before the fixed part.
it('begins the same for every player, build and notebook on a key', () => {
  const one = written({ language: 'pt' }, null, null)
  const other = written(
    { language: 'pt', character: 'build', build: 'x' },
    '{"level":42}',
    '- nota'
  )
  let same = 0
  while (one[same] === other[same]) {
    same += 1
  }
  expect(same).toBeGreaterThan(one.length * 0.75)
  expect(other).toContain('{"level":42}')
  expect(other).toContain('- nota')
})
