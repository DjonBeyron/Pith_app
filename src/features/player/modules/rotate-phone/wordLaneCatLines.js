// Реплики кота-диктора («Пит») в играх «Повтори за диктором». Универсальные: одни и те же для всех нод этого типа, хранятся в настройках приложения (shared/api/catLinesApi.js), в редакторе ноды
// видны списком, там же их озвучивают (ElevenLabs) и смотрят анимацию рта (wordLaneVisemes.js). Нет озвучки — реплика показывается подписью без звука; нет настроек — действуют тексты по умолчанию отсюда.
// Реплика = { text, url (озвучка в R2 или null), duration (с), words (тайминги слов или null) }. Чистые функции — проверяются тестами.
import { REHEARSAL_LINES, isStaleLine } from '../../../rehearsal/rehearsalLines.js'
import { RACE_LINES } from '../../../pitrace/raceLines.js'
import { MIA_LINES } from '../../../pitrace/mia/miaLines.js'
import { INTRO_LINES } from '../../../pitrace/intro/introLines.js'
import { SILENT_LINE_MS } from '../../../pitrace/raceSilentLine.js'

const GAME_LINES = [
  { id: 'split_words', text: 'Пробуй сказать слова раздельно', when: 'ученик не смог сказать фразу из нескольких кусков' },
  { id: 'try_again', text: 'Ничего, попробуем ещё раз', when: 'ученик не успел сказать слово' },
  { id: 'your_turn', text: 'Теперь твоя очередь', when: 'первый раз, когда ход переходит к ученику' },
  { id: 'round_build', text: 'Повторяй за мной', when: 'начало раунда «Повторяй»' },
  { id: 'round_order', text: 'Выбери дорожку, пока пилюли на экране', when: 'начало раунда «Выбери дорожку»' },
  { id: 'round_discern', text: 'Запомни слово и найди его на слух', when: 'начало раунда «Различи»' },
  { id: 'round_blind', text: 'Теперь вслепую, по памяти', when: 'начало раунда «Вслепую»' },
  { id: 'well_done', text: 'Отлично!', when: 'конец игры, когда показан перевод' },
]
export const CAT_LINES = [...GAME_LINES, ...REHEARSAL_LINES, ...RACE_LINES, ...MIA_LINES] // реплики «Гонки с Питом» (race/raceLines.js, ключи race_*) — там же; реплики Пита-тренера «Репетиции» (rehearsalLines.js) — тем же механизмом: каталог, редактор, озвучка, слоты
CAT_LINES.splice(GAME_LINES.length + REHEARSAL_LINES.length, 0, ...INTRO_LINES) // реплики игры-знакомства (pitrace/intro/introLines.js, ключи intro_*) — перед репликами гонки: хвост каталога «гонка, потом Мия» и строка выше закреплены тестами, поэтому вставка отдельной строкой
export const LINE_IDS = CAT_LINES.map(l => l.id)
export const MAX_LINE_CHARS = 130 // было 120; поднято ради вводной реплики знакомства (текст владельца, 124 знака); прежние реплики короче — для них ничего не меняется
export const lineKey = id => `line:${id}`
export const LINE_PAUSE_MS = 600      // после реплики кота ещё столько микрофон «не слушает» (эхо динамика)
export const LINE_COOLDOWN_MS = 6000  // одну и ту же подсказку не чаще, чем раз в столько мс (иначе кот надоест)

/** Сырые настройки (jsonb из app_settings или null) → все реплики каталога: { [id]: { text, url, duration, words } }; чужие ключи отбрасываются, пустой текст → по умолчанию.
 *  Реплики репетиции (rh_*): текст берётся из кода; сохранённый текст другой → озвучка устарела (говорит старое), url / duration / words сбрасываются — реплика попадает в «не озвучено» и переозвучивается. Реплики игры правятся в редакторе ноды.
 *  custom: true — текст поправлен в админке (таблица «Озвучка Пита», admin/speech/raceLineText.js): он главнее каталога и не сбрасывается; said — текст, который говорит файл озвучки (до переозвучки ≠ text). */
export function normalizeLines(raw) {
  const src = raw && typeof raw === 'object' ? raw.lines ?? raw : {}
  const out = {}
  for (const d of CAT_LINES) {
    const v = src?.[d.id] && typeof src[d.id] === 'object' ? src[d.id] : {}
    const text = typeof v.text === 'string' ? v.text.trim().slice(0, MAX_LINE_CHARS) : ''
    const duration = Number(v.duration)
    const custom = v.custom === true && !!text
    if (!custom && isStaleLine(d.id, text)) { out[d.id] = { text: d.text, url: null, duration: null, words: null }; continue }
    out[d.id] = {
      text: text || d.text,
      url: typeof v.url === 'string' && v.url ? v.url : null,
      duration: duration > 0 ? duration : null,
      words: Array.isArray(v.words) && v.words.length ? v.words : null,
      ...(custom ? { custom: true } : {}),
      ...(typeof v.said === 'string' ? { said: v.said } : {}),
      ...(typeof v.tts === 'string' && v.tts.trim() ? { tts: v.tts.trim() } : {}), // свой «текст для диктора» (со знаками) и то, что ушло диктору при озвучке: rehearsal/tts/ttsText.js
      ...(typeof v.saidTts === 'string' ? { saidTts: v.saidTts } : {}),
    }
  }
  return out
}

/** Текст реплики изменили — озвучка к ней больше не относится (она говорила другое): озвучку и тайминги сбрасываем */
export function withText(line, text) {
  return text.trim() === line.text ? { ...line, text } : { ...line, text, url: null, duration: null, words: null }
}

/** Для сохранения: только то, что отличается от умолчаний или озвучено (маленький jsonb) */
export function linesToSave(lines) {
  const out = {}
  for (const d of CAT_LINES) {
    const l = lines[d.id]
    if (l && (l.text !== d.text || l.url || l.custom || l.tts)) out[d.id] = { text: l.text, url: l.url, duration: l.duration, words: l.words, ...(l.custom ? { custom: true } : {}), ...(l.said != null ? { said: l.said } : {}), ...(l.tts ? { tts: l.tts } : {}), ...(l.saidTts != null ? { saidTts: l.saidTts } : {}) }
  }
  return { lines: out }
}

/** Реплики для игры: файл говорит не тот текст, что сохранён (said ≠ text, правка в админке без переозвучки) — озвучку не играем, остаётся подпись нового текста */
export const playableLines = lines => Object.fromEntries(Object.entries(lines ?? {}).map(([id, l]) => [id, l?.said != null && l.said !== l.text ? { ...l, url: null, duration: null, words: null } : l]))

/** Что подготовить в тапе «Начать» (слоты звука): реплики с озвучкой — [{ key, url }] */
export const linesItems = lines => CAT_LINES.filter(d => lines?.[d.id]?.url).map(d => ({ key: lineKey(d.id), url: lines[d.id].url }))

/** Сколько мс говорит реплика с озвучкой (rate — скорость голоса урока), без озвучки — оценка по тексту (подпись на экране); silent (гонка, raceSilentLine.js) — короткая подпись SILENT_LINE_MS */
export const lineMs = (line, rate = 1) => (line?.silent ? SILENT_LINE_MS : Math.round(((line?.duration > 0 ? line.duration * 1000 : (line?.text?.length ?? 0) * 65) / (rate > 0 ? rate : 1))))
