import { create } from 'zustand'
import { picturesAre } from './picture-door'

/** Whether the person wants the game's pictures, as main says. Null until it said it. */
export const usePicturesSetting = create<{ on: boolean | null }>(() => ({ on: null }))

export async function readPicturesSetting(): Promise<boolean> {
  try {
    usePicturesSetting.setState({ on: await window.api.poe2Pictures.isOn() })
    return true
  } catch (error) {
    console.error('[poe2] the game pictures did not answer', error)
    return false
  }
}

/** The switch moves at once. False when it could not be done, and it goes back. */
export async function turnPictures(on: boolean): Promise<boolean> {
  const before = usePicturesSetting.getState().on
  usePicturesSetting.setState({ on })
  try {
    await window.api.poe2Pictures.setOn(on)
    picturesAre(on)
    return true
  } catch (error) {
    console.error('[poe2] the game pictures were not turned on or off', error)
    usePicturesSetting.setState({ on: before })
    return false
  }
}
