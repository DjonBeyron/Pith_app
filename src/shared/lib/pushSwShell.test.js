import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import vm from 'node:vm'
import { applySwPlaceholders, inlineSwCore } from '../../../tools/viteShellCache.js'

// Поведение public/push-sw.js как есть (собранный вид: токены подставлены, sw-core инлайном) в vm-песочнице с поддельными Cache API,
// сетью и событиями воркера. Здесь — доставка обновления: (1) страница из HTTP-кеша браузера (navigation preload) отдаётся, только
// если она той же сборки, что воркер; (2) предзагрузка новой сборки берёт хешированные файлы из прежних кешей и продолжает
// недокачанное, а не начинает с нуля. Чистые решения — swCore.test.js
const PUB = resolve(import.meta.dirname, '../../../public')
const SW = readFileSync(resolve(PUB, 'push-sw.js'), 'utf8')
const CORE = readFileSync(resolve(PUB, 'sw-core.js'), 'utf8')
const ORIGIN = 'https://x'
const LIST = ['/', '/assets/a-1.js', '/assets/b-2.js', '/icons/i.png']
const page = build => `<html><head><meta name="pithy-build" content="${build}" /></head><body>${build}</body></html>`
const keyOf = r => new URL(typeof r === 'string' ? r : r.url, ORIGIN).pathname
const file = (body, ct) => new Response(body, { status: 200, headers: { 'content-type': ct } })

// Поддельное хранилище кешей: имя → Map(путь → Response); совпадение по пути (как ignoreSearch).
// slow.ms — задержка чтения (холодный Cache API на iOS ≈ 35 мс: там гонку выигрывает страница из HTTP-кеша)
function makeCaches() {
  const all = new Map()
  const slow = { ms: 0 }
  const api = name => ({
    match: async r => all.get(name)?.get(keyOf(r))?.clone(),
    put: async (r, res) => { all.get(name).set(keyOf(r), res) },
    add: async () => {},
    delete: async r => all.get(name).delete(keyOf(r)),
    keys: async () => [...all.get(name).keys()].map(p => ({ url: ORIGIN + p })),
  })
  return {
    all, slow,
    open: async name => { if (!all.has(name)) all.set(name, new Map()); return api(name) },
    delete: async name => all.delete(name),
    keys: async () => [...all.keys()],
    match: async (r, o = {}) => {
      if (slow.ms) await new Promise(res => setTimeout(res, slow.ms))
      for (const [name, m] of all) if ((!o.cacheName || o.cacheName === name) && m.has(keyOf(r))) return m.get(keyOf(r)).clone()
      return undefined
    },
  }
}

// Запустить воркер сборки build. server(path) → Response | null (сетевая ошибка). Возвращает события и счётчик запросов
function startSw(build, { caches = makeCaches(), server } = {}) {
  const src = applySwPlaceholders(inlineSwCore(SW, CORE), { buildId: build, version: '1.0.0', precache: LIST })
  const handlers = {}
  const net = []
  class FakeRequest { constructor(u, o = {}) { this.url = new URL(typeof u === 'string' ? u : u.url, ORIGIN).href; this.cache = o.cache || 'default'; this.method = 'GET'; this.mode = o.mode || 'cors' } }
  const ctx = {
    caches, Response, Headers, URL, Promise, Date, JSON, Set, Error, console, Request: FakeRequest,
    setTimeout: (fn, ms) => setTimeout(fn, Math.min(ms, 5)), clearTimeout,
    fetch: async r => { const p = keyOf(r); net.push(p); const res = server(p); if (!res) throw new TypeError('Failed to fetch'); return res },
  }
  ctx.self = Object.assign(ctx, {
    addEventListener: (name, fn) => { handlers[name] = fn },
    navigator: { onLine: true }, location: { origin: ORIGIN }, skipWaiting: async () => {},
    registration: { update: async () => {}, navigationPreload: { enable: async () => {} } },
    clients: { claim: async () => {}, matchAll: async () => [] },
  })
  vm.runInNewContext(src, ctx)
  const fire = (name, extra = {}) => { let p = Promise.resolve(); handlers[name]({ waitUntil: x => { p = x }, ...extra }); return p }
  // Навигация на «/»: preload — что браузер достал из своего HTTP-кеша (или null)
  const navigate = async preload => {
    let answer
    handlers.fetch({
      request: { url: ORIGIN + '/', method: 'GET', mode: 'navigate', cache: 'default' }, resultingClientId: 'c1',
      preloadResponse: Promise.resolve(preload), waitUntil() {}, respondWith: p => { answer = p },
    })
    const res = await answer
    const html = await res.text()
    await new Promise(r => setTimeout(r, 90)) // бухгалтерия после ответа (состояние воркера)
    const st = await caches.match('/__pithy_sw_state', { cacheName: 'pithy-sw-state' }).then(r => r.json())
    return { html, nav: st.nav, shell: res.headers.get('X-Pithy-Shell') }
  }
  return { caches, net, fire, navigate }
}
const serverOf = build => p => (p === '/' ? file(page(build), 'text/html') : p.endsWith('.js') ? file(`// ${p}`, 'text/javascript') : file('png', 'image/png'))

describe('push-sw.js: страница из HTTP-кеша браузера (navigation preload)', () => {
  it('той же сборки, что воркер, — отдаётся (быстрый путь без Cache API)', async () => {
    const sw = startSw('1.0.0-bbbb', { server: serverOf('1.0.0-bbbb') })
    await sw.fire('install')
    sw.caches.slow.ms = 15
    const r = await sw.navigate(file(page('1.0.0-bbbb') + '<!--http-->', 'text/html'))
    expect(r.html).toContain('<!--http-->')
    expect(r.nav).toMatchObject({ source: 'preload', build: '1.0.0-bbbb' })
    expect(r.nav.pre).toBeUndefined()
  })

  it.each([['старее воркера', '1.0.0-aaaa'], ['новее воркера (сборка ещё не доставлена)', '1.0.1-cccc']])(
    'другой сборки (%s) — НЕ отдаётся: страница из кеша оболочки своей сборки, в журнале pre=stale', async (_, other) => {
      const sw = startSw('1.0.0-bbbb', { server: serverOf('1.0.0-bbbb') })
      await sw.fire('install')
      sw.caches.slow.ms = 15 // страница из HTTP-кеша пришла первой — и всё равно не отдаётся
      const r = await sw.navigate(file(page(other), 'text/html'))
      expect(r.html).toBe(page('1.0.0-bbbb'))
      expect(r.shell).toBe('1.0.0-bbbb')
      expect(r.nav).toMatchObject({ source: 'cache', pre: 'stale' })
    })

  it('HTTP-кеш пуст (preload — не страница) — как раньше, из кеша оболочки', async () => {
    const sw = startSw('1.0.0-bbbb', { server: serverOf('1.0.0-bbbb') })
    await sw.fire('install')
    const r = await sw.navigate(new Response('нет', { status: 504 }))
    expect(r.html).toBe(page('1.0.0-bbbb'))
    expect(r.nav.pre).toBeUndefined()
  })
})

describe('push-sw.js: предзагрузка новой сборки', () => {
  it('хешированный файл, который уже есть в кеше прежней сборки, с сети не качается', async () => {
    const caches = makeCaches()
    await startSw('1.0.0-aaaa', { caches, server: serverOf('1.0.0-aaaa') }).fire('install')
    const next = startSw('1.0.1-bbbb', { caches, server: serverOf('1.0.1-bbbb') })
    await next.fire('install')
    expect(next.net.filter(p => p.startsWith('/assets/'))).toEqual([]) // оба чанка те же — взяты из shell-1.0.0-aaaa
    expect(next.net).toContain('/') // страница и нехешированная статика — всегда свежие
    expect(next.net).toContain('/icons/i.png')
    expect([...caches.all.get('shell-1.0.1-bbbb').keys()].sort()).toEqual(['/', '/__shell_ok', '/assets/a-1.js', '/assets/b-2.js', '/icons/i.png'])
  })

  it('обрыв сети посреди предзагрузки: установка не проходит, скачанное остаётся без метки полноты; повтор докачивает только недостающее', async () => {
    const caches = makeCaches()
    await (await caches.open('shell-old')).put('/__shell_ok', file('{"at":1}', 'application/json')) // есть прежняя сборка
    let down = true
    const ok = serverOf('1.0.1-bbbb')
    const sw = startSw('1.0.1-bbbb', { caches, server: p => (down && p === '/assets/b-2.js' ? null : ok(p)) })
    await expect(sw.fire('install')).rejects.toThrow()
    const partial = caches.all.get('shell-1.0.1-bbbb')
    expect(partial.has('/assets/a-1.js')).toBe(true)
    expect(partial.has('/__shell_ok')).toBe(false)
    expect(partial.has('/')).toBe(false) // страница кладётся последней: недокачанный кеш оболочкой не служит
    down = false; sw.net.length = 0
    await sw.fire('install')
    expect(sw.net.filter(p => p.startsWith('/assets/'))).toEqual(['/assets/b-2.js'])
    expect(caches.all.get('shell-1.0.1-bbbb').has('/__shell_ok')).toBe(true)
  })

  it('на сервере уже другая сборка (index.html без метки этой) — кеш этой сборки стирается целиком', async () => {
    const caches = makeCaches()
    await (await caches.open('shell-old')).put('/__shell_ok', file('{"at":1}', 'application/json'))
    const sw = startSw('1.0.1-bbbb', { caches, server: serverOf('1.0.2-cccc') })
    await expect(sw.fire('install')).rejects.toThrow('другой сборки')
    expect(caches.all.has('shell-1.0.1-bbbb')).toBe(false)
  })
})

describe('sw-core: решения для доставки обновления', () => {
  const ctx = {}
  vm.runInNewContext(CORE, ctx)
  const C = ctx.PithySwCore

  it('страница из HTTP-кеша годится, только если она сборки ЭТОГО воркера (метка pithy-build)', () => {
    expect(C.htmlOfBuild(page('3.3.1-aaaa1111'), '3.3.1-aaaa1111')).toBe(true)
    expect(C.htmlOfBuild(page('3.3.0-bbbb2222'), '3.3.1-aaaa1111')).toBe(false)
    expect(C.htmlOfBuild(page('3.3.1-aaaa1111'), '')).toBe(false)
    expect(C.htmlOfBuild(null, '3.3.1-aaaa1111')).toBe(false)
  })

  it('из прежних кешей берутся только хешированные файлы сборки (/assets/*), остальное — свежим с сети', () => {
    expect(C.isHashed('/assets/index-BJEwq7Hk.js')).toBe(true)
    expect(['/', '/net-guard.js', '/icons/icon-192.png'].some(C.isHashed)).toBe(false)
  })
})
