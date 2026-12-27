import { expect, it, vi } from 'vitest'
import { PatientReader } from './pob-file-stamp'

vi.mock('./pob-file', () => ({
  readBuildFile: (place: string) =>
    place === 'C:/stuck.xml'
      ? new Promise(() => undefined)
      : Promise.resolve({ fileName: 'other.xml', text: 'its text' })
}))

it('a file whose disk does not answer does not hold back the next one picked', async () => {
  const reader = new PatientReader({ look: 20, read: 20 })
  await expect(reader.read('C:/stuck.xml')).rejects.toThrow('too long')
  await expect(reader.read('C:/stuck.xml')).rejects.toThrow('not answered')
  expect(await reader.read('C:/other.xml')).toBe('its text')
})
