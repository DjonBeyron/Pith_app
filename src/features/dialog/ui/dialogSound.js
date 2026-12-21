// Звук сцены финала — тот же, что у актуальной игры «Встряхни память» (стенд _stand/race; владелец 2026-12-07: «возьми самую актуальную версию из стенда, там есть всё необходимое»).
// Берём у игры целиком, а не по частям:
//  • ЗАПУСК — её startGameAudio (wordLaneStart.js) в тапе по звонку: обновление аудиосессии после фона (renew), тип сессии, микрофон (один поток, без эхо- и шумоподавления),
//    AudioContext игры, ожидание «сессия улеглась» (settle), проверка, что контекст работает и вывод жив, слежение за фоном и прерываниями. Своих слов и реплик игры тут нет —
//    ей передаётся пустой набор озвучки. Мия выходит, когда запуск ответил (как попап игры «Готовлю звук…»), но не дольше READY_MAX_MS;
//  • ГОЛОСА — буферами Web Audio через цепочку громкости игры с нормализацией каждого файла и «окном речи» для микрофона (dialogBufferAudio.js). Замедленная речь
//    (темп Мии не 1×) — тем же буфером, растянутым без смены тона (voiceStretch.js); свой <audio> в той же цепочке остался запасным (буфер не декодировался);
//  • ВОЗВРАТ ИЗ ФОНА — её restartGameAudio на первом касании после возврата; КОНЕЦ — endGameAudio + закрытие микрофона.
// Любой сбой — откат на прежний путь (общий <audio> сцен, свой микрофон распознавателя). Выключатели для сравнения на телефоне — ⚙ в столбике админа (DialogSettings).
import { startGameAudio } from '../../player/modules/rotate-phone/wordLaneStart.js'
import { endGameAudio } from '../../player/modules/rotate-phone/useGameAudioModes.js'
import { restartGameAudio } from '../../../shared/lib/gameAudioRestart.js'
import { getGameMic, closeGameMic, shutGameMic, gameMicAlive, peekGameMic } from '../../../shared/lib/gameMic.js'
import { warmKeptCapture } from '../../../shared/lib/vosk/voskCapture.js'
import { readMicGain } from '../../../shared/lib/gameMicGain.js'
import { gameMicHold } from '../../../shared/lib/gameMicHold.js'
import { setGameMounted } from '../../../shared/lib/gameAudioLife.js'
import { getGameCtx, unlockGameCtx } from '../../../shared/lib/gameAudioCtx.js'
import { stopGameBuffers } from '../../../shared/lib/gameBufferPlay.js'
import { outputOf, cleanOutputOf, hushClean } from '../../../shared/lib/audioLoudness.js'
import { setSceneAudioOverride, getSceneAudioElement } from '../../scene/v2/sceneAudioUnlock.js'
import { createBufferAudio, loadVoiceBuffer, voiceBuffer, slowVoiceBuffer, dropVoiceBuffers, setVoiceClean, FIRST_FREE } from './dialogBufferAudio.js'
import { dlog } from './dialogLog.js'

export const SOUND_KEYS = { mic: 'pithy_dlg_game_mic_v1', loud: 'pithy_dlg_game_loud_v1', clean: 'pithy_dlg_voice_clean_v1' } // clean — голоса без обработки игры (владелец 2026-12-17: в репетиции звучали «пережатыми»)
/** Включено по умолчанию; '0' — выключено админом */
export const soundOn = (name, store = globalThis.localStorage) => { try { return store?.getItem(SOUND_KEYS[name]) !== '0' } catch { return true } }
export const setSoundOn = (name, on, store = globalThis.localStorage) => { try { store?.setItem(SOUND_KEYS[name], on ? '1' : '0') } catch { /* нет хранилища */ } }
export const BUFFER_WAIT_MS = 1500 // реплика ждёт декодирование своего файла не дольше
export const READY_MAX_MS = 6000 // Мия ждёт запуск звука не дольше (диалог доступа к микрофону может висеть сколько угодно)

const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='
const NO_WORDS = { cfg: { chunks: [], confusers: [], plan: {} }, audioSrc: null, lines: null } // своей озвучки игры у сцены нет
const quiet = { wake: () => { unlockGameCtx(); return Promise.resolve() }, rewake: () => { unlockGameCtx() }, prefetch: () => {}, gate: async () => ({ by: 'all', ok: 0, total: 0, firstN: 0, ms: 0 }) }
const gameStart = (opts = {}, deps = {}) => startGameAudio({ ...NO_WORDS, mic: true, ...opts }, { ...quiet, ...deps })
const GAME = {
  start: gameStart, restart: why => restartGameAudio({ voice: true, why, start: d => gameStart({}, d) }),
  end: () => { endGameAudio(); closeGameMic() }, shut: why => { endGameAudio(); shutGameMic(why) }, shutMic: shutGameMic, micAlive: gameMicAlive,
  warmCapture: onFlow => warmKeptCapture(globalThis.AudioContext || globalThis.webkitAudioContext, peekGameMic(), { onFlow }), // прогрев захвата к первому ходу (voskCapture.js)
  getGameMic, readMicGain, getGameCtx, unlockGameCtx, outputOf, cleanOutputOf, hushClean, sceneEl: getSceneAudioElement, setVoiceClean, setSceneAudioOverride, setGameMounted, stopGameBuffers, holdReset: () => gameMicHold.reset(),
  loadBuffer: loadVoiceBuffer, bufferOf: voiceBuffer, slowOf: slowVoiceBuffer, dropBuffers: dropVoiceBuffers, bufferAudio: createBufferAudio,
}

export function createDialogSound({ deps = GAME, doc = globalThis.document, isOn = soundOn, log = dlog, setTimer = setTimeout } = {}) {
  let mic = false     // звук игры запущен этой сценой (сессия, поток микрофона)
  let began = false   // сцена запускала звук игры: после окна комментария его перезапускаем, даже если распознаватель успел «отпустить» микрофон (mic.release)
  let loud = false    // голоса идут через цепочку громкости игры
  let routed = null   // { el, src, ctx } — свой <audio> для замедленной речи
  let fake = null     // «<audio>» поверх буферов игры
  let stale = false   // страница уходила в фон: первое касание перезапустит звук
  let busy = null     // идущий запуск / перезапуск (распознаватель ждёт его поток)
  let offVis = null
  let hushed = false  // открыто окно комментария к логам: голоса финала молчат
  const staleSubs = new Set() // экран финала: «вернулись из фона — коснись, чтобы продолжить»
  let reviving = false // касание после фона уже перезапускает звук
  let unwarm = null   // идёт прогрев захвата микрофона (первый ход)
  let waiters = []    // реплики репетиции ждут перезапуска звука после фона (ready)
  const setStale = on => { stale = on; for (const cb of staleSubs) { try { cb(on) } catch { /* подписчик не мешает звуку */ } } if (!on) { const w = waiters; waiters = []; w.forEach(r => r()) } }
  function hush(on) { // окно комментария отпускает микрофон и ставит сессию 'auto' — iPhone делает вывод громким; пока окно открыто, голоса финала заглушены (журнал владельца 2026-12-18: «Пит становится очень громким»)
    hushed = !!on
    try { deps.hushClean?.(deps.getGameCtx(), hushed) } catch { /* нет контекста */ }
    for (const el of [routed?.el, (() => { try { return deps.sceneEl?.() } catch { return null } })()]) { try { if (el) el.muted = hushed } catch { /* элемента нет */ } }
    log('sound', { hush: hushed ? 'голоса заглушены: окно комментария' : 'голоса возвращены' })
  }

  function dropRouted(why) {
    if (!routed) return
    const v = routed
    routed = null
    try { v.el.pause() } catch { /* уже стоит */ }
    try { v.src.disconnect() } catch { /* уже отключён */ }
    try { v.el.remove() } catch { /* уже убран */ }
    log('sound', { slow: `свой <audio> выключен: ${why}` })
  }
  function route() { // свой <audio> → цепочка громкости (в жесте: элемент открывается тишиной)
    const ctx = deps.getGameCtx()
    const out = ctx ? (isOn('clean') && deps.cleanOutputOf ? deps.cleanOutputOf(ctx) : deps.outputOf(ctx, { kind: 'финал' })) : null
    if (!ctx || !out || !doc || typeof ctx.createMediaElementSource !== 'function') return
    const el = doc.createElement('audio')
    el.setAttribute('playsinline', ''); el.preload = 'auto'; el.style.display = 'none'
    doc.body.appendChild(el)
    try {
      const src = ctx.createMediaElementSource(el)
      src.connect(out)
      const v = { el, src, ctx, used: false }
      routed = v
      el.src = SILENCE
      // открытие тишиной не трогает элемент, который уже отдан реплике: на медленном телефоне ответ play() приходил ПОСЛЕ старта Мии и ставил её на паузу / убирал элемент — «Мия молчит» (v3.3.474)
      el.play()?.then?.(() => { if (!v.used) el.pause() }, () => { if (!v.used && routed === v) dropRouted('элемент не открылся жестом') })
    } catch (e) { try { el.remove() } catch { /* не добавлен */ } log('sound', { slow: `не подключился: ${e?.message ?? e}` }) }
  }
  const settle = (p, what) => { const run = Promise.resolve(p).then(r => { log('sound', { [what]: r?.mic ?? r?.ok ?? 'готово', needsTap: !!r?.needsTap }); return r }, e => { log('sound', { [what]: `ошибка: ${e?.message ?? e}` }); return null }).finally(() => { if (busy === run) busy = null }); busy = run; return run }

  return {
    /** Сцена открылась (жест не нужен): прогретая озвучка декодируется в буферы игры по одному файлу, чтобы не занимать кадры */
    warm(srcs = []) { deps.setVoiceClean?.(isOn('clean')); if (isOn('loud')) srcs.reduce((p, s) => p.then(() => deps.loadBuffer(s)), Promise.resolve()).then(() => log('sound', { buffers: srcs.filter(s => deps.bufferOf(s)).length, of: srcs.length })) },
    /** СИНХРОННО в тапе (звонок на стойке). srcs — адреса прогретой озвучки (blob): декодируются в буферы игры. → промис «звук готов» (не дольше READY_MAX_MS) */
    begin({ srcs = [] } = {}) {
      let run = null
      deps.setVoiceClean?.(isOn('clean'))
      const fresh = isOn('mic') && !mic // звук игры запускается заново: первая реплика без окна речи, захват греется заранее (владелец 2026-12-21: первое «Hi» не слышно)
      if (fresh) { mic = true; began = true; deps.setGameMounted(true); run = settle(deps.start(), 'start'); run.then(r => { if (!mic || r?.mic !== 'granted' || !deps.warmCapture) return; try { unwarm?.(); unwarm = deps.warmCapture(ms => log('mic', { warm: ms })) } catch { /* без прогрева — как раньше */ } }) } else deps.unlockGameCtx()
      if (isOn('loud') && !loud) { loud = true; fake = deps.bufferAudio(fresh ? { freeFirst: FIRST_FREE } : undefined); srcs.reduce((p, s) => p.then(() => deps.loadBuffer(s)), Promise.resolve()); route(); // по одному, как при открытии сцены: сотня декодирований разом в тапе по звонку давала замирание 0,57 с (журнал lag) и рвала звук звонка; // loadBuffer — один раз на адрес: что уже декодировано при открытии сцены, не повторяется
        log('sound', { loud: 'голоса буферами игры', chain: isOn('clean') ? 'чистая (без обработки игры)' : 'цепочка громкости игры', files: srcs.length, slow: routed ? 'свой <audio> в цепочке' : 'общий <audio>' }) }
      if ((mic || loud) && !offVis && doc?.addEventListener) {
        const onVis = () => { if (doc.visibilityState === 'hidden') { setStale(true); try { fake?.pause() } catch { /* уже стоит */ } } }
        doc.addEventListener('visibilitychange', onVis)
        offVis = () => doc.removeEventListener('visibilitychange', onVis)
      }
      return run ? Promise.race([run, new Promise(r => setTimer(r, READY_MAX_MS))]) : Promise.resolve(null)
    },
    /** Касание в сцене (жест): страница возвращалась из фона — звук игры перезапускается, как её «Продолжить» */
    gesture() {
      if (!stale) return
      stale = false; reviving = true // повторное касание второй перезапуск не начинает
      const done = () => { reviving = false; setStale(false) }
      if (mic) settle(deps.restart('возврат в сцену финала'), 'restart').then(done, done); else { deps.unlockGameCtx(); done() }
    },
    /** Страница уходила в фон, и звук ещё не перезапущен касанием (журнал владельца 2026-12-20: «после сворачивания Пит очень громкий» — репетиция продолжала говорить на сброшенной iPhone аудиосессии).
     *  Как пауза «Встряхни память»: после возврата ничего не звучит, пока касание («Продолжить») не перезапустит звук игры. onStale(cb) → отписка; ready() — промис «можно говорить» */
    onStale(cb) { staleSubs.add(cb); return () => staleSubs.delete(cb) },
    ready: () => (staleSubs.size && (stale || reviving) ? new Promise(r => waiters.push(r)) : Promise.resolve()),
    /** Окно комментария к логам закрыто (в тапе): оно отпускало микрофон игры и меняло тип аудиосессии ради диктовки iPhone — звук игры перезапускается, как её «Продолжить»
     *  (журнал владельца 2026-12-10: после диктовки Мия говорила громче, а микрофон не слышал) */
    hush,
    reopen(why = 'комментарий к логам') { setStale(false); if (began && !mic) { mic = true; deps.setGameMounted(true) } // журнал владельца 2026-12-17: после диктовки звук сцены пропал — пока окно было открыто, распознаватель отпустил микрофон игры, и перезапуск не шёл
      const back = () => { if (hushed) hush(false) } // голоса возвращаются уже в игровом режиме звука
      if (mic) settle(deps.restart(why), 'restart').then(back, back); else { deps.unlockGameCtx(); back() } },
    /** Перед репликой: чем она прозвучит. src — адрес файла (blob прогрева), rate — темп. Буфер игры → свой <audio> в цепочке → общий <audio> сцен */
    prepare(src, rate = 1) {
      if (!loud) return 'audio'
      const ctx = deps.getGameCtx(), on = ctx?.state === 'running'
      if (routed && (routed.ctx !== ctx || !on)) dropRouted(on ? 'контекст игры заменён' : `контекст ${ctx?.state ?? 'нет'}`)
      if (src && !deps.bufferOf(src)) deps.loadBuffer(src) // к следующему разу
      const way = on && src && deps.bufferOf(src) && (rate === 1 || deps.slowOf?.(src, rate)) ? 'buffer' : routed && String(src ?? '').startsWith('blob:') ? 'slow' : 'audio' // чужой адрес без CORS через Web Audio молчит
      if (way !== 'buffer') { try { fake?.pause() } catch { /* уже стоит */ } } // прежний голос (подсказка Пита буфером) не звучит поверх
      if (way === 'slow') routed.used = true
      deps.setSceneAudioOverride(way === 'buffer' ? fake : way === 'slow' ? routed.el : null)
      log('sound', { voice: way === 'buffer' ? 'буфер игры' : way === 'slow' ? 'свой <audio> в цепочке' : 'общий <audio>', ctx: ctx?.state ?? 'нет', rate })
      return way
    },
    /** Перед репликой на обычном темпе: её буфер мог ещё не декодироваться (файлов десятки, телефон слабый) — ждём его не дольше ms, чтобы голос шёл буфером игры, а не запасным путём */
    wait(src, rate = 1, ms = BUFFER_WAIT_MS) {
      const slow = () => { if (rate !== 1 && src && deps.bufferOf(src)) { try { deps.slowOf?.(src, rate) } catch { /* растянуть не вышло — запасной путь */ } } } // замедленная реплика тоже идёт буфером: растягиваем его здесь, до старта
      if (!loud || !src || deps.bufferOf(src)) { if (loud) slow(); return Promise.resolve() }
      return Promise.race([Promise.resolve(deps.loadBuffer(src)).catch(() => null), new Promise(r => setTimer(r, ms))]).then(slow)
    },
    /** Уход со сцены: голоса замолкают, звук игры закрыт её же порядком (окна речи, тип сессии, прогрев), дорожка микрофона выключена */
    end(why = '') { // why — вернулись в ЧАТ: микрофон там не нужен, поток закрывается по-настоящему (владелец 2026-12-21: «в чате горит микрофон»), а не «жив, выключен», как между играми
      offVis?.(); offVis = null; setStale(false); began = false
      try { unwarm?.() } catch { /* прогрев уже снят */ } unwarm = null
      if (hushed) hush(false)
      deps.setSceneAudioOverride(null)
      try { fake?.pause() } catch { /* уже стоит */ }
      fake = null; dropRouted('сцена закрыта')
      if (loud) { loud = false; try { deps.stopGameBuffers() } catch { /* нечего */ } deps.dropBuffers() }
      if (!mic) { if (why && deps.micAlive?.()) try { log('sound', { mic: `поток прошлой игры закрыт: ${why}` }); deps.shutMic(why) } catch { /* потока нет */ } return }
      mic = false
      try { if (why) deps.shut(why); else deps.end() } catch { /* уже закрыт */ }
      deps.setGameMounted(false)
    },
    way: () => (loud ? 'game' : 'audio'),
    /** Для распознавателя (useSayPhrase → Vosk): поток игры и усиление; идёт запуск — ждём его; нет потока — распознаватель откроет свой, как раньше */
    mic: {
      getStream: () => { if (!mic) return null; try { deps.holdReset() } catch { /* окон нет */ } return busy ? busy.then(() => (mic ? deps.getGameMic() : null)) : deps.getGameMic() },
      getGain: () => deps.readMicGain(),
      release: why => { if (!mic) return; mic = false; log('sound', { mic: `закрыт: ${why}` }); try { deps.shut(why) } catch { /* уже закрыт */ } deps.setGameMounted(false) },
    },
  }
}

/** Звук сцены финала: сцена на экране одна */
export const dialogSound = createDialogSound()
