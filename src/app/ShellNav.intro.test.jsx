import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import ShellNav from './ShellNav.jsx'

// Нижняя панель в знакомстве (features/intro): вкладка «Память» появляется «пружинкой», во время рассказа Пита панель не нажимается
const css = readFileSync(fileURLToPath(new URL('../styles/intro.css', import.meta.url)), 'utf8')

describe('ShellNav: знакомство', () => {
  it('memoryPop — у кнопки «Память» класс появления', () => {
    expect(renderToStaticMarkup(<ShellNav tab="learn" setTab={() => {}} memoryPop />)).toContain('shellV2NavBtn--pop')
    expect(renderToStaticMarkup(<ShellNav tab="learn" setTab={() => {}} />)).not.toContain('shellV2NavBtn--pop')
  })
  it('navLocked — панель помечена заблокированной', () => {
    const out = renderToStaticMarkup(<ShellNav tab="learn" setTab={() => {}} navLocked />)
    expect(out).toContain('shellV2Nav--locked')
    expect(out).toContain('aria-disabled="true"')
    expect(renderToStaticMarkup(<ShellNav tab="learn" setTab={() => {}} />)).not.toContain('shellV2Nav--locked')
  })
  it('стили: стандартная пружинка приложения; слабое устройство и «меньше движения» — только проявление; замок снимает нажатия', () => {
    expect(css).toMatch(/\.shellV2NavBtn--pop \{[^}]*animation: popSpringIn/)
    expect(css).toMatch(/html\.weak-device \.shellV2NavBtn--pop \{ animation: popFadeIn/)
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.shellV2NavBtn--pop \{ animation: popFadeIn/)
    expect(css).toMatch(/\.shellV2Nav--locked \{ pointer-events: none; \}/)
    expect(readFileSync(fileURLToPath(new URL('../styles/new-user.css', import.meta.url)), 'utf8')).toContain("@import './intro.css';")
  })
})
