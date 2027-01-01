import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import vm from 'node:vm'

// Самовосстановление в public/net-guard.js (шапка файла, п. 3): свой скрипт/стиль не загрузился, а сеть жива → один раз за сессию
// сброс кеша оболочки и перезагрузка (страница устарела: её чанков на сервере уже нет). Файл исполняется как есть в песочнице.
const SRC = readFileSync(resolve(import.meta.dirname, '../../public/net-guard.js'), 'utf8')
const ORIGIN = 'https://x'

function startGuard({ online = true, ping = 'ok', controller = true, store = {}, storage = true, mounted = false } = {}) {
  const listeners = {}
  const posted = []
  const reload = vi.fn()
  const root = { firstChild: mounted ? {} : null }
  const node = () => ({ id: '', className: '', innerHTML: '', parentNode: null, setAttribute() {}, querySelector: () => ({ textContent: '' }) })
  const body = { children: [], appendChild(n) { n.parentNode = body; body.children.push(n); return n }, removeChild(n) { body.children = body.children.filter(c => c !== n) } }
  const ctx = {
    navigator: { onLine: online, serviceWorker: controller ? { controller: { postMessage: (m, ports) => { posted.push(m); if (controller !== 'silent') ports[0].postMessage({ type: 'shell-status' }) } } } : undefined },
    location: { origin: ORIGIN, reload },
    document: { body, hidden: false, getElementById: id => (id === 'root' ? root : null), querySelector: () => null, createElement: node, addEventListener() {} },
    // пинг сайта (/favicon.svg мимо кеша): 'ok' — сеть жива, 'fail' — сетевая ошибка
    fetch: () => (ping === 'ok' ? Promise.resolve({ ok: true, headers: { get: () => 'image/svg+xml' } }) : Promise.reject(new TypeError('Failed to fetch'))),
    AbortController, MessageChannel, Date, setTimeout, clearTimeout, setInterval, clearInterval,
    window: { addEventListener: (name, fn) => { (listeners[name] ??= []).push(fn) } },
  }
  if (storage) ctx.sessionStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v) } }
  vm.runInNewContext(SRC, ctx)
  const fail = (target = { tagName: 'SCRIPT', src: `${ORIGIN}/assets/index-old.js` }) => listeners.error.forEach(fn => fn({ target }))
  return { reload, posted, store, fail, root, body }
}
const tick = ms => vi.advanceTimersByTimeAsync(ms)

describe('net-guard.js: самовосстановление при незагрузившемся чанке', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('сеть жива, воркера нет: одна перезагрузка сразу (она перепроверит страницу на сервере), экран «нет связи» не показывается', async () => {
    const g = startGuard({ controller: false })
    g.fail()
    await tick(50)
    expect(g.reload).toHaveBeenCalledTimes(1)
    expect(g.body.children).toHaveLength(0)
  })

  it('с воркером: сначала сброс кеша оболочки (rebuild — пересоберётся сам), перезагрузка после ответа', async () => {
    const g = startGuard()
    g.fail()
    await tick(50)
    expect(g.posted).toEqual([{ type: 'purge-shell', rebuild: true }])
    expect(g.reload).toHaveBeenCalledTimes(1)
  })

  it('воркер промолчал — перезагрузка по таймеру через 2 с, ровно одна', async () => {
    const g = startGuard({ controller: 'silent' })
    g.fail()
    await tick(1900)
    expect(g.reload).not.toHaveBeenCalled()
    await tick(200)
    expect(g.reload).toHaveBeenCalledTimes(1)
  })

  it('защита от зацикливания: один раз за сессию (после перезагрузки флаг уже стоит) и один раз на несколько упавших файлов', async () => {
    const store = {}
    const first = startGuard({ controller: false, store })
    first.fail(); first.fail({ tagName: 'LINK', rel: 'modulepreload', href: `${ORIGIN}/assets/a.js` })
    await tick(50)
    expect(first.reload).toHaveBeenCalledTimes(1)
    const second = startGuard({ controller: false, store }) // та же сессия после перезагрузки: чанк снова не загрузился
    second.fail()
    await tick(3000)
    expect(second.reload).not.toHaveBeenCalled()
    expect(second.body.children).toHaveLength(1) // дальше — обычный экран «Что-то со связью»
  })

  it('нет sessionStorage (нечем защититься от зацикливания) — не перезагружаемся', async () => {
    const g = startGuard({ controller: false, storage: false })
    g.fail()
    await tick(3000)
    expect(g.reload).not.toHaveBeenCalled()
  })

  it('сеть не отвечает или её нет — не перезагружаемся (страница не загрузилась бы): прежний экран', async () => {
    const dead = startGuard({ ping: 'fail', controller: false })
    dead.fail()
    await tick(2600)
    expect(dead.reload).not.toHaveBeenCalled()
    expect(dead.body.children).toHaveLength(1)
    const off = startGuard({ online: false, controller: false })
    off.fail()
    await tick(2600)
    expect(off.reload).not.toHaveBeenCalled()
  })

  it('чужой ресурс, иконка/манифест и уже смонтированное приложение перезагрузку не вызывают', async () => {
    const g = startGuard({ controller: false })
    g.fail({ tagName: 'SCRIPT', src: 'https://telegram.org/js/x.js' })
    g.fail({ tagName: 'LINK', rel: 'icon', href: `${ORIGIN}/favicon.svg` })
    g.fail({ tagName: 'IMG', src: `${ORIGIN}/a.png` })
    await tick(3000)
    expect(g.reload).not.toHaveBeenCalled()
    const m = startGuard({ controller: false, mounted: true })
    m.fail()
    await tick(3000)
    expect(m.reload).not.toHaveBeenCalled()
  })

  it('скрипт остаётся ES5 (грузится без бандла на любых браузерах)', () => {
    const code = SRC.replace(/\/\*[\s\S]*?\*\//g, '')
    expect(code).not.toMatch(/=>|\bconst\b|\blet\b|`/)
  })
})
