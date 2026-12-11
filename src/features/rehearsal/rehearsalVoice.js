import { generateSpeech } from '../../shared/lib/ttsApi.js'
import { uploadToR2, deleteFromR2 } from '../../shared/lib/r2.js'
import { dropReplaced, usedUrls } from './voiceReplaced.js'
import { bestTake, pitVoice } from '../../shared/lib/tts/voiceTakes.js'
import { probeAudioDuration } from '../../shared/lib/audioUtils.js'
import { getCatLines, saveCatLines } from '../../shared/api/catLinesApi.js'
import { normalizeLines, linesToSave } from '../player/modules/rotate-phone/wordLaneCatLines.js'
import { REHEARSAL_LINES, lineVoiced } from './rehearsalLines.js'
import { voiceOf, loadMiaVoice } from '../pitrace/mia/miaVoice.js'
import { isMiaLine } from '../pitrace/mia/miaLines.js'
import { dictorText } from './tts/ttsText.js'
import { contextOf } from './tts/ttsContext.js'

// Озвучка реплик Пита-тренера из «Теста игры» и «Шлифовки репетиции» (Админ → «Голос»): те же настройки, что у CatLinesPanel в редакторе ноды (app_settings → rotate_cat_lines): ElevenLabs → R2 → запись в реплики.
// В ElevenLabs уходит НЕ чистый текст реплики, а «текст для диктора» со знаками препинания (tts/ttsText.js dictorText: своя правка → каталог → текст + точка) и, если включено, тексты соседних реплик по сценарию
// (tts/ttsContext.js: previous_text / next_text). В запись ложатся said — чистый текст (по нему сверяется «текст изменён») и saidTts — что реально ушло диктору (по нему — «текст диктора изменён, переозвучить»).
// Озвучиваются только реплики репетиции без озвучки (или с устаревшей: текст в коде поменялся, rehearsalLines.js isStaleLine) и без {word} в тексте (такую озвучить нельзя: Пит произносит само слово из библиотеки слов). Слова и куски — отдельно (voiceMissingTexts → generateWordAudio).

/** Реплики репетиции (или другой набор list — «Гонка с Питом»: RACE_LINES), которым не хватает озвучки: [{ id, text }] */
export const missingPitLines = (lines, list = REHEARSAL_LINES) => list.map(d => ({ id: d.id, text: (lines?.[d.id]?.custom && lines[d.id].text) || d.text })).filter(d => !d.text.includes('{') && !lineVoiced(d.id, lines?.[d.id])) // текст — из кода, а поправленный в админке (custom) — сохранённый

/** Сколько реплик репетиции уже озвучено и сколько озвучивается вообще → { done, total } */
export function pitVoiceCount(lines, list = REHEARSAL_LINES) {
  const voiced = list.filter(d => !d.text.includes('{'))
  return { done: voiced.filter(d => lineVoiced(d.id, lines?.[d.id])).length, total: voiced.length }
}

/**
 * Озвучить недостающие реплики и записать в настройки приложения; onStep(id) — какая озвучивается. → число озвученных. Зависимости подставляются в тестах.
 * Реплика не получилась (ElevenLabs, R2, нет прав админа) — то, что успело озвучиться до неё, всё равно записывается, а ошибка уходит наверх.
 */
export async function voiceMissingPitLines({ list = REHEARSAL_LINES, onStep = () => {}, speak = generateSpeech, upload = uploadToR2, probe = probeAudioDuration, load = () => getCatLines({ fresh: true }), save = saveCatLines, loadVoice = loadMiaVoice, context, remove = deleteFromR2 } = {}) {
  const lines = normalizeLines(await load())
  const todo = missingPitLines(lines, list)
  const before = todo.map(d => lines[d.id]?.url) // устаревшая озвучка (текст в коде поменялся) заменяется — её файл стираем после записи
  if (todo.some(d => isMiaLine(d.id))) await loadVoice() // голос Мии, выбранный в админке
  let done = 0
  try {
    for (const { id, text } of todo) {
      onStep(id)
      lines[id] = (await voiceOne(lines[id], text, { speak, upload, probe }, id, contextOf(id, lines, context))).line
      done++
    }
  } finally {
    if (done) { const saved = linesToSave(lines); await save(saved); await dropReplaced(before, usedUrls(saved), remove) }
  }
  return done
}

/** Одна реплика: ElevenLabs → R2 → длительность; said — какой (чистый) текст говорит файл, saidTts — что ушло диктору (со знаками); ctx — соседние реплики { previousText, nextText } или null */
async function voiceOne(line, text, { speak, upload, probe }, id, ctx = null) { // голос Мии (mia_*) — второй аккаунт ElevenLabs (pitrace/mia/miaVoice.js); у остальных — голос Пита с пресетом «спокойный учитель» (shared/lib/tts/voiceTakes.js)
  const mia = voiceOf(id), say = dictorText(id, line, text)
  const { file, wordTimings, qc } = await bestTake({ say, text, voice: mia ?? pitVoice(), ctx, who: mia ? 'mia' : 'pit', speak }) // несколько дублей с разными зёрнами → автопроверка → лучший
  const blob = URL.createObjectURL(file)
  const [url, duration] = await Promise.all([upload(file), probe(blob)]).finally(() => URL.revokeObjectURL(blob))
  return { line: { ...line, url, duration, words: wordTimings?.length ? wordTimings : null, said: text, saidTts: say }, qc }
}

/** Строка для админа о проверке дубля: пусто — всё хорошо */
export const qcNote = qc => (qc?.checked && qc.problems.length ? `проверка: ${qc.problems.join('; ')} (лучший из ${qc.takes})` : '')

/**
 * Переозвучить выбранные реплики (ids) их текущим текстом, даже если они уже озвучены (таблица «Озвучка Пита», admin/speech/useRaceVoiceTable.js). Реплики с {word} и неизвестные id пропускаются.
 * Ошибка одной реплики не останавливает остальные: → { done, failed: { id: текст ошибки }, weak: { id: что нашла автопроверка } }; удавшиеся записываются в настройки одним сохранением.
 */
export async function voicePitLines({ ids = [], onStep = () => {}, speak = generateSpeech, upload = uploadToR2, probe = probeAudioDuration, load = () => getCatLines({ fresh: true }), save = saveCatLines, loadVoice = loadMiaVoice, context, remove = deleteFromR2 } = {}) { // context: true / false — контекст соседних реплик (по умолчанию — выключатель админки, ttsContext.contextOn); fresh: перед озвучкой читаем настройки с сервера (кэш сессии мог устареть)
  const lines = normalizeLines(await load())
  if (ids.some(isMiaLine)) await loadVoice() // голос Мии, выбранный в админке
  const before = ids.map(id => lines[id]?.url) // прежние файлы: стираются после записи новых, если адрес сменился и на файл больше никто не ссылается (voiceReplaced.js)
  const failed = {}, weak = {} // weak — озвучено, но автопроверка нашла проблемы даже у лучшего дубля: послушать вручную
  let done = 0
  for (const id of ids) {
    const text = lines[id]?.text
    if (!text || text.includes('{')) continue
    onStep(id)
    try { const r = await voiceOne(lines[id], text, { speak, upload, probe }, id, contextOf(id, lines, context)); lines[id] = r.line; done++; if (qcNote(r.qc)) weak[id] = qcNote(r.qc) } catch (e) { failed[id] = e?.message || String(e) }
  }
  if (done) { const saved = linesToSave(lines); await save(saved); await dropReplaced(before, usedUrls(saved), remove) }
  return { done, failed, weak }
}

/** Озвучить куски и слова плана без озвучки в библиотеку слов (generateWordAudio: ElevenLabs → R2 → word_audio); onStep(key) — какой озвучивается. → { done, failed: { ключ: текст ошибки } } */
export async function voiceMissingTexts(rows, generate, onStep = () => {}) {
  const failed = {}
  let done = 0
  for (const r of rows.filter(x => x.key && !x.has)) {
    onStep(r.key)
    try { await generate(r.key, r.text); done++ } catch (e) { failed[r.key] = e?.message || String(e) }
  }
  return { done, failed }
}
