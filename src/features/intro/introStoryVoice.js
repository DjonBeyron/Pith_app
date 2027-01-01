import { getCatLines } from '../../shared/api/catLinesApi.js'
import { normalizeLines, playableLines } from '../player/modules/rotate-phone/wordLaneCatLines.js'
import { lineVoiced } from '../rehearsal/rehearsalLines.js'

// Голос рассказа Пита во вкладке «Моя память» и окна «Игра не закончена»: файлы реплик каталога голоса «Знакомство»
// (pitrace/intro/introStoryLines.js; озвучивает владелец: Админ → «Голос» → «Знакомство → после игры»). Настройки реплик — общий кэш
// приложения (catLinesApi: к рассказу они уже прочитаны игрой). Правило «озвучено» то же, что в игре: файл есть и говорит текущий текст.
// Строка звучит, только когда озвучены ВСЕ её реплики (половину фразы голосом не говорим) — иначе она идёт текстом.

/** Сырые настройки реплик + список «какие реплики говорят строку» → по строке: [адреса файлов] или null */
export function storyVoiceOf(raw, says = []) {
  const lines = playableLines(normalizeLines(raw))
  return says.map(ids => (Array.isArray(ids) && ids.length && ids.every(id => lineVoiced(id, lines[id])) ? ids.map(id => lines[id].url) : null))
}

/** Голос строк; сети нет — пусто (рассказ идёт текстом) */
export async function loadStoryVoice(says, read = getCatLines) {
  try { return storyVoiceOf(await read(), says) } catch { return says.map(() => null) }
}
