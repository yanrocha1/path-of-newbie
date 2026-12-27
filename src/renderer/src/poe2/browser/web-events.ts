import { useEffect } from 'react'
import type { WebEvent } from '../../../../shared/poe2/web'
import { takeWebEvent } from './browser-store'
import { loseWay, pressInApp, refuseWay, tabOfPage } from './web-views'

function hear(event: WebEvent): void {
  if (event.kind === 'key') {
    pressInApp(event)
  } else if (event.kind === 'way-refused') {
    refuseWay(tabOfPage(event.page))
  } else if (event.kind === 'trade-outside') {
    refuseWay(tabOfPage(event.page), 'trade')
  } else if (event.kind === 'way-lost') {
    loseWay(tabOfPage(event.page))
  } else {
    takeWebEvent(event, tabOfPage)
  }
}

let listeners = 0
let stop: (() => void) | null = null

/** What main tells of the pages, heard once however many places show them. */
export function useWebEvents(): void {
  useEffect(() => {
    if (listeners++ === 0) {
      stop = window.api.poe2Web.onEvent(hear)
    }
    return () => {
      if (--listeners === 0) {
        stop?.()
        stop = null
      }
    }
  }, [])
}
