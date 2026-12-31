import { getCatLines } from '../../../shared/api/catLinesApi.js'
import { normalizeLines, playableLines } from '../../player/modules/rotate-phone/wordLaneCatLines.js'
import { lineVoiced } from '../../rehearsal/rehearsalLines.js'
import { INVITE_LINE_OF } from '../../pitrace/intro/introLines.js'

// Озвучка приглашения Пита для слайда ленты: реплика каталога «Знакомство» (Админ → «Голос»; pitrace/intro/introLines.js,
// ключи intro_invite / intro_invite_again). Модуль грузится лениво — только когда слайд Пита рядом (каталог реплик ленте не нужен).
// Настройки реплик — общий кэш приложения (shared/api/catLinesApi.js: один запрос на всех).

/** Запись реплики → { url, ms } или null: файла нет, либо он говорит не текущий текст (правила те же, что в игре) */
export function inviteAudioOf(variant, raw) {
  const id = INVITE_LINE_OF[variant]
  if (!id) return null
  const line = playableLines(normalizeLines(raw))[id]
  return lineVoiced(id, line) ? { url: line.url, ms: line.duration > 0 ? Math.round(line.duration * 1000) : null } : null
}

/** Озвучка приглашения для варианта слайда ('invite' | 'again'); нет озвучки или сети — null (слайд остаётся текстом) */
export async function inviteAudio(variant, read = getCatLines) {
  if (!INVITE_LINE_OF[variant]) return null
  try { return inviteAudioOf(variant, await read()) } catch { return null }
}
