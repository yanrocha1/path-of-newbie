// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type * as AppIdentity from '../../../../shared/poe2/app-identity'

const get = vi.fn(async () => null)
const isOn = vi.fn(async () => true)
const setOn = vi.fn(async (_on: boolean) => {})

/** The app as it is made with this in app-identity.json. */
async function appWith(gamePictures: boolean) {
  vi.resetModules()
  vi.doMock('../../../../shared/poe2/app-identity', async (load) => {
    const real = await load<typeof AppIdentity>()
    return { ...real, POE2_APP_IDENTITY: { ...real.POE2_APP_IDENTITY, gamePictures } }
  })
  const { GamePicture } = await import('./GamePicture')
  const { GamePicturesSetting } = await import('../settings/GamePicturesSetting')
  render(
    <>
      <GamePicturesSetting />
      <GamePicture of="gem:Fireball">
        <svg />
      </GamePicture>
    </>
  )
  await act(async () => {})
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly told: (entries: { isIntersecting: boolean }[]) => void) {}
      observe(): void {
        this.told([{ isIntersecting: true }])
      }
      disconnect(): void {}
    }
  )
  Object.assign(window, {
    api: { poe2Pictures: { get, isOn, setOn, onChanged: () => () => {} } }
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.doUnmock('../../../../shared/poe2/app-identity')
})

it('in an app made without them, there is no line in Settings and nothing is asked', async () => {
  await appWith(false)
  expect(screen.queryByRole('switch')).toBeNull()
  expect(document.querySelector('svg')).not.toBeNull()
  expect(get).not.toHaveBeenCalled()
  expect(isOn).not.toHaveBeenCalled()
})

it('in an app made with them, the line in Settings turns them off', async () => {
  await appWith(true)
  expect(get).toHaveBeenCalledOnce()
  await act(async () => fireEvent.click(screen.getByRole('switch')))
  expect(setOn).toHaveBeenCalledExactlyOnceWith(false)
  expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('false')
})
