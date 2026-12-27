import {
  officialSignInUrl,
  signInCode,
  type Poe2SignIn,
  type Poe2SignInProvider
} from '../../../shared/poe2/sign-in'

type Page = {
  /** Returns to the official program by itself. */
  url: string
  /** Ends in a code to paste. */
  codeUrl?: string | null
  sendCode?: ((code: string) => void) | null
  /** The only way back is a code; this says what of the pasted text may go to the program. */
  readCode?: (pasted: string) => string | null
  /** The program opened the page itself. */
  isOpen?: boolean
}

export type SignInOutside = {
  open: (url: string) => void
  copy: (text: string) => void
  changed: (signIn: Poe2SignIn | null) => void
}

/** One AI's sign-in on screen; each AI has its own, so one never touches the other's. It keeps the address here, in main, and never keeps the code. */
export class SignInInProgress {
  private page: Page | null = null
  private code: Poe2SignIn['code'] = 'automatic'

  constructor(
    private readonly provider: Poe2SignInProvider,
    private readonly outside: SignInOutside
  ) {}

  current(): Poe2SignIn | null {
    return this.page ? { code: this.code } : null
  }

  /** False when the address is not the company's own: nothing opens and nothing shows. */
  show(page: Page): boolean {
    const url = officialSignInUrl(this.provider, page.url)
    const codeUrl = page.codeUrl ? officialSignInUrl(this.provider, page.codeUrl) : null
    if (!url) {
      console.warn(`[poe2] refused to open a ${this.provider} sign-in page that is not official`)
      return false
    }
    this.page = { ...page, url, codeUrl }
    this.code = page.readCode ? 'needed' : codeUrl && page.sendCode ? 'offered' : 'automatic'
    if (!page.isOpen) {
      this.openAgain()
    }
    this.tell()
    return true
  }

  clear(): void {
    if (this.page) {
      this.page = null
      this.tell()
    }
  }

  openAgain(): void {
    const url = this.shownUrl()
    if (url) {
      this.outside.open(url)
    }
  }

  copyLink(): void {
    const url = this.shownUrl()
    if (url) {
      this.outside.copy(url)
    }
  }

  useCode(): void {
    if (this.code === 'offered') {
      this.code = 'needed'
      this.openAgain()
      this.tell()
    }
  }

  sendCode(raw: unknown): boolean {
    const { readCode } = this.page ?? {}
    const code = readCode ? (typeof raw === 'string' ? readCode(raw) : null) : signInCode(raw)
    if (!code || this.code !== 'needed' || !this.page?.sendCode) {
      return false
    }
    this.page.sendCode(code)
    this.code = 'sent'
    this.tell()
    return true
  }

  private shownUrl(): string | null {
    const withCode = this.code === 'needed' || this.code === 'sent'
    return (withCode ? (this.page?.codeUrl ?? this.page?.url) : this.page?.url) ?? null
  }

  private tell(): void {
    this.outside.changed(this.current())
  }
}
