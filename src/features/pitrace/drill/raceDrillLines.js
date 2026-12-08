// Реплики Пита в «Репетиции заказа» перед финалом-диалогом (владелец 2026-12-08: «в финале есть диалоги Пита от оригинальной игры, их в настройках финала не увидеть и не переозвучить»).
// Разминка идёт на движке «Встряхнём память», но говорит СВОИ реплики (ключи drill_*): их текст и озвучку можно менять в редакторе финала (⚡ озвучка → «Репетиция заказа»), обычная игра
// при этом не меняется. Хранятся там же, где все реплики Пита (app_settings.rotate_cat_lines, каталог — wordLaneCatLines.CAT_LINES). instead — какие реплики игры реплика заменяет в разминке.
import { RACE_LINES } from '../raceLines.js'

const OWN = [
  { id: 'drill_start', text: 'Разминка перед кафе, я говорю слово, а ты называешь его по-английски', tts: 'Разминка перед кафе! Я говорю слово, а ты называешь его по-английски.', when: 'Старт разминки, режим «Говорю»', instead: ['race_start'] },
  { id: 'drill_start_tap', text: 'Разминка перед кафе, я говорю слово, а ты тапаешь его по-английски', tts: 'Разминка перед кафе! Я говорю слово, а ты тапаешь его по-английски.', when: 'Старт разминки, режим «Тапаю»', instead: ['race_start_tap'] },
  { id: 'drill_phrases', text: 'Теперь фразы, я описываю ситуацию, а ты отвечаешь по-английски', tts: 'Теперь фразы. Я описываю ситуацию, а ты отвечаешь по-английски.', when: 'Этап 2: объявление перед фразами', instead: ['race_phrases_say'] },
  { id: 'drill_asks', text: 'А теперь как в кафе, тебя спрашивают, а ты отвечаешь', tts: 'А теперь как в кафе: тебя спрашивают, а ты отвечаешь.', when: 'Этап 3: объявление перед вопросами из кафе', instead: [] },
  { id: 'drill_done', text: 'Разминка позади, идём в кафе', tts: 'Разминка позади, идём в кафе!', when: 'Итог разминки', instead: ['race_done'] },
  { id: 'drill_done_gold', text: 'Идеально, идём в кафе', tts: 'Идеально! Идём в кафе.', when: 'Итог разминки без единой ошибки', instead: ['race_done_gold'] },
]
// Короткие реплики по ходу (владелец 2026-12-08: «всё, что нужно, не должно зависеть от основной игры»): у разминки СВОИ копии с теми же словами — их текст и озвучка правятся в финале
// и не меняют игру, а правки игры не меняют разминку. Пока копия не озвучена, звучит запись игры (copy: true) — Пит не замолкает; озвучили — звучит своя.
const COPY_WHEN = { ask_voice: 'Перед стартом: вопрос «голосом или руками»', good: 'Похвала за слово', soft: 'Слово не далось', phrase_again: 'Этап 2: перед повтором фразы целиком', phrase_yes: 'Фраза сказана верно', phrase_pauses: 'Фраза сказана с паузами', slip: 'Слово во фразе сказано не точно' }
const COPIED = ['race_ask_voice', 'race_good_1', 'race_good_2', 'race_good_3', 'race_good_4', 'race_good_ok', 'race_soft_1', 'race_soft_2', 'race_soft_3', 'race_phrase_again', 'race_phrase_yes', 'race_phrase_pauses', 'race_slip_word', 'race_slip_retry', 'race_slip_next']
const copies = COPIED.map(id => {
  const src = RACE_LINES.find(l => l.id === id), tail = id.slice('race_'.length)
  const when = COPY_WHEN[tail] ?? COPY_WHEN[tail.replace(/_[^_]+$/, '')] ?? 'По ходу разминки'
  return { id: `drill_${tail}`, text: src.text, ...(src.tts ? { tts: src.tts } : {}), ...(src.open ? { open: true } : {}), when, instead: [id], copy: true }
})
export const DRILL_LINES = [...OWN, ...copies]
export const DRILL_LINE_IDS = DRILL_LINES.map(l => l.id)
export const DRILL_ASKS_LINE = 'drill_asks'
/** Реплики для игры с этим планом: у разминки (plan.round === 'drill') на местах реплик игры стоят свои (текст, озвучка; неозвученная копия — пока запись игры); у остальных планов — без изменений (тот же объект) */
export function drillLinesOf(lines, plan) {
  if (plan?.round !== 'drill' || !lines) return lines
  const out = { ...lines }
  for (const d of DRILL_LINES) for (const id of d.instead) { const own = lines[d.id]; if (d.copy && !own?.url && lines[id]) continue; out[id] = own ?? { text: d.text, url: null, duration: null, words: null } }
  return out
}
