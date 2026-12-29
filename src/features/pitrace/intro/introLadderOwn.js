// Свои слова лесенки первой игры (решение владельца 2026-12-29): заготовленный диагностический набор, который не зависит от модулей.
// Слова может не быть ни в одном модуле — слово, перевод и уровень задаёт админ в форме лесенки (admin/ladder/), озвучка — в общей
// библиотеке word_audio под теми же ключами, что у слов модулей: слово — wordKey, перевод голосом Пита — `ru:перевод`.
// В игре своё слово играет наравне со словом модуля. Отличие одно: у него нет урока, поэтому ошибку в нём в память не кладём
// (features/intro/introSeed.js). Когда такое же слово с тем же переводом появится в опубликованном модуле с уроком — запись лесенки
// сама начинает ссылаться на него (moduleId, lessonId), и ошибка пойдёт в память, как у обычного слова модуля.
import { cleanWordText } from '../../../shared/lib/wordAudio/wordKey.js'
import { isStopWord } from '../../rehearsal/rehearsalStopWords.js'
import { voicedWord } from '../plan/racePlanReady.js'

export const OWN_TRANSLATION_MAX = 40

/** Перевод своего слова из настройки: чистая строка (не длиннее OWN_TRANSLATION_MAX) или null — не своё слово */
export function ownTranslation(raw) {
  if (typeof raw !== 'string') return null
  const t = cleanWordText(raw).slice(0, OWN_TRANSLATION_MAX).trim()
  return t || null
}

/** Запись настройки со своим словом { word, translation } → кандидат того же вида, что у слов модулей (introLadder.ladderCandidates) */
export function ownCandidate(entry, candidates = [], lib = null) {
  const twin = candidates.find(c => c.text === entry.word && c.translation === entry.translation && c.lessonId)
  return {
    text: entry.word, translation: entry.translation, own: true,
    moduleId: twin?.moduleId ?? null, moduleTitle: twin?.moduleTitle ?? '', lessonId: twin?.lessonId ?? null,
    difficulty: twin?.difficulty ?? 2, voiced: voicedWord(entry.word, entry.translation, lib), stop: isStopWord(entry.word),
  }
}
