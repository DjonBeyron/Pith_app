import { getCatLines } from '../../../shared/api/catLinesApi.js'
import { normalizeLines, playableLines } from '../../player/modules/rotate-phone/wordLaneCatLines.js'
import { lineVoiced } from '../../rehearsal/rehearsalLines.js'
import { FEED_LINES_OF } from '../../pitrace/intro/introLines.js'

// Озвучка реплик слайда Пита из каталога голоса «Знакомство» (Админ → «Голос»; pitrace/intro/introLines.js). Модуль грузится лениво —
// только когда слайд Пита рядом (каталог реплик ленте больше ни для чего не нужен). Настройки реплик — общий кэш приложения
// (shared/api/catLinesApi.js: один запрос на всех). Правила «озвучено» те же, что в игре: файл есть и говорит текущий текст.

const IDS = [...new Set(Object.values(FEED_LINES_OF).flat())]

/** Сырые настройки реплик → { [id]: { url, words } } только озвученных реплик слайда */
export function sceneVoiceOf(raw) {
  const lines = playableLines(normalizeLines(raw))
  return Object.fromEntries(IDS.filter(id => lineVoiced(id, lines[id])).map(id => [id, { url: lines[id].url, words: lines[id].words ?? null }]))
}

/** Озвучка реплик слайда; сети нет — пусто (сцена идёт без звука, по таймеру) */
export async function loadSceneVoice(read = getCatLines) {
  try { return sceneVoiceOf(await read()) } catch { return {} }
}
