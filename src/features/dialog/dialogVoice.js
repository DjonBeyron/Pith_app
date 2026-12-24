// Озвучка финала-диалога через ElevenLabs: реплики Мии — голосом Мии (второй аккаунт, как в игре «Встряхнём память»: pitrace/mia/miaVoice.js, голос выбирается
// в админке «Голос Мии»), чат Пита (кружок, голосовые) — голосом Пита (основной аккаунт). Файл → R2 → длительность; в карту кладётся
// { url, duration, words (тайминги слов для рта), text, who } по ключу — тексту реплики без регистра и лишних пробелов (voiceKey). Карта лежит в диалоге:
// dialog.voice — едет вместе с уроком (script.pitDialog), экран берёт аудио по тексту реплики (audioOf), так что реплики режиссёра, которых нет в JSON
// (реплики по умолчанию), озвучиваются тем же путём. В озвучку идёт ТОЛЬКО то, что говорят вслух: «___» убирается.
import { linesOf } from './engine/dialogLines.js'
import { SIDE_REACT, FALLBACK_LINES } from './engine/dialogDirector.js'
import { timingsFromTts } from '../scene/v2/sceneVoice.js'
import { miaVoice } from '../pitrace/mia/miaVoice.js'
import { chatVoiceLines } from './ui/dialogChatText.js'
import { circleText } from './circleText.js'
import { voiceKey, spokenText } from './dialogVoiceKey.js'
import { lessonVoiceLines } from './lesson/lessonScript.js'

export { voiceKey, spokenText }

const MIA_FIELDS = ['ask', 'rephrase', 'reprompt', 'choices', 'giveUp', 'pick']
const INTENT_FIELDS = ['react', 'recast', 'nearRecast', 'nearPrompt', 'confirm']

/** Все реплики, которые диалог может сказать вслух: [{ key, text, who: 'mia' | 'pit' }], без повторов */
export function collectVoiceLines(dialog) {
  const out = new Map()
  const add = (text, who) => { const t = spokenText(text); const key = voiceKey(t); if (t && !out.has(key)) out.set(key, { key, text: t, who }) }
  const addAll = (list, who) => linesOf(list).forEach(l => add(l.text, who))
  for (const turn of [...(dialog?.turns ?? []), ...(dialog?.revisit?.turns ?? [])]) { // и реплики второго визита (dialog.revisit): озвучка одна на диалог
    MIA_FIELDS.forEach(f => addAll(turn[f], 'mia'))
    for (const it of turn.intents ?? []) INTENT_FIELDS.forEach(f => addAll(it[f], 'mia'))
  }
  Object.values(dialog?.side ?? {}).forEach(v => addAll(v, 'mia'))
  Object.values(SIDE_REACT).forEach(t => add(t, 'mia'))
  Object.values(FALLBACK_LINES).forEach(t => add(t, 'mia'))
  for (const m of dialog?.revisit?.intro ?? []) { if (m?.kind === 'circle') add(circleText(m.lines), 'pit'); else if (m?.kind === 'voice') add(m.text, 'pit') } // чат перед вторым визитом
  chatVoiceLines(dialog).forEach(t => add(t, 'pit')) // чат до и после сцены: кружок Пита, голосовые, голосовое заключение
  lessonVoiceLines(dialog).forEach(l => { if (!out.has(l.key)) out.set(l.key, l) }) // «урок с Питом» перед кафе: свои ключи (lessonKey) — английские фразы кафе там говорит Пит
  return [...out.values()]
}

/** Сводка: сколько реплик озвучено и сколько символов осталось озвучить → { mia: {done,total}, pit: {done,total}, chars } */
export function voiceStats(dialog, voice = {}) {
  const lines = collectVoiceLines(dialog)
  const stat = who => { const l = lines.filter(x => x.who === who); return { done: l.filter(x => voice[x.key]?.url).length, total: l.length } }
  return { mia: stat('mia'), pit: stat('pit'), chars: lines.filter(x => !voice[x.key]?.url).reduce((n, x) => n + x.text.length, 0) }
}

/** Чем озвучено уже готовое: { eleven, qwen, moss, old } — old: записи без поля by (озвучены раньше) */
export function voiceBySummary(dialog, voice = {}) {
  const out = { eleven: 0, qwen: 0, moss: 0, old: 0 }
  for (const l of collectVoiceLines(dialog)) { const v = voice[l.key]; if (!v?.url) continue; out[v.by in out && v.by !== 'old' ? v.by : 'old']++ }
  return out
}

/** Реплика с озвучкой из карты: { ...line, audio, words, duration } (нет озвучки — как была) */
export function withVoice(line, voice) {
  const hit = line ? voice?.[voiceKey(line.text)] : null
  return hit?.url ? { ...line, audio: hit.url, ...(hit.words?.length ? { words: hit.words } : {}), ...(hit.mouth?.length ? { mouth: hit.mouth } : {}), ...(hit.exact ? { exact: true } : {}), ...(hit.duration ? { duration: hit.duration } : {}) } : line
}

/**
 * Реплики кружка для сцены. Есть файл цельного текста (circleText) — одна реплика с ним. Переходный путь до переозвучки: цельного нет — прежние реплики по отдельности,
 * каждая со своим старым файлом (их склеивает ui/circleJoin.js); нет ничего — те же реплики без звука.
 */
export function circleVoiceLines(lines, voice) {
  const whole = withVoice({ text: circleText(lines) }, voice)
  return whole?.audio ? [whole] : (lines ?? []).map(text => withVoice({ text }, voice))
}

/** Голос Мии: настройки игры + выбранный в админке голос (если выбран); иначе голос из секрета аккаунта Мии */
export const miaVoiceSpec = () => miaVoice() // тот же голос и та же манера, что у Мии в игре (pitrace/mia/miaVoice.js)

/**
 * Озвучить недостающие реплики (нет url в карте). Последовательно; ошибка одной реплики не останавливает остальные.
 * speak(text, voice) → { file, wordTimings }; upload(file) → url; probe(blobUrl) → секунды; onStep(text) — какая озвучивается; onSave(map) — записать карту после каждой удачной
 * (чтобы сбой на середине не терял уже озвученное): onSave(карта, replaced) — replaced = адреса прежних файлов переозвученных реплик за весь прогон (в «корзину» на удаление).
 * by — чем озвучено ('eleven' | 'qwen' | 'moss'), пишется в запись карты. → { voice: новая карта, done, failed: { key: сообщение }, replaced: [url, …] }
 */
export async function voiceDialog({ dialog, voice = {}, speak, upload, probe, onStep = () => {}, onSave = null, only = null, force = false, keys = null, by = null }) { // force — переозвучить и уже озвученное (заменить); keys — только эти реплики
  const map = { ...voice }
  const failed = {}
  const replaced = []
  let done = 0
  const todo = collectVoiceLines(dialog).filter(l => (force || !map[l.key]?.url) && (!only || only === l.who) && (!keys || keys.includes(l.key)))
  let at = 0
  for (const { key, text, who } of todo) {
    onStep(text, at++, todo.length) // (текст, сколько реплик уже пройдено, сколько всего) — для честной полосы прогресса
    try {
      const say = sayOf(map, key) // «как сказать»: свой текст для диктора (ударение, произношение) — на экране реплика остаётся прежней
      const { file, wordTimings, exact } = who === 'mia' ? await speak(say || text, miaVoiceSpec()) : await speak(say || text)
      const blob = URL.createObjectURL(file)
      const [url, duration] = await Promise.all([upload(file), probe(blob)]).finally(() => URL.revokeObjectURL(blob))
      const prev = map[key]?.url
      const timed = timingsFromTts(wordTimings, duration)
      map[key] = { url, duration: Math.round(duration * 100) / 100, words: say ? [] : timed, text, who, ...(say ? { say, mouth: timed } : {}), ...(exact && timed.length ? { exact: true } : {}), ...(by ? { by } : {}) } // со своим текстом слова не совпадут с показанными: в words не берём (расшифровка чата), а рот и печать облачка идут по mouth
      if (prev && prev !== url && !replaced.includes(prev)) replaced.push(prev)
      done++
      await onSave?.({ ...map }, [...replaced]) // КОПИЯ: карта дополняется на месте, а экран кладёт её в состояние — тот же объект React считает «ничего не изменилось», и счётчик озвученного застывал после первой реплики (владелец 2026-12-10: «озвучивает не все»)
    } catch (e) { failed[key] = e?.message || String(e) }
  }
  return { voice: { ...map }, done, failed, replaced }
}

/** «Как сказать» реплики (свой текст для диктора) или '' */
export const sayOf = (voice, key) => (typeof voice?.[key]?.say === 'string' ? voice[key].say.trim() : '')
/** Записать / убрать «как сказать» у реплики → новая карта (озвучка реплики остаётся, пока её не переозвучат) */
export function withSay(voice, key, say) {
  const { say: _old, ...rest } = voice?.[key] ?? {}
  const text = String(say ?? '').trim()
  return { ...voice, [key]: text ? { ...rest, say: text } : rest }
}
