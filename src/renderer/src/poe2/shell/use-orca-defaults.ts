import { useEffect } from 'react'
import { useAppStore } from '@/store'
import { nativeChatShowsPromptSuggestions } from '../../../../shared/native-chat/settings/native-chat-appearance-settings'
import { usePoe2Preferences, type TextSize } from '../preferences/preferences-store'

const CHAT_TEXT_PX: Record<TextSize, number> = {
  smaller: 12,
  normal: 14,
  large: 16,
  larger: 18
}
const CHAT_FONT = 'Poe2 Inter'
const CHAT_LINE_HEIGHT = 1.55

/** Keeps the reused Orca conversation dark, in the person's language and in the app's text. */
export function useOrcaDefaults(): void {
  const language = usePoe2Preferences((state) => state.language)
  const fontSize = CHAT_TEXT_PX[usePoe2Preferences((state) => state.textSize)]
  const settings = useAppStore((state) => state.settings)
  const theme = settings?.theme
  const uiLanguage = settings?.uiLanguage
  const chat = settings?.nativeChatAppearance
  const chatMatches = chat?.fontSize === fontSize && chat.fontFamily === CHAT_FONT
  const suggestsNext = usePoe2Preferences((state) => state.suggestsNext)
  const suggestsMatches = nativeChatShowsPromptSuggestions(settings) === suggestsNext
  useEffect(() => {
    if (theme !== undefined && !suggestsMatches) {
      void useAppStore.getState().updateSettings({ nativeChatPromptSuggestions: suggestsNext })
    }
  }, [theme, suggestsMatches, suggestsNext])
  useEffect(() => {
    if (theme === undefined || (theme === 'dark' && uiLanguage === language && chatMatches)) {
      return
    }
    void useAppStore.getState().updateSettings({
      theme: 'dark',
      uiLanguage: language,
      nativeChatAppearance: {
        ...useAppStore.getState().settings?.nativeChatAppearance,
        fontSize,
        lineHeight: CHAT_LINE_HEIGHT,
        fontFamily: CHAT_FONT
      }
    })
  }, [language, theme, uiLanguage, chatMatches, fontSize])
}
