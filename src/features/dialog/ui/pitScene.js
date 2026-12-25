// Видео-кружок Пита в чате (вступление перед кафе): одиночная сцена v2 — Пит (скин kit) говорит короткие русские реплики; нода `scene` режима `circle` проигрывает её как обычный кружок урока
// (кадр головы, кольцо, рот по озвучке). Озвучка реплик — из dialog.voice (по тексту), с таймингами слов для рта. lines — [{ text, audio?, words? }] (после withVoice).
import { PIT } from '../../scene/v2/scenePit.js'
import { sceneAudioCache, prefetchAllowed } from '../../scene/v2/sceneAudioCache.js'
import { voiceEnvOf, requestVoiceEnv } from '../../../shared/lib/voiceEnv.js'

// Длина файла реплики (voice.duration, замер при озвучке) идёт в audioMeta.durationMs: без неё кольцо кружка оценивало реплику по концу последнего слова (хвост тишины файла не в счёт)
// или по числу букв, и на стыке реплик меняло темп (владелец 2026-12-24: «прогресс как будто останавливается, нужно строго по длине голосового»). hash — обязательное поле схемы сцены, сверки с текстом тут нет.
const NO_HASH = '0'.repeat(64)

/** Огибающая громкости файлов кружка — ЗАРАНЕЕ и вне очереди (voiceEnv.requestVoiceEnv, urgent), чтобы рот с первого запуска шёл по звуку, а не по таймингам слов (журнал iPhone 2026-12-25).
 *  Файл берётся из blob прогрева / кэша сцен, а пока их нет — по ссылке (если докачка разрешена). Склейка кружка (circleJoin.js) считает свою огибающую сама. → сколько расчётов заказано */
export function warmCircleEnv(lines, srcOf = null, { cache = sceneAudioCache, allowed = prefetchAllowed, envOf = voiceEnvOf, request = requestVoiceEnv, load = u => fetch(u).then(r => { if (!r.ok) throw new Error(`файл ${r.status}`); return r.arrayBuffer() }) } = {}) {
  let n = 0
  for (const l of lines) {
    const url = l?.audio
    if (!url || String(url).includes('#join-') || envOf(url)) continue
    const from = srcOf?.(url) ?? cache.resolve?.(url) ?? (allowed() ? url : null)
    if (!from) continue
    request([url, ...(from !== url ? [from] : [])], () => load(from), { urgent: true })
    n += 1
  }
  return n
}

/** Кружок появился, а его файлы ещё не прогреты (useVoiceWarm качает всю карту озвучки, очередь длинная): качаем их вне очереди в кэш сцен — к тапу реплика играет из памяти, а не по сети */
export function warmPitCircle(lines, srcOf = null, { cache = sceneAudioCache, allowed = prefetchAllowed } = {}) {
  warmCircleEnv(lines, srcOf, { cache, allowed })
  if (!allowed()) return 0
  return [...lines].reverse().filter(l => l.audio && !srcOf?.(l.audio) && cache.prefetch(l.audio)).length // с конца: prefetch ставит в голову очереди — первой скачается первая реплика
}

/** Данные ноды `scene` для SceneModule: { scene (снимок v2), mode: 'circle', start: 'manual' } — как кружок обычного урока: сам не играет, ждёт тапа (владелец 2026-12-23: «в чате финала ничего автоматически») */
export function pitCircleData(lines) {
  return {
    mode: 'circle', start: 'manual',
    scene: {
      version: 2, id: 'dlg-pit-circle', title: 'Пит', location: 'office',
      characters: { a: { ...PIT, palette: { ...PIT.palette }, voice: { ...PIT.voice }, skin: 'kit', pupilReaction: true, extraFace: true } },
      slots: {},
      timeline: lines.map(l => ({
        who: 'a', text: String(l.text ?? '').slice(0, 140), emotion: 'happy',
        ...(l.audio ? { audioUrl: l.audio } : {}), ...(l.audio && (l.words?.length || l.mouth?.length) ? { wordTimings: l.words?.length ? l.words : l.mouth } : {}), // mouth — тайминги реплик с «как сказать» (как в miaScene.js): по ним округлый рот
        ...(l.audio && l.duration > 0 ? { audioMeta: { hash: NO_HASH, durationMs: Math.round(l.duration * 1000) } } : {}), // длина файла из карты озвучки: кольцо кружка заранее знает весь хронометраж
      })),
      options: { bubbles: false, autoplay: false, loop: false, display: 'none' },
    },
  }
}
