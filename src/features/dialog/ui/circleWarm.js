import { clog } from './chatLog.js'
import { getSceneAudioElement, unlockSceneAudio } from '../../scene/v2/sceneAudioUnlock.js'
import { claimAudio, ownsAudio } from '../../scene/v2/audioLine.js'
import { sceneAudioCache } from '../../scene/v2/sceneAudioCache.js'

// Прогрев ПЕРВОЙ реплики кружка Пита на общем <audio> сцен (журнал владельца v3.3.579, iPhone: тап → play() через 260 мс → «зазвучал через 988 мс»; следующие реплики — ~290 мс).
// Долгим оказывается первый запуск файла на элементе: у звуков интерфейса в том же журнале то же самое — «готовность 0» → 650–1090 мс, «готовность 4» → 15–80 мс.
// Поэтому файл первой реплики запускается на элементе ЗАРАНЕЕ и без звука (muted), и сразу ставится на паузу в нуле; режиссёр потом зовёт play() на том же src —
// элемент уже с данными. Два момента:
//  · до тапа — когда кружок встал в ленту и ждёт (auto): тогда к тапу элемент готов; без жеста iPhone может отказать (NotAllowedError) — тогда остаётся второй;
//  · в самом тапе (tapBefore / tapAfter вокруг обработчика кружка): тот же muted-запуск внутри жеста — холодный старт идёт с момента тапа, а не с +260 мс,
//    и это вызов play() в жесте (разрешение элементу). Режиссёр через 260 мс включает звук и играет тот же файл с начала: src не меняется, загрузка не обрывается.
// Звука от прогрева нет (muted), сцену он не трогает: режиссёр забирает элемент (audioLine: claimAudio), и тогда прогрев его уже не ставит на паузу.
// srcOf — обёртка прогретой озвучки для SceneModule: пока элемент держит наш src, первая реплика получает ИМЕННО его (blob прогрева и blob кэша подкачки — разные адреса
// одного файла; другой адрес = смена src = холодный старт заново). Прогрев тишиной (unlockSceneAudio) в этом тапе пропускается (keepMain), когда файл есть: он заменил бы наш src.
// Занятый элемент (звучит другой кружок) не трогаем. Всё, что сделано, — строки circ журнала чата.
const RETRY_MS = 400, RETRIES = 30
const WAIT = new Set(['файл не скачан', 'элемент занят'])

export function createCircleWarm({ url, srcOf = null, getEl = getSceneAudioElement, cache = sceneAudioCache, unlock = unlockSceneAudio, own = { claim: claimAudio, owns: ownsAudio }, log = clog, timers = globalThis, now = () => performance.now() }) {
  let pinned = null, flying = false, tapped = false, timer = null, idleTap = false
  const held = () => !!pinned && getEl()?.src === pinned

  const pick = () => (held() ? pinned : null) ?? srcOf?.(url) ?? cache.resolve(url) // тем же порядком, что у реплики (scenePlayLine): blob прогрева → кэш подкачки

  function warm(why) {
    const el = url ? getEl() : null
    if (!el) return 'нечего греть'
    const src = pick()
    if (!src) return 'файл не скачан'
    const ours = flying && el.src === pinned
    if (!ours && !el.paused && !String(el.src ?? '').startsWith('data:')) return 'элемент занят'
    const token = own.claim([el])
    const t0 = now()
    pinned = src; flying = true
    let p
    try { el.muted = true; if (el.src !== src) el.src = src; p = el.play() } catch (e) { flying = false; log('circ', `прогрев файла (${why}): бросил ${e?.name ?? e}`); return 'ошибка' }
    const done = (ok, e) => {
      flying = false
      const mine = own.owns(el, token)
      if (mine) { try { el.pause(); el.currentTime = 0 } catch { /* до метаданных может бросить */ } el.muted = false }
      log('circ', `прогрев файла (${why}): ${ok ? 'ok' : `ОТКАЗ ${e?.name ?? e}`} за ${Math.round(now() - t0)} мс, rs=${el.readyState ?? '?'}${mine ? '' : ' — элемент уже у реплики'}`)
    }
    if (p?.then) p.then(() => done(true), e => done(false, e)); else flying = false
    return 'запущен'
  }

  return {
    warm,
    srcOf: u => (u === url && held() ? pinned : srcOf?.(u) ?? null),
    /** Кружок встал в ленту: греть, как только файл скачан и элемент свободен (до тапа); возвращает stop() */
    auto(delayMs = 0) {
      let n = 0
      const step = () => { timer = null; if (tapped) return; if (WAIT.has(warm('до тапа')) && ++n < RETRIES) timer = timers.setTimeout(step, RETRY_MS) }
      timer = timers.setTimeout(step, delayMs)
      return () => { if (timer != null) timers.clearTimeout(timer); timer = null }
    },
    /** Тап по кружку, ДО его обработчика. status — data-status кружка: греем только перед пуском с первой реплики (idle / ended) */
    tapBefore(status) {
      idleTap = status === 'idle' || status === 'ended'
      if (!idleTap) return
      tapped = true
      if (url && pick()) unlock({ keepMain: true }) // файл есть: в этом тапе на элементе запустится он сам (tapAfter) — прогрев тишиной не нужен и перебил бы его src
    },
    /** Тот же тап, ПОСЛЕ обработчика кружка (жест ещё идёт): запуск файла без звука прямо в жесте */
    tapAfter() { if (idleTap) { idleTap = false; warm('в тапе') } },
  }
}
