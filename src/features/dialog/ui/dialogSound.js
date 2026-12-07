// Звук сцены финала «как в игре „Встряхни память“» (владелец 2026-12-07: «в оригинальном стенде идеальные настройки звука — перенести»).
// Что берём у игры (shared/lib/game*):
//  • МИКРОФОН — один поток на всю сцену, БЕЗ эхо- и шумоподавления (gameMic.js): с ними iPhone включает «режим звонка» для всего звука страницы
//    (тихо, хрипит), а раньше распознаватель открывал такой поток на каждую попытку. Плюс усиление микрофона игры (gameMicGain.js);
//  • АУДИОСЕССИЯ — тип ставится один раз в тапе по звонку и держится до конца сцены (gameMicSession.js), без переключений на каждой реплике;
//  • ГРОМКОСТЬ — голос Мии и Пита идёт через цепочку игры (audioLoudness.outputOf: срез низов, сжатие, усиление, ограничитель). Для этого у сцены
//    свой <audio>, подключённый к AudioContext игры; общий <audio> сцен уроков не трогаем. Темп и рот Мии работают как раньше (элемент тот же по сути).
// Всё включается в тапе по звонку (жест) и снимается при уходе со сцены. Любой сбой — тихий откат на прежний путь (общий <audio>, свой микрофон).
// Выключатели для сравнения на телефоне — ⚙ в столбике админа (DialogSettings).
import { gameAudioSession } from '../../../shared/lib/gameMicSession.js'
import { openGameMic, getGameMic, closeGameMic, shutGameMic } from '../../../shared/lib/gameMic.js'
import { readMicGain } from '../../../shared/lib/gameMicGain.js'
import { getGameCtx, unlockGameCtx } from '../../../shared/lib/gameAudioCtx.js'
import { outputOf } from '../../../shared/lib/audioLoudness.js'
import { setSceneAudioOverride } from '../../scene/v2/sceneAudioUnlock.js'
import { dlog } from './dialogLog.js'

export const SOUND_KEYS = { mic: 'pithy_dlg_game_mic_v1', loud: 'pithy_dlg_game_loud_v1' }
/** Включено по умолчанию; '0' — выключено админом */
export const soundOn = (name, store = globalThis.localStorage) => { try { return store?.getItem(SOUND_KEYS[name]) !== '0' } catch { return true } }
export const setSoundOn = (name, on, store = globalThis.localStorage) => { try { store?.setItem(SOUND_KEYS[name], on ? '1' : '0') } catch { /* нет хранилища */ } }

const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='

export function createDialogSound({ deps = { gameAudioSession, openGameMic, getGameMic, closeGameMic, shutGameMic, readMicGain, getGameCtx, unlockGameCtx, outputOf, setSceneAudioOverride }, doc = globalThis.document, isOn = soundOn, log = dlog } = {}) {
  let mic = false   // сессия и поток игры открыты этой сценой
  let voice = null  // { el, src, ctx } — свой <audio> сцены, подключённый к цепочке громкости

  function dropVoice(why) {
    if (!voice) return
    const v = voice
    voice = null
    deps.setSceneAudioOverride(null)
    try { v.el.pause() } catch { /* уже стоит */ }
    try { v.src.disconnect() } catch { /* уже отключён */ }
    try { v.el.remove() } catch { /* уже убран */ }
    log('sound', { loud: `выключено: ${why}` })
  }

  function routeVoice() {
    const ctx = deps.getGameCtx()
    const out = ctx ? deps.outputOf(ctx, { kind: 'финал' }) : null
    if (!ctx || !out || !doc || typeof ctx.createMediaElementSource !== 'function') { log('sound', { loud: 'нет Web Audio — голос по-старому' }); return }
    const el = doc.createElement('audio')
    el.setAttribute('playsinline', ''); el.preload = 'auto'; el.style.display = 'none'
    doc.body.appendChild(el)
    try {
      el.src = SILENCE
      el.play()?.then?.(() => el.pause(), () => dropVoice('элемент не открылся жестом')) // разблокировка в тапе, как у общего <audio> сцен
      const src = ctx.createMediaElementSource(el)
      src.connect(out)
      voice = { el, src, ctx }
      deps.setSceneAudioOverride(el)
      log('sound', { loud: 'голос через цепочку громкости игры', ctx: ctx.state })
    } catch (e) { try { el.remove() } catch { /* не добавлен */ } log('sound', { loud: `не подключилось: ${e?.message ?? e}` }) }
  }

  return {
    /** СИНХРОННО в тапе (звонок на стойке). warmed — вся озвучка уже лежит в blob: чужой адрес без CORS через Web Audio молчит, поэтому без прогрева громкость не трогаем */
    begin({ warmed = true } = {}) {
      if (isOn('mic') && !mic) {
        mic = true
        deps.gameAudioSession.begin() // тип сессии — до getUserMedia, в этом же тапе
        Promise.resolve(deps.openGameMic()).then(r => log('sound', { mic: r ?? 'unavailable', gain: deps.readMicGain() }), e => log('sound', { mic: `ошибка: ${e?.message ?? e}` }))
      }
      const unlocked = deps.unlockGameCtx()
      Promise.resolve(unlocked).then(st => log('sound', { ctx: st ?? 'нет' }))
      if (isOn('loud') && !voice) { if (warmed) routeVoice(); else log('sound', { loud: 'озвучка не прогрета — голос по-старому' }) }
    },
    /** Перед репликой: контекст игры не работает (фон, звонок, закрыт уборкой) — голос вернётся на общий <audio>, реплика не пропадёт */
    check() {
      if (!voice) return
      if (voice.ctx !== deps.getGameCtx() || voice.ctx.state === 'closed') { dropVoice('контекст игры заменён'); return }
      if (voice.ctx.state !== 'running') { const st = voice.ctx.state; try { voice.ctx.resume()?.catch?.(() => {}) } catch { /* не вышло */ } dropVoice(`контекст ${st}`) }
    },
    /** Уход со сцены: свой <audio> убран, дорожка микрофона выключена (поток один на сеанс страницы), тип сессии возвращён */
    end() {
      dropVoice('сцена закрыта')
      if (!mic) return
      mic = false
      try { deps.closeGameMic() } catch { /* уже закрыт */ }
      try { deps.gameAudioSession.end() } catch { /* сессии нет */ }
    },
    loud: () => !!voice,
    /** Для распознавателя (useSayPhrase → Vosk): готовый поток игры и усиление; нет потока — распознаватель откроет свой, как раньше */
    mic: {
      getStream: () => (mic ? deps.getGameMic() : null),
      getGain: () => deps.readMicGain(),
      release: why => { if (!mic) return; mic = false; log('sound', { mic: `закрыт: ${why}` }); try { deps.shutGameMic(why) } catch { /* уже закрыт */ } try { deps.gameAudioSession.end() } catch { /* сессии нет */ } },
    },
  }
}

/** Звук сцены финала: сцена на экране одна */
export const dialogSound = createDialogSound()
