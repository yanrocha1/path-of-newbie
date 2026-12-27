import { expect, it } from 'vitest'
import { dataFolderOf } from './data-folder'

it('shows the folder that has the build and the conversations', () => {
  expect(dataFolderOf('C:\\app\\perfil\\floating-workspace')).toBe('C:\\app\\perfil')
  expect(dataFolderOf('/home/p/perfil/floating-workspace/')).toBe('/home/p/perfil')
  expect(dataFolderOf('D:\\floating-workspace\\outra')).toBe('D:\\floating-workspace\\outra')
  expect(dataFolderOf('')).toBe('')
})
