import { expect, it } from 'vitest'
import { buildsInPage } from './page-builds'

const code = (letter: string): string => `eNr${letter.repeat(400)}`

it('finds the builds of a saved page, each with the name the page gives it', () => {
  const page = `<html><script>alert(1)</script>
    <h2 class="a">Come\u00e7o &amp; <b>campanha</b></h2>
    <a href="https://pobb.in/AbCd12">pobb.in/AbCd12</a>
    <a href="https://poe2db.tw/pob/xyz1"><span>Fim de jogo</span></a>
    <h3>Chefes</h3><textarea>${code('A')}</textarea></html>`
  expect(buildsInPage(page)).toEqual([
    { name: 'Come\u00e7o & campanha', source: 'https://pobb.in/AbCd12' },
    { name: 'Fim de jogo', source: 'https://poe2db.tw/pob/xyz1' },
    { name: 'Chefes', source: code('A') }
  ])
})

it('reads a link kept in the data of the page, and names it by where it shows', () => {
  const page = `<script>{"pob":"https:\\/\\/pobb.in\\/AbCd12"}</script>
    <a href='https://pobb.in/AbCd12'>Minha build</a>`
  expect(buildsInPage(page)).toEqual([{ name: 'Minha build', source: 'https://pobb.in/AbCd12' }])
})

it('says nothing where there is no build', () => {
  const page = `<link href="https://pobb.in/site.css"><script src="https://pobb.in/a/b/c.js"></script>
    <a href="http://pobb.in/AbCd12">x</a><a href="https://evil.example/pob/AbCd12">y</a>
    <img src="data:image/png;base64,${'iVBOR'.repeat(200)}">
    <a href="https://pobb.in.evil.example/AbCd12">z</a>`
  expect(buildsInPage(page)).toEqual([])
  expect(buildsInPage('')).toEqual([])
})

it('keeps a name plain and a list short, and does not take long over a large page', () => {
  const [one] = buildsInPage(
    `<h2>${'a'.repeat(90)}\u202e\n<img src=x onerror=alert(1)></h2><i>https://pobb.in/AbCd12</i>`
  )
  expect(one?.name).toBe('a'.repeat(60))
  const many = Array.from({ length: 40 }, (_, at) => `https://pobb.in/Build${at} `).join('')
  expect(buildsInPage(many)).toHaveLength(12)
  const started = Date.now()
  buildsInPage(`<a href="https://pobb.in/x1">${'<h2>'.repeat(500_000)}${'eNr'.repeat(1_000_000)}`)
  expect(Date.now() - started).toBeLessThan(2_000)
})
