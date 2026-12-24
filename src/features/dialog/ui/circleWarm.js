import { clog } from './chatLog.js'
import { getSceneAudioElement, unlockSceneAudio } from '../../scene/v2/sceneAudioUnlock.js'
import { claimAudio, ownsAudio } from '../../scene/v2/audioLine.js'
import { sceneAudioCache } from '../../scene/v2/sceneAudioCache.js'

// Прогрев ПЕРВОЙ реплики кружка Пита на общем <audio> сцен В САМОМ ТАПЕ. Зачем: первый запуск файла на элементе на iPhone занимает до секунды (журнал v3.3.579: play() из
// таймера через 260 мс после тапа → «зазвучал через 988 мс»). Поэтому файл запускается без звука (muted) прямо в жесте (tapBefore / tapAfter вокруг обработчика кружка):
// холодный старт идёт с момента тапа. Режиссёр через ~0,3 с забирает элемент (audioLine: claimAudio), включает звук и играет тот же файл с начала — src не меняется,
// загрузка не обрывается (журнал v3.3.580, первый кружок: «зазвучал через 360 мс» вместо 988).
// ЛОВУШКА (журнал v3.3.580, последний кружок): если прогрев успел завершиться ДО режиссёра и элемент поставить на паузу в нуле, iPhone оставляет его «готовым» с duration = 0
// («paused=true rs=4 t=0 dur=0»), и следующий play() на том же src сразу отдаёт ended — первая реплика не звучит вовсе. Поэтому завершившийся прогрев элемент ОСВОБОЖДАЕТ:
// пауза, src снят, load() — режиссёр назначит src заново и загрузит файл обычным путём (после смены src ловушки нет: так играл первый кружок). Прогрева «до тапа» больше нет:
// он оставлял ту же ловушку и сбрасывал признак «звук сцен открыт». На случай, если реплика всё-таки сорвётся, у кружка включён перезапуск (SceneModule retryShortLine).
// srcOf — обёртка прогретой озвучки для SceneModule: пока прогрев ещё идёт, первая реплика получает ИМЕННО его адрес (blob прогрева и blob кэша подкачки — разные адреса
// одного файла; другой адрес = смена src = холодный старт заново). Занятый элемент (звучит другой кружок) не трогаем. Что сделано — строки circ журнала чата.
export function createCircleWarm({ url, srcOf = null, getEl = getSceneAudioElement, cache = sceneAudioCache, unlock = unlockSceneAudio, own = { claim: claimAudio, owns: ownsAudio }, log = clog, now = () => performance.now() }) {
  let pinned = null, flying = false, idleTap = false
  const held = () => flying && !!pinned && getEl()?.src === pinned
  const pick = () => (held() ? pinned : null) ?? srcOf?.(url) ?? cache.resolve(url) // тем же порядком, что у реплики (scenePlayLine): blob прогрева → кэш подкачки

  function warm(why) {
    const el = url ? getEl() : null
    if (!el) return 'нечего греть'
    if (held()) return 'уже идёт'
    const src = pick()
    if (!src) return 'файл не скачан'
    if (!el.paused && !String(el.src ?? '').startsWith('data:')) return 'элемент занят'
    const token = own.claim([el])
    const t0 = now()
    pinned = src; flying = true
    let p
    try { el.muted = true; if (el.src !== src) el.src = src; p = el.play() } catch (e) { flying = false; log('circ', `прогрев файла (${why}): бросил ${e?.name ?? e}`); return 'ошибка' }
    const done = (ok, e) => {
      flying = false
      const mine = own.owns(el, token)
      // Режиссёр ещё не пришёл: элемент освобождаем целиком (см. «ловушка» выше) — на паузе в нуле с тем же src его оставлять нельзя
      if (mine) { try { el.pause(); el.removeAttribute('src'); el.load() } catch { /* элемент недоступен */ } el.muted = false; pinned = null }
      log('circ', `прогрев файла (${why}): ${ok ? 'ok' : `ОТКАЗ ${e?.name ?? e}`} за ${Math.round(now() - t0)} мс, rs=${el.readyState ?? '?'} — ${mine ? 'режиссёра ещё нет: элемент освобождён, реплика загрузит файл заново' : 'элемент уже у реплики'}`)
    }
    if (p?.then) p.then(() => done(true), e => done(false, e)); else flying = false
    return 'запущен'
  }

  return {
    warm,
    srcOf: u => (u === url && held() ? pinned : srcOf?.(u) ?? null),
    /** Тап по кружку, ДО его обработчика. status — data-status кружка: греем только перед пуском с первой реплики (idle / ended) */
    tapBefore(status) {
      idleTap = status === 'idle' || status === 'ended'
      if (idleTap && url && pick()) unlock({ keepMain: true }) // файл есть: в этом тапе на элементе запустится он сам (tapAfter) — прогрев тишиной не нужен и перебил бы его src
    },
    /** Тот же тап, ПОСЛЕ обработчика кружка (жест ещё идёт): запуск файла без звука прямо в жесте */
    tapAfter() { if (idleTap) { idleTap = false; warm('в тапе') } },
  }
}
