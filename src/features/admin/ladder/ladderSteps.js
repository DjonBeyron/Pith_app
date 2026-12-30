// «Три шага» первой игры — что сейчас сделано (подача, без логики лесенки: годность слов и запрет сохранения по-прежнему
// считает ladderForm.checkRows). Чистая функция: её читают ladderHead.js (строка состояния) и LadderHead.jsx (строка шагов).
//  ① Слова — их 6–12;  ② Озвучка — у каждого слова две записи голосом Пита (слово и перевод);  ③ Сохранить.
import { LADDER_MIN, LADDER_MAX } from './ladderForm.js'
import { ownVoice } from './ladderOwn.js'

/** Озвучено ли слово целиком (слово и перевод): у своего — по его записям, у слова из фраз — по библиотеке */
export function rowVoice(row, lib) {
  const v = row.voice ?? ownVoice(row, lib)
  return { word: v.word.url, ru: v.ru.url, both: !!v.word.url && !!v.ru.url }
}
/** Слову не хватает только озвучки, и её можно сделать кнопкой (своё слово) — это не «плохое слово», а несделанный шаг 2 */
export const needsVoiceOnly = (row, lib) => !!row.own && !!row.why && !rowVoice(row, lib).both && /озвуч/.test(row.why)

/** Причина сбоя озвучки простыми словами (без служебной пометки вида «[generateSpeech]») */
export const voiceErr = text => (/закончились кредиты/.test(text ?? '') ? 'Закончились кредиты ElevenLabs. Пополни их или согласись занять у Мии — и нажми ещё раз.' : String(text ?? '').replace(/^\[[^\]]*\]\s*/, ''))

const plural = (n, one, few, many) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many)
export const wordsText = n => `${n} ${plural(n, 'слово', 'слова', 'слов')}`

/**
 * @param {{ view: object[], check: { count, block, warnings }, voice: { lib, busy, progress, errors }, dirty: boolean, hasSaved: boolean }} f
 * → { current: 1 | 2 | 3 | 0 (всё сделано), words, sound, save }
 */
export function ladderSteps({ view, check, voice, dirty, hasSaved }) {
  const count = check.count, lib = voice.lib
  const wordsOk = count >= LADDER_MIN && count <= LADDER_MAX
  const words = {
    ok: wordsOk, count, status: `${count} из ${LADDER_MIN}–${LADDER_MAX}`, notes: check.warnings,
    hint: wordsOk ? null : count < LADDER_MIN ? `Добавь ещё ${wordsText(LADDER_MIN - count)}.` : `Убери ${wordsText(count - LADDER_MAX)}: ✎ у слова → «✕ убрать».`,
  }

  const voiced = view.filter(r => rowVoice(r, lib).both).length
  const left = view.filter(r => needsVoiceOnly(r, lib)).length
  const failed = view.filter(r => voice.errors[r.word])
  const p = voice.progress
  const sound = {
    ok: count > 0 && left === 0 && voice.busy == null, left, voiced, total: count, busy: voice.busy != null,
    status: `озвучено ${voiced} из ${count}`,
    progress: voice.busy != null ? { text: `Озвучиваю: ${voice.busy}… ${Math.min(p.total, p.done + 1)} из ${p.total}`, done: p.done, total: p.total } : null,
    error: failed.length && voice.busy == null ? `Не озвучилось: ${failed.map(r => r.word).join(', ')}. ${voiceErr(voice.errors[failed[0].word])}` : null,
  }

  const bad = view.filter(r => r.why && !needsVoiceOnly(r, lib)).map(r => r.word)
  const why = !wordsOk ? 'Сначала шаг 1: в лесенке должно быть 6–12 слов.'
    : left > 0 ? 'Сначала шаг 2: озвучь слова.'
      : bad.length ? `Мешают слова: ${bad.join(', ')} — причина написана в красной строке.`
        : check.block ? `${check.block}.`
          : !dirty ? (hasSaved ? 'Сохранено' : 'Изменений пока нет.') : null
  const save = { can: !check.block && dirty, why, saved: !check.block && !dirty && hasSaved }
  const current = !wordsOk ? 1 : left > 0 || sound.busy ? 2 : save.saved ? 0 : 3
  return { current, words, sound, save }
}
