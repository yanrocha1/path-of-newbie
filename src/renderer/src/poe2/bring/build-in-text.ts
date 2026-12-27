import { resolvePobBuildLink } from '../../../../shared/poe2/build/build-site-links'
import { guideOf } from '../build/guide-links'

const LINK =
  /(?:https?:\/\/|(?<![\w.@/-])(?=(?:[\w-]+\.)+[a-z]{2,}\/|(?:www\.)?(?:maxroll|mobalytics)\.gg\b))[^\s<>"']+/gi
/** The same link pasted twice comes with no space between; one that carries another stays whole. */
const GLUED = /(?<![/=])(?=https?:\/\/)/i
const VIDEO_SITES = /(?:^|\.)(?:youtube\.com|youtu\.be|twitch\.tv|tiktok\.com)$/
/** What may come with the link and still be only "this one": more than that is a question. */
const MOST_WORDS = 80
const GUIDE_PATHS = /^\/(?:poe2\/(?:build-guides|planner|pob)|poe-2\/(?:.+\/)?builds?)\//i

/** The address of a build or of a guide, or else the first one, always in its safe form. */
export function linkInWords(text: string): string | null {
  const links = [...text.matchAll(LINK)]
    .flatMap(([found]) => found.split(GLUED))
    .map((found) => found.replace(/[).,;!?\]]+$/, '').replace(/^https?:\/\//i, ''))
    .filter(Boolean)
    .map((found) => `https://${found}`)
  return links.find(isBuildLink) ?? links.find((link) => guideOf(link)) ?? links[0] ?? null
}

export function isVideoLink(link: string): boolean {
  try {
    return VIDEO_SITES.test(new URL(link).hostname)
  } catch {
    return false
  }
}

export function isBuildLink(link: string): boolean {
  try {
    resolvePobBuildLink(link)
    return true
  } catch {
    const guide = guideOf(link)
    return guide !== null && GUIDE_PATHS.test(new URL(guide.url).pathname)
  }
}

/** Whether a message only hands over a build. A question that cites one is for the AI. */
export function handsBuildOver(text: string): boolean {
  const link = linkInWords(text)
  if (!link || !isBuildLink(link)) {
    return false
  }
  const words = text.replace(LINK, ' ').trim()
  return words.length <= MOST_WORDS && !words.includes('?')
}
