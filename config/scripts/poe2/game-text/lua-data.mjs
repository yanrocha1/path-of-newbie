// Reads the data files of Path of Building: Lua tables of constants, with a few calls we do not need.
const SPACE = /(?:\s|--\[\[[\s\S]*?\]\]|--[^\n]*)*/y
const NUMBER = /-?(?:0x[\da-f]+|(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)/iy
const NAME = /[A-Za-z_][\w]*(?:[.:][A-Za-z_]\w*)*/y
const ESCAPES = { n: '\n', t: '\t', r: '\r', '"': '"', "'": "'", '\\': '\\' }

class Reader {
  constructor(text, at) {
    this.text = text
    this.at = at
  }

  take(pattern) {
    pattern.lastIndex = this.at
    const found = pattern.exec(this.text)?.[0]
    this.at += found?.length ?? 0
    return found
  }

  skip(sign) {
    this.take(SPACE)
    if (!this.text.startsWith(sign, this.at)) {
      return false
    }
    this.at += sign.length
    return true
  }

  expect(sign) {
    if (!this.skip(sign)) {
      throw new Error(`Expected ${sign} near: ${this.text.slice(this.at, this.at + 60)}`)
    }
  }

  string(quote) {
    let said = ''
    for (;;) {
      const sign = this.text[this.at++]
      if (sign === undefined) {
        throw new Error('A text does not end.')
      }
      if (sign === quote) {
        return said
      }
      const next = sign === '\\' ? this.text[this.at++] : ''
      said += sign === '\\' ? (ESCAPES[next] ?? next) : sign
    }
  }

  /** A call, such as `mod(...)`, reads as null: the texts do not need it. */
  value() {
    this.take(SPACE)
    const sign = this.text[this.at]
    if (sign === '{') {
      return this.table()
    }
    if (sign === '"' || sign === "'") {
      this.at += 1
      return this.string(sign)
    }
    const number = this.take(NUMBER)
    if (number !== undefined) {
      const left = Number(number)
      return this.skip('/') ? left / this.value() : left
    }
    const name = this.take(NAME)
    if (name === undefined) {
      throw new Error(`Not a value: ${this.text.slice(this.at, this.at + 60)}`)
    }
    if (name === 'function') {
      return this.pastFunction()
    }
    if (this.skip('(')) {
      while (!this.skip(')')) {
        this.value()
        this.skip(',')
      }
      return null
    }
    return name === 'true' ? true : name === 'false' ? false : name === 'nil' ? null : name
  }

  /** Its `end` is the next one as far from the margin as the line it began in. */
  pastFunction() {
    const lineStart = this.text.lastIndexOf('\n', this.at) + 1
    const [margin] = /^[ \t]*/.exec(this.text.slice(lineStart, this.at))
    const lineEnd = this.text.indexOf('\n', this.at)
    const inLine = /\bend\b(?=[^\w]*$)/.exec(this.text.slice(this.at, lineEnd))
    const close = `\n${margin}end`
    this.at = inLine ? this.at + inLine.index + 3 : this.text.indexOf(close, this.at) + close.length
    return null
  }

  /** Numbered fields become keys '1', '2'...: `listOf` turns them into a list. */
  table() {
    this.expect('{')
    const fields = {}
    let place = 1
    while (!this.skip('}')) {
      const start = this.at
      if (this.skip('[')) {
        const key = this.value()
        this.expect(']')
        this.expect('=')
        fields[key] = this.value()
      } else {
        const name = this.take(NAME)
        if (name !== undefined && this.skip('=') && this.text[this.at] !== '=') {
          fields[name] = this.value()
        } else {
          this.at = start
          fields[place++] = this.value()
        }
      }
      if (!this.skip(',')) {
        this.skip(';')
      }
    }
    return fields
  }
}

/** The table after `return`. */
export function readLuaTable(text) {
  const at = /^return\s*(?=\{)/m.exec(text)
  if (!at) {
    throw new Error('The file returns no table.')
  }
  return new Reader(text, at.index + at[0].length).value()
}

/** Every `name["key"] = { ... }` of a file, in order. */
export function readLuaEntries(text, name) {
  return [...text.matchAll(new RegExp(`^${name}\\["([^"]+)"\\] = (?=\\{)`, 'gm'))].map((found) => [
    found[1],
    new Reader(text, found.index + found[0].length).value()
  ])
}

export function listOf(table) {
  const list = []
  for (let place = 1; table?.[place] !== undefined; place += 1) {
    list.push(table[place])
  }
  return list
}
