import { create } from 'zustand'

export type SettingsPageId =
  | 'general'
  | 'look'
  | 'shortcuts'
  | 'voice'
  | 'filter'
  | 'notices'
  | 'agent'
  | 'accounts'
  | 'folders'
  | 'profile'
  | 'notebook'
  | 'character'
  | 'data'
  | 'about'

type SettingsPlace = {
  open: boolean
  page: SettingsPageId
  /** Narrow windows show the menu or one page; wide ones show both. */
  menu: boolean
}

export const useSettingsPlace = create<SettingsPlace>(() => ({
  open: false,
  page: 'general',
  menu: true
}))

/** Without a page it opens where the person left it. */
export function openSettings(page?: SettingsPageId): void {
  useSettingsPlace.setState(page ? { open: true, page, menu: false } : { open: true, menu: true })
}

export function closeSettings(): void {
  useSettingsPlace.setState({ open: false })
}
