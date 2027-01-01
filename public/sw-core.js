/* Чистая логика service worker'а (push-sw.js): БЕЗ обращений к caches/fetch/self — поэтому тестируется vitest'ом через vm
   (src/shared/lib/swCore.test.js). UMD без модулей: в воркере подключается importScripts('/sw-core.js') и даёт self.PithySwCore.
   Что здесь решается: какой это запрос (route), отдавать ли оболочку из кеша (decideNav), «аварийный выход» ?nosw=1,
   флаг отключения кеша оболочки на время, защита «страница не загрузилась» (bootCheck/confirmBoot), ротация кешей
   (planRotation), валидность файла при предзагрузке (validPrecache), вид статуса для админки (statusView).
   Состояние (state) — обычный JSON, его хранит push-sw.js в Cache API; здесь функции только меняют/читают объект. */
/* global module */
(function (root, factory) {
  var api = factory()
  if (typeof module === 'object' && module && module.exports) module.exports = api
  else root.PithySwCore = api
})(typeof self !== 'undefined' ? self : this, function () {
  var SHELL_PREFIX = 'shell-'
  var STATE_CACHE = 'pithy-sw-state'
  var STATE_KEY = '/__pithy_sw_state'
  var MARK_KEY = '/__shell_ok' // последний файл кеша оболочки: есть метка = кеш полный (атомарность)
  var SHELL_KEY = '/' // ключ index.html в кеше оболочки (запрос с любым ?query находится через ignoreSearch)
  var SHELL_OK_HEADER = 'X-Pithy-Shell-Ok' // заголовок у '/' в кеше: кладётся ПОСЛЕДНИМ со своим BUILD_ID = кеш полный (быстрый путь без второго чтения)
  var DISABLE_MS = 24 * 3600 * 1000 // ?nosw=1 / кнопка «Выключить» / защита от залипания
  var BOOT_WAIT_MS = 10000 // страница из кеша должна сообщить boot-ok за это время
  var BOOT_FAILS = 2 // столько запусков подряд без boot-ok — кеш выключаем
  var BLOCK_MS = 30 * 60 * 1000 // после purge-shell тот же BUILD_ID заново не предзагружаем столько времени
  var MAX_SHELL_CACHES = 2 // текущий + предыдущий (открытая страница старой версии не теряет ленивые чанки)
  // true: при navigator.onLine === false страница всё равно идёт из кеша оболочки (если он есть). iOS на холодном старте может на миг
  // отдать onLine=false (и воркеру тоже) — с false здесь живая загрузка подменялась офлайн-страницей, которая тут же перезагружалась
  // (двойной старт = «моргание»). Без сети по-настоящему приложение само покажет экран «Связь пропала» (net-guard.js) — тот же вид
  var OFFLINE_SHELL = true

  // Кеш оболочки включён только в собранном воркере: плагин (tools/viteShellCache.js) подставляет BUILD_ID и список
  var configured = function (buildId, precache) {
    return typeof buildId === 'string' && buildId.length > 0 && !/^__.*__$/.test(buildId) && Array.isArray(precache) && precache.length > 0
  }
  var cacheName = function (buildId) { return SHELL_PREFIX + buildId }
  var isShellName = function (name) { return typeof name === 'string' && name.indexOf(SHELL_PREFIX) === 0 }
  var isNosw = function (search) { return /[?&]nosw=1(&|$)/.test(String(search || '')) }

  // r = { pathname, search, sameOrigin, method, mode, cache }; statics — Set путей предзагруженных НЕ-/assets файлов
  // 'lab' | 'skip' | 'shell-nav' (страница приложения) | 'nav' (прочая навигация) | 'asset' (/assets/*) | 'static' | 'other'
  function route(r, statics) {
    if (!r.sameOrigin || r.method !== 'GET') return r.mode === 'navigate' ? 'nav' : 'skip'
    if (String(r.pathname).indexOf('/lab/') === 0) return 'lab'
    if (r.mode === 'navigate') return r.pathname === '/' || r.pathname === '/index.html' ? 'shell-nav' : 'nav'
    if (r.cache === 'no-store') return 'other' // пинги net-guard и проверки версии (cache: 'no-store') идут ТОЛЬКО в сеть
    if (String(r.pathname).indexOf('/assets/') === 0) return 'asset'
    if (statics && statics.has && statics.has(r.pathname)) return 'static'
    return 'other'
  }

  // ───── состояние ─────
  function normState(o) {
    var s = o && typeof o === 'object' ? o : {}
    return {
      v: 1, disabledUntil: +s.disabledUntil || 0, why: s.why || '', pending: s.pending || null, fails: +s.fails || 0,
      blocked: s.blocked || '', blockedUntil: +s.blockedUntil || 0, nav: s.nav || null,
    }
  }
  var isDisabled = function (st, now) { return st.disabledUntil > 0 && now < st.disabledUntil }
  var isBlocked = function (st, buildId, now) { return st.blocked === buildId && now < st.blockedUntil }
  function disableState(st, now, ms, why) {
    st.disabledUntil = now + (ms || DISABLE_MS); st.why = why || 'manual'; st.pending = null; st.fails = 0
    return st
  }
  function enableState(st) {
    st.disabledUntil = 0; st.why = ''; st.pending = null; st.fails = 0; st.blocked = ''; st.blockedUntil = 0
    return st
  }
  function blockBuild(st, buildId, now) { st.blocked = buildId; st.blockedUntil = now + BLOCK_MS; return st }

  // Защита от залипания. Прошлый запуск отдан из кеша, а boot-ok так и не пришёл (прошло ≥ BOOT_WAIT_MS) — это неудача.
  // Меняет st.fails/st.pending; true — неудач подряд набралось BOOT_FAILS, кеш пора выключать
  function bootCheck(st, now) {
    var p = st.pending
    if (p && now - p.at >= BOOT_WAIT_MS) { st.fails += 1; st.pending = null }
    return st.fails >= BOOT_FAILS
  }
  // Страница смонтировалась и прислала boot-ok: запуск удался, счётчик неудач с нуля. true — состояние изменилось
  function confirmBoot(st, buildId) {
    if (!st.pending && !st.fails) return false
    if (st.pending && buildId && st.pending.build !== buildId) return false
    st.pending = null; st.fails = 0
    return true
  }

  // Решение по навигации на страницу приложения. Меняет st (bootCheck/срок отключения), остальное — в результате:
  // { mode: 'shell'|'legacy', why, disableFor?, purge?, ensure?, reenable? }
  function decideNav(c) {
    var st = c.state
    if (!c.configured) return { mode: 'legacy', why: 'unconfigured' }
    if (isNosw(c.search)) return { mode: 'legacy', why: 'nosw', disableFor: DISABLE_MS, purge: true }
    var reenable = st.disabledUntil > 0 && c.now >= st.disabledUntil // срок отключения вышел
    if (reenable) { st.disabledUntil = 0; st.why = ''; st.fails = 0; st.pending = null }
    if (isDisabled(st, c.now)) return { mode: 'legacy', why: 'disabled' }
    if (c.hasShell && bootCheck(st, c.now)) return { mode: 'legacy', why: 'boot', disableFor: DISABLE_MS, purge: true }
    if (c.online === false && !OFFLINE_SHELL) return { mode: 'legacy', why: 'offline', reenable: reenable }
    if (!c.hasShell) return { mode: 'legacy', why: 'nocache', reenable: reenable, ensure: c.online !== false && !isBlocked(st, c.buildId, c.now) }
    return { mode: 'shell', why: 'ok', reenable: reenable }
  }
  // БЫСТРЫЙ ПУТЬ навигации (холодный воркер iOS: каждое чтение Cache API на холодных кешах стоит ~10 мс, а страница должна
  // нарисоваться раньше, чем iOS снимет стартовую картинку): до ответа — ОДНО чтение '/', и оно годится, если несёт заголовок
  // полноты с BUILD_ID этого воркера. Состояние, защита boot-ok и сверка — уже после ответа (afterFastNav)
  var fastShellHit = function (okHeader, buildId) { return !!okHeader && !!buildId && okHeader === buildId }
  // Navigation preload: браузер шлёт запрос страницы сам, ещё до подъёма воркера, и берёт её из своего HTTP-кеша (vercel.json:
  // '/' max-age=86400) — без Cache API. Ответ годится, если это настоящая страница: 200, без редиректа, HTML
  var preloadUsable = function (r) { return !!r && r.ok === true && !r.redirected && /text\/html/i.test(r.ct || '') }
  // Страница ТОЙ ЖЕ сборки, что и воркер (в index.html стоит метка <meta name="pithy-build">). Страницу другой сборки из HTTP-кеша
  // браузера (он живёт сутки и обновляется отдельно от воркера) не отдаём: её чанков нет в кеше оболочки, а на сервере их уже
  // может не быть (404 → «Что-то со связью»), и номер версии скакал бы между запусками. Вместо неё — '/' из кеша оболочки
  var htmlOfBuild = function (html, buildId) { return typeof html === 'string' && !!buildId && html.indexOf(buildId) !== -1 }
  // Бухгалтерия после ответа из кеша быстрым путём. Меняет st; результат { why, disableFor?, purge? }:
  // срок отключения вышел — снимаем; кеш отдан при действующем отключении (гонка с purge) — стереть; два запуска без boot-ok —
  // отключить на DISABLE_MS и стереть (сработает со СЛЕДУЮЩЕГО запуска, а не с этого); иначе — ждём boot-ok этого запуска
  function afterFastNav(st, now, buildId) {
    if (st.disabledUntil > 0 && now >= st.disabledUntil) { st.disabledUntil = 0; st.why = ''; st.fails = 0; st.pending = null }
    if (isDisabled(st, now)) return { why: 'disabled', purge: true }
    if (bootCheck(st, now)) { disableState(st, now, DISABLE_MS, 'boot'); return { why: 'boot', disableFor: DISABLE_MS, purge: true } }
    st.pending = { build: buildId, at: now }
    return { why: 'ok' }
  }
  // Кеш оболочки сейчас можно использовать для /assets/* и статики
  var shellActive = function (st, now) { return !isDisabled(st, now) }

  // ───── кеши ─────
  // names — все имена кешей; stamps[name] — время метки полноты (число) или null (кеш неполный); own — кеш этого воркера.
  // Удаляем неполные и всё, что старше max полных кешей (свой, если полный, учитывается первым)
  function planRotation(names, own, stamps, max) {
    var shells = (names || []).filter(isShellName), keep = [], del = []
    var limit = max || MAX_SHELL_CACHES
    if (stamps[own]) keep.push(own)
    shells.filter(function (n) { return n !== own && stamps[n] }).sort(function (a, b) { return stamps[b] - stamps[a] })
      .forEach(function (n) { if (keep.length < limit) keep.push(n) })
    shells.forEach(function (n) { if (keep.indexOf(n) === -1) del.push(n) })
    return del
  }
  var fetchMode = function (url) { return String(url).indexOf('/assets/') === 0 ? 'default' : 'reload' } // хешированные — из HTTP-кеша, остальное — свежим
  // Хешированный файл сборки (/assets/*): имя = содержимое, поэтому при предзагрузке его можно взять из кеша прежней сборки
  // или из недокачанного кеша прошлой попытки, а не качать заново (обычная выкладка меняет несколько чанков из ~180)
  var isHashed = function (url) { return String(url).indexOf('/assets/') === 0 }
  // Ответ на предзагрузку годится, только если это настоящий файл: 200, без редиректа, а js/css — не HTML (rewrite на index.html)
  function validPrecache(url, res) {
    if (!res || !res.ok || res.redirected) return false
    return !(/\.(js|css|svg|png|webmanifest)$/.test(String(url)) && /text\/html/i.test(res.ct || ''))
  }

  // Попадание в кеше для /assets/*: годно ли оно. Негодное (js/css как text/html, не 200, редирект) удаляем из кеша и идём в сеть
  // в обход HTTP-кеша (cache: 'reload' для js/css-чанка). res = { ok, redirected, ct }; нет попадания (null) — обычный промах
  function assetHit(url, res) {
    if (!res) return { use: false, drop: false, reload: false }
    if (validPrecache(url, res)) return { use: true, drop: false, reload: false }
    return { use: false, drop: true, reload: /\.(js|css)$/.test(String(url)) }
  }
  // Ответ из сети кладём в кеш только годный
  var assetStorable = function (url, res) { return !!res && validPrecache(url, res) }
  // Сообщение drop-asset: путь запроса начинается с префикса (только /assets/...)
  var matchesDropPrefix = function (pathname, prefix) {
    return typeof prefix === 'string' && prefix.indexOf('/assets/') === 0 && String(pathname).indexOf(prefix) === 0
  }

  // Порядок предзагрузки: сначала точка входа и страница (при проблеме падаем быстро), потом остальное
  var precacheOrder = function (urls) {
    var rank = function (u) { return u === '/' ? 0 : /\/assets\/index-.*\.(js|css)$/.test(u) ? 1 : 2 }
    return urls.slice().sort(function (a, b) { return rank(a) - rank(b) })
  }

  // Что отдаём админке (Админ → «Старт» → «Быстрый старт») и журналу старта
  function statusView(c) {
    var st = c.state
    return {
      type: 'shell-status', configured: c.configured, build: c.build, version: c.version,
      enabled: c.configured && !isDisabled(st, c.now), disabledUntil: st.disabledUntil, why: st.why, fails: st.fails,
      pending: !!st.pending, own: !!c.own, caches: c.caches || [], nav: st.nav, blocked: isBlocked(st, c.build, c.now),
    }
  }

  return {
    SHELL_PREFIX: SHELL_PREFIX, STATE_CACHE: STATE_CACHE, STATE_KEY: STATE_KEY, MARK_KEY: MARK_KEY, SHELL_KEY: SHELL_KEY, SHELL_OK_HEADER: SHELL_OK_HEADER,
    DISABLE_MS: DISABLE_MS, BOOT_WAIT_MS: BOOT_WAIT_MS, BOOT_FAILS: BOOT_FAILS, BLOCK_MS: BLOCK_MS, MAX_SHELL_CACHES: MAX_SHELL_CACHES,
    OFFLINE_SHELL: OFFLINE_SHELL, configured: configured, cacheName: cacheName, isShellName: isShellName, isNosw: isNosw, route: route,
    normState: normState, isDisabled: isDisabled, isBlocked: isBlocked, disableState: disableState, enableState: enableState,
    blockBuild: blockBuild, bootCheck: bootCheck, confirmBoot: confirmBoot, decideNav: decideNav, fastShellHit: fastShellHit, preloadUsable: preloadUsable, htmlOfBuild: htmlOfBuild, isHashed: isHashed, afterFastNav: afterFastNav, shellActive: shellActive,
    planRotation: planRotation, fetchMode: fetchMode, validPrecache: validPrecache, assetHit: assetHit, assetStorable: assetStorable, matchesDropPrefix: matchesDropPrefix, precacheOrder: precacheOrder, statusView: statusView,
  }
})
