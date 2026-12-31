import { Component } from 'react'

/** One part of the window over the game: what breaks in it leaves the other part there. */
export class OnItsOwn extends Component<{ children: React.ReactNode }, { isBroken: boolean }> {
  override state = { isBroken: false }

  static getDerivedStateFromError(): { isBroken: boolean } {
    return { isBroken: true }
  }

  override componentDidCatch(error: unknown): void {
    console.error('[poe2] a part of the window over the game broke', error)
  }

  override render(): React.ReactNode {
    return this.state.isBroken ? null : this.props.children
  }
}
