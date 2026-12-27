import { describe, expect, it } from 'vitest'
import { readAllowedPreloadApi, verifyPreloadSource } from './preload-output-contract.mjs'

const allowed = { app: ['getIdentity'], poe2Build: ['getCurrent'] }
const app = "app: { getIdentity: () => ipcRenderer.invoke('app:getIdentity') }"
const build = "poe2Build: { getCurrent: () => ipcRenderer.invoke('poe2-build:get-current') }"
const preload = (api, rest = '') =>
  `const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('api', { ${api} })
${rest}`

describe('the built preload', () => {
  it('passes when it publishes exactly the allowed list', async () => {
    await expect(verifyPreloadSource(preload(`${app}, ${build}`), allowed)).resolves.toMatchObject({
      members: 2
    })
  })

  it.each([
    ['a group outside the list', `${app}, ${build}, pty: { spawn() {} }`, '', 'list: pty.spawn'],
    ['an empty group outside the list', `${app}, ${build}, pty: {}`, '', 'list: pty'],
    [
      'a member outside the list',
      `app: { getIdentity() {}, relaunch() {} }, ${build}`,
      '',
      'list: app.relaunch'
    ],
    ['a member the app needs gone', app, '', 'missing: poe2Build.getCurrent'],
    [
      'an object in place of a function',
      `app: { getIdentity: {} }, ${build}`,
      '',
      'not a function'
    ],
    [
      'a second global',
      `${app}, ${build}`,
      "contextBridge.exposeInMainWorld('electron', {})",
      'extra global electron'
    ]
  ])('fails on %s', async (_name, api, rest, message) => {
    await expect(verifyPreloadSource(preload(api, rest), allowed)).rejects.toThrow(message)
  })

  it('reads the real list, and refuses one it cannot read in full', async () => {
    const real = await readAllowedPreloadApi()
    expect(real.app).toContain('getIdentity')
    expect(real.poe2Build).toContain('getCurrent')
    const spread = 'export const POE2_ALLOWED_PRELOAD_API = { app: [...more] }'
    await expect(readAllowedPreloadApi(spread)).rejects.toThrow('plain names')
  })
})
