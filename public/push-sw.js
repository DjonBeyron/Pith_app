// Сервис-воркер: push-уведомления + «прослойка» для установки на Android + офлайн-фолбэк + КЕШ ОБОЛОЧКИ (быстрый старт).
// КЕШ ОБОЛОЧКИ (shell-<BUILD_ID>): index.html и все файлы сборки (/assets/*, net-guard.js, манифест, иконки) кладутся в ОДИН
// версионный кеш при install (атомарно: не загрузился хоть один файл — кеш удаляется, остаётся прежний). Навигация на «/»
// отдаётся из кеша СРАЗУ (TTFB ≈ 3 мс вместо 0.8 с сети — это и есть окно «моргания» iOS между нативной картинкой и первым
// кадром), /assets/* — cache-first. Новая версия подхватывается так: новый воркер (другой BUILD_ID) предзагружает свой кеш →
// skipWaiting + clients.claim → шлёт страницам {type:'new-version'} → плашка «Доступна новая версия» → по тапу reload.
// Остаются максимум 2 кеша (текущий и предыдущий: открытая страница старой версии не теряет ленивые чанки).
// БЫСТРЫЙ ПУТЬ (холодный воркер iOS: первое обращение к Cache API стоит ~35 мс, iOS снимает стартовую картинку раньше): гонка двух
// источников, отвечаем первым годным. (1) navigation preload — браузер запросил '/' сам, до подъёма воркера, и берёт его из СВОЕГО
// HTTP-кеша (vercel.json: max-age=86400; без сети/кеша — промах, ждём не его); (2) '/' из кеша оболочки, годный при заголовке
// X-Pithy-Shell-Ok = BUILD_ID (кладётся последним при предзагрузке = кеш полный). Состояние, boot-ok и сверка — после ответа.
// Страница из HTTP-кеша годится, ТОЛЬКО если она той же сборки, что воркер (метка BUILD_ID в index.html): HTTP-кеш обновляется отдельно
// от воркера (сверка, начало предзагрузки новой сборки), и страница другой сборки тянула бы чанки с сети (медленный запуск), а после
// следующей выкладки — 404 и «Что-то со связью»; версия скакала бы между запусками. Другая сборка — отдаём '/' из кеша оболочки.
// Предзагрузка новой сборки: хешированные файлы берём из кешей прежних сборок и недокачанной попытки, с сети — только новые.
// Защита от залипания: ?nosw=1, флаг «выключено на 24 ч», boot-ok (два запуска из кеша без boot-ok → выключаем), purge-shell
// (ленивый чанк не загрузился). Логика решений — в sw-core.js (тесты: swCore.test.js). BUILD_ID/APP_VER/PRECACHE подставляет
// vite-плагин при сборке (tools/viteShellCache.js); в dev и тестах остаются токены — кеш оболочки ВЫКЛЮЧЕН, воркер как раньше.
// Без кеша оболочки: ЗАГРУЗКА СТРАНИЦЫ (navigate) идёт в сеть, но НЕ ЖДЁТ её дольше NAV_TIMEOUT_MS: нет сети (navigator.onLine
// === false) — офлайн-страница сразу; сеть «есть, но молчит» (Wi-Fi без интернета: запрос висит ~10с и больше) —
// офлайн-страница через 4с (не 2.5с: холодный старт iPhone с «спящим» радио легко держит первый запрос 2-3с, и воркер подменял живую загрузку офлайн-страницей, которая сама перезагружалась — видимое «моргание» при запуске); ошибка сети — сразу. Раньше воркер ждал ошибку fetch, и iOS показывал белый экран
// ~10с. Офлайн-страница сама стучится в сеть и перезагружается, когда та ответила, и шлёт воркеру {type:'net-ok'} —
// тогда на PATIENT_MS ожидание страницы снимается до 15с (медленная, но живая сеть не зациклится). Если офлайн-страницы
// нет в кэше — ждём сеть как раньше. Видео, картинки, API, Supabase, шрифты не перехватываются.
// Пути /lab/ («Лаборатория запуска», Админ → «Старт») воркер НЕ перехватывает: у них свой lab-sw.js и чистый эксперимент без нашей навигации.
// Меняешь offline.html — подними версию OFFLINE_CACHE (старые offline-* кэши чистятся при activate).

self.importScripts('/sw-core.js')
const Core = self.PithySwCore

const OFFLINE_CACHE = 'offline-v7'
const OFFLINE_URL = '/offline.html'
const NAV_TIMEOUT_MS = 4000
const PATIENT_MS = 20000
const PATIENT_TIMEOUT_MS = 15000
let patientUntil = 0

const BUILD_ID = '__BUILD_ID__'
const APP_VER = '__APP_VERSION__'
const PRECACHE = '__PRECACHE__'
const ON = Core.configured(BUILD_ID, PRECACHE)
const SHELL = ON ? Core.cacheName(BUILD_ID) : ''
const STATICS = new Set(ON ? PRECACHE.filter(u => u !== '/' && !u.startsWith('/assets/')) : [])
const wait = ms => new Promise(r => setTimeout(r, ms))
// Момент запуска воркера: nav.boot = сколько мс он уже жил, когда пришла навигация. Единицы мс — iOS подняла воркер ради этого
// запуска (холодный старт, +100–300 мс к ответу), секунды — был жив. Видно в журнале старта (Админ → «Старт», событие shell)
const BOOT_AT = Date.now()

// Кладём офлайн-страницу в кэш; ошибка (например, сети нет в момент установки) не ломает установку воркера
const cacheOffline = () =>
  caches.open(OFFLINE_CACHE)
    .then(c => c.match(OFFLINE_URL).then(hit => hit || c.add(new Request(OFFLINE_URL, { cache: 'reload' }))))
    .catch(() => {})

const offlinePage = () => caches.match(OFFLINE_URL, { cacheName: OFFLINE_CACHE })

// Страница: сеть или (по таймауту / ошибке / отсутствию сети) офлайн-страница
function navigate(request) {
  if (self.navigator.onLine === false) {
    return offlinePage().then(r => r || fetch(request))
  }
  const waitMs = Date.now() < patientUntil ? PATIENT_TIMEOUT_MS : NAV_TIMEOUT_MS
  return new Promise(resolve => {
    let done = false
    const settle = res => { if (!done) { done = true; clearTimeout(timer); resolve(res) } }
    const timer = setTimeout(() => offlinePage().then(r => r && settle(r)).catch(() => {}), waitMs)
    fetch(request).then(settle, () => offlinePage().then(r => settle(r || Response.error())))
  })
}

// ───── состояние кеша оболочки (флаг отключения, счётчик неудачных запусков, последняя навигация) — в Cache API ─────
let state = null
let stateP = null
let writeP = Promise.resolve()
const readState = () => caches.match(Core.STATE_KEY, { cacheName: Core.STATE_CACHE })
  .then(r => (r ? r.json() : null)).catch(() => null).then(Core.normState)
const loadState = () => stateP || (stateP = readState().then(s => (state = s)))
const saveState = () => (writeP = writeP
  .then(() => caches.open(Core.STATE_CACHE).then(c => c.put(Core.STATE_KEY, new Response(JSON.stringify(state), { headers: { 'content-type': 'application/json' } }))))
  .catch(() => {}))

// ───── кеш оболочки ─────
const markOf = name => caches.match(Core.MARK_KEY, { cacheName: name }).then(r => (r ? r.json() : null)).catch(() => null)
let precaching = null
function precacheShell() {
  if (precaching) return precaching
  precaching = (async () => {
    if (await markOf(SHELL)) return // уже полный (пересборка воркера без изменений файлов)
    const cache = await caches.open(SHELL) // недокачанное прошлой попыткой НЕ стираем — продолжаем (приложение закрыли раньше, чем всё скачалось)
    const queue = Core.precacheOrder(PRECACHE)
    let failed = null
    let dead = false // index.html на сервере уже другой сборки — этот кеш не соберётся никогда, стираем
    const valid = (u, r) => Core.validPrecache(u, { ok: r.ok, redirected: r.redirected, ct: r.headers.get('content-type') })
    let indexRes = null // '/' качается первой (проверка сборки), но кладётся ПОСЛЕДНЕЙ с заголовком полноты (быстрый путь навигации)
    const worker = async () => {
      for (let u = queue.shift(); u !== undefined && !failed; u = queue.shift()) {
        if (Core.isHashed(u)) { // хешированный файл уже есть (своя прошлая попытка / кеш прежней сборки) — с сети не качаем
          if (await cache.match(u, { ignoreVary: true })) continue
          const old = await caches.match(u, { ignoreVary: true })
          if (old && valid(u, old)) { await cache.put(u, old); continue }
        }
        const res = await fetch(new Request(u, { cache: Core.fetchMode(u) }))
        if (!valid(u, res)) throw new Error('precache ' + u + ' ' + res.status)
        if (u !== Core.SHELL_KEY) { await cache.put(u, res); continue }
        // страница из сети обязана быть ЭТОЙ сборки (метка BUILD_ID в index.html): иначе устаревший ответ CDN положил бы в новый кеш старую страницу
        if (!Core.htmlOfBuild(await res.clone().text(), BUILD_ID)) { dead = true; throw new Error('precache: index.html другой сборки') }
        const headers = new Headers(res.headers)
        headers.set(Core.SHELL_OK_HEADER, BUILD_ID)
        indexRes = new Response(res.body, { status: res.status, statusText: res.statusText, headers })
      }
    }
    try {
      await Promise.all([1, 2, 3, 4].map(() => worker().catch(err => { failed = failed || err })))
      if (failed) throw failed
      if (!indexRes) throw new Error('precache: нет index.html')
      await cache.put(Core.SHELL_KEY, indexRes)
      await cache.put(Core.MARK_KEY, new Response(JSON.stringify({ build: BUILD_ID, ver: APP_VER, at: Date.now(), n: PRECACHE.length }), { headers: { 'content-type': 'application/json' } }))
    } catch (err) { if (dead) await caches.delete(SHELL); throw err } // обрыв сети: скачанное остаётся (без метки полноты кеш не используется как оболочка)
  })().finally(() => { precaching = null })
  return precaching
}

const shellNames = () => caches.keys().then(ks => ks.filter(Core.isShellName))
const purgeShell = () => shellNames().then(ns => Promise.all(ns.map(n => caches.delete(n))))
async function rotateShell() {
  const names = await shellNames()
  const stamps = {}
  await Promise.all(names.map(async n => { const m = await markOf(n); stamps[n] = m ? m.at || 1 : null }))
  await Promise.all(Core.planRotation(names, SHELL, stamps).map(n => caches.delete(n)))
}

// Статус для админки («Быстрый старт») и журнала старта
async function statusReply() {
  const st = await loadState()
  const names = await shellNames()
  const list = await Promise.all(names.map(async n => ({ name: n, mark: await markOf(n) })))
  return Core.statusView({
    configured: ON, build: BUILD_ID, version: APP_VER, state: st, now: Date.now(), own: list.some(i => i.name === SHELL && i.mark),
    caches: list.map(i => ({ name: i.name, own: i.name === SHELL, ver: i.mark && i.mark.ver, at: i.mark && i.mark.at, n: i.mark && i.mark.n, full: !!i.mark })),
  })
}

// ───── навигация на страницу приложения ─────
// Фоновая сверка: сеть отдала другой index.html — ничего не подменяем сейчас, а просим браузер проверить воркер (новый BUILD_ID → новый кеш)
async function revalidate(cached) {
  await wait(1500)
  const fresh = await fetch(new Request('/', { cache: 'no-cache' }))
  if (!fresh.ok) return
  const [a, b] = await Promise.all([cached.text(), fresh.text()])
  if (a !== b) await self.registration.update()
}

// Ответ страницей из кеша: тело в кеше уже распаковано — заголовки про сжатие/длину страницу бы только запутали
function shellResponse(hit) {
  const headers = new Headers(hit.headers)
  headers.set('X-Pithy-Shell', BUILD_ID)
  headers.delete('content-encoding')
  headers.delete('content-length')
  return new Response(hit.body, { status: hit.status, statusText: hit.statusText, headers })
}

// Бухгалтерия быстрого пути — ПОСЛЕ того, как ответ уже ушёл странице. hit — клон ответа из кеша (тело не прочитано) или null (preload)
async function afterFastNav(e, source, hit, t0, ms) {
  const st = await loadState()
  const d = Core.afterFastNav(st, t0, BUILD_ID)
  st.nav = { source, why: d.why, build: BUILD_ID, ms, boot: t0 - BOOT_AT, fast: true, at: t0, cid: e.resultingClientId || '' }
  if (e.preStale) st.nav.pre = 'stale' // страница в HTTP-кеше браузера была другой сборки (в журнале старта: pre=stale) — сверка ниже её обновит
  await Promise.allSettled([saveState(), d.purge ? purgeShell() : hit ? revalidate(hit) : null])
}

// Гонка «preload из HTTP-кеша» против «'/' из кеша оболочки»: первый ГОДНЫЙ; оба негодные — null.
// preload годен, только если страница ЭТОЙ сборки (см. шапку): тело (~50 КБ из HTTP-кеша) читаем целиком и сверяем метку
function fastShell(e) {
  const pre = (e.preloadResponse || Promise.resolve(null)).then(async r => {
    if (!r || !Core.preloadUsable({ ok: r.ok, redirected: r.redirected, ct: r.headers.get('content-type') })) return null
    const html = await r.text()
    if (!Core.htmlOfBuild(html, BUILD_ID)) { e.preStale = true; return null }
    return { source: 'preload', res: new Response(html, { status: r.status, statusText: r.statusText, headers: r.headers }) }
  }).catch(() => null)
  const hit = caches.match(Core.SHELL_KEY, { cacheName: SHELL, ignoreSearch: true, ignoreVary: true })
    .then(r => (r && Core.fastShellHit(r.headers.get(Core.SHELL_OK_HEADER), BUILD_ID) ? { source: 'cache', res: r } : null), () => null)
  return new Promise(resolve => {
    let left = 2
    const done = v => { if (v) resolve(v); else if (--left === 0) resolve(null) }
    pre.then(done); hit.then(done)
  })
}

async function shellNav(e, work) {
  const t0 = Date.now()
  const url = new URL(e.request.url)
  if (!Core.isNosw(url.search)) {
    const fast = await fastShell(e)
    if (fast) {
      const copy = fast.source === 'cache' ? fast.res.clone() : null // клон — ДО того, как тело уйдёт в ответ (после этого clone() бросает)
      work.push(afterFastNav(e, fast.source, copy, t0, Date.now() - t0).catch(() => {}))
      return shellResponse(fast.res)
    }
  }
  // МЕДЛЕННЫЙ ПУТЬ (кеш без заголовка полноты / ?nosw=1 / кеша нет): прежняя логика с состоянием до ответа
  const [st, hit, mark] = await Promise.all([loadState(), caches.match(Core.SHELL_KEY, { cacheName: SHELL, ignoreSearch: true, ignoreVary: true }), markOf(SHELL)])
  const d = Core.decideNav({ configured: ON, buildId: BUILD_ID, search: url.search, state: st, now: t0, online: self.navigator.onLine, hasShell: !!(hit && mark) })
  if (d.disableFor) Core.disableState(st, t0, d.disableFor, d.why)
  if (d.purge) work.push(purgeShell())
  const shell = d.mode === 'shell'
  if (shell) st.pending = { build: BUILD_ID, at: t0 }
  st.nav = { source: shell ? 'cache' : 'network', why: d.why, build: BUILD_ID, ms: Date.now() - t0, boot: t0 - BOOT_AT, at: t0, cid: e.resultingClientId || '' }
  work.push(saveState())
  if (!shell) {
    if (d.ensure) work.push(wait(5000).then(precacheShell).catch(() => {})) // кеша нет (стёрт/не успел) — пересобираем уже после загрузки страницы
    return navigate(e.request)
  }
  work.push(revalidate(hit.clone()).catch(() => {}))
  return shellResponse(hit)
}

function handleNav(e) {
  let release
  e.waitUntil(new Promise(r => { release = r })) // воркер живёт, пока идут фоновые задачи (запись состояния, сверка, purge)
  const work = []
  // ВАЖНО: finally не должен возвращать промис — иначе ответ страницы будет ждать фоновые задачи
  e.respondWith(shellNav(e, work).catch(() => navigate(e.request)).finally(() => { Promise.allSettled(work).then(release) }))
}

// /assets/* (хешированные, неизменные) и статика из предзагрузки: cache-first из кеша оболочки (в т.ч. предыдущего), промах — сеть
async function resource(e, kind) {
  const st = await loadState()
  if (!Core.shellActive(st, Date.now())) return fetch(e.request)
  const hit = await caches.match(e.request, kind === 'static' ? { cacheName: SHELL, ignoreSearch: true, ignoreVary: true } : { ignoreVary: true })
  let reload = false
  if (hit && kind === 'asset') {
    // Испорченный ответ в кеше (js как text/html и т. п.) не отдаём: стираем и идём в сеть мимо HTTP-кеша
    const v = Core.assetHit(new URL(e.request.url).pathname, { ok: hit.ok, redirected: hit.redirected, ct: hit.headers.get('content-type') || '' })
    if (v.use) return hit
    await dropBad(e.request).catch(() => {})
    reload = v.reload
  } else if (hit) return hit
  const res = await fetch(reload ? new Request(e.request, { cache: 'reload' }) : e.request)
  const ok = kind === 'asset' && Core.assetStorable(new URL(e.request.url).pathname, { ok: res.ok, redirected: res.redirected, ct: res.headers.get('content-type') || '' })
  if (ok && await markOf(SHELL)) {
    const copy = res.clone()
    const put = caches.open(SHELL).then(c => c.put(e.request, copy)).catch(() => {})
    try { e.waitUntil(put) } catch { /* событие уже завершено — запись всё равно идёт */ }
  }
  return res
}

// Удалить запись запроса из всех кешей оболочки (где нашлась)
async function dropBad(req) {
  const names = await shellNames()
  await Promise.all(names.map(n => caches.open(n).then(c => c.delete(req, { ignoreVary: true }))))
}
// drop-asset: стереть из всех кешей оболочки записи с путём, начинающимся на prefix; вернуть сколько
async function dropByPrefix(prefix) {
  let n = 0
  for (const name of await shellNames()) {
    const c = await caches.open(name)
    for (const r of await c.keys()) {
      if (Core.matchesDropPrefix(new URL(r.url).pathname, prefix) && await c.delete(r)) n++
    }
  }
  return n
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)
  if (url.pathname.startsWith('/lab/') || url.pathname.startsWith('/startlab/')) return // лаборатория запуска: ранний выход, без перехвата
  const kind = Core.route({ pathname: url.pathname, search: url.search, sameOrigin: url.origin === self.location.origin, method: e.request.method, mode: e.request.mode, cache: e.request.cache }, STATICS)
  if (kind === 'shell-nav' && ON) handleNav(e)
  else if (e.request.mode === 'navigate') e.respondWith(navigate(e.request))
  else if (ON && (kind === 'asset' || kind === 'static')) e.respondWith(resource(e, kind))
})

// ───── сообщения страниц ─────
// net-ok — офлайн-страница: сеть отвечает, на время перестаём торопить загрузку страницы; boot-ok — приложение смонтировалось (кеш оболочки не залип); shell-status — статус для
// админки/журнала; purge-shell — ленивый чанк не загрузился, сбросить кеш; shell-disable/shell-enable — кнопки админки
self.addEventListener('message', e => {
  const d = e.data || {}
  const reply = async make => {
    const msg = await make().catch(err => ({ type: 'error', error: String(err && err.message || err) }))
    try { (e.ports && e.ports[0] ? e.ports[0] : e.source).postMessage(msg) } catch { /* страницы уже нет */ }
  }
  if (d.type === 'net-ok') patientUntil = Date.now() + PATIENT_MS
  else if (!ON) { if (e.ports && e.ports[0]) e.waitUntil(reply(statusReply)) }
  else if (d.type === 'boot-ok') e.waitUntil(loadState().then(st => (Core.confirmBoot(st, d.buildId) ? saveState() : null)))
  else if (d.type === 'shell-status') e.waitUntil(reply(statusReply))
  else if (d.type === 'drop-asset') e.waitUntil(reply(async () => ({ type: 'drop-asset', dropped: await dropByPrefix(d.prefix) })))
  else if (d.type === 'purge-shell') {
    e.waitUntil(reply(async () => {
      const st = await loadState()
      if (!d.rebuild) Core.blockBuild(st, BUILD_ID, Date.now()) // rebuild: кнопка админки — кеш пересоберётся сам на следующем запуске
      await Promise.all([purgeShell(), saveState()])
      self.registration.update().catch(() => {}) // новая сборка (если есть) поставит свежий кеш
      return statusReply()
    }))
  } else if (d.type === 'shell-disable') {
    e.waitUntil(reply(async () => {
      const st = await loadState()
      Core.disableState(st, Date.now(), (+d.hours || 24) * 3600 * 1000, 'manual')
      await Promise.all([purgeShell(), saveState()])
      return statusReply()
    }))
  } else if (d.type === 'shell-enable') {
    e.waitUntil(reply(async () => {
      Core.enableState(await loadState())
      await saveState()
      await precacheShell()
      return statusReply()
    }))
  }
})

self.addEventListener('install', e => e.waitUntil((async () => {
  await cacheOffline()
  if (ON) {
    const st = await readState()
    const now = Date.now()
    if (!Core.isDisabled(st, now) && !Core.isBlocked(st, BUILD_ID, now)) {
      // не загрузилось — НОВЫЙ воркер не ставим, пока есть прежний кеш (атомарность); на чистом устройстве воркер важнее кеша
      try { await precacheShell() } catch (err) { if ((await shellNames()).some(n => n !== SHELL)) throw err }
    }
  }
  await self.skipWaiting()
})()))

self.addEventListener('activate', e => e.waitUntil((async () => {
  const keys = await caches.keys()
  await Promise.all(keys.filter(k => k.startsWith('offline-') && k !== OFFLINE_CACHE).map(k => caches.delete(k)))
  await cacheOffline()
  if (ON) await rotateShell().catch(() => {})
  // navigation preload: запрос страницы уходит параллельно подъёму воркера (быстрый путь, см. шапку)
  if (ON && self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {})
  await self.clients.claim()
  // Страницы с другим BUILD_ID (открытая старая версия) покажут плашку «Доступна новая версия»; тот же BUILD_ID страница игнорирует
  const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  list.forEach(c => c.postMessage({ type: 'new-version', buildId: BUILD_ID, version: APP_VER }))
})()))

// Пуш от сервера: payload — JSON { title, body, url }
self.addEventListener('push', e => {
  let data = {}
  try { data = e.data ? e.data.json() : {} } catch { /* нет payload — покажем дефолт */ }
  const title = data.title || 'HETA'
  e.waitUntil(self.registration.showNotification(title, {
    body: data.body || '',
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    data: { url: data.url || '/' },
  }))
})

// Тап по уведомлению: фокусируем открытое приложение или открываем новое окно
self.addEventListener('notificationclick', e => {
  e.notification.close()
  // ?from=push — метка для аналитики (push_open, analytics/track.js),
  // приложение считает её и сразу убирает из адреса
  const target = new URL(e.notification.data?.url || '/', self.location.origin)
  target.searchParams.set('from', 'push')
  const url = target.href
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      const open = list.find(c => 'focus' in c)
      if (open) { open.navigate(url); return open.focus() }
      return self.clients.openWindow(url)
    })
  )
})
