// «Знакомство» в оболочке приложения (этапы 3–4, решения владельца 2026-12-28) — чистая логика без React:
// что показывать новому пользователю сейчас. Состояние и расписание — shared/lib/intro/introState.js (через introOffer),
// здесь — то, что из них следует для ленты, нижней панели и вкладки «Моя память».
//
// Сценарий (версия 2, 2026-12-30): первое посещение → три слайда ленты в тихом режиме (на каждом одна подсказка) → слайд Пита с
// приглашением (обычный слайд: его можно пролистать) → «Играем» → игра (IntroOverlay) → реплика Пита отзвучала → вкладка
// «Моя память» появляется и открывается, Пит там же договаривает (MemoryStory, рассказ-знакомство) → «В ленту».
//  • тихий режим (lock): у нового пользователя до первого ответа Питу нет входов в модули уроков, «Ловли», проверок слов,
//    игр ленты, постов и вопросов; ролики листаются. «Не сейчас», пролистанный слайд и брошенная игра тихий режим СНИМАЮТ
//    (человека не держим без уроков) — слайд объясняет, что можно вернуться, внизу ленты остаётся плашка «Пит ждёт»,
//    приглашение вернётся по расписанию (на следующий день, ещё через день), потом только вручную;
//  • пока не знаем, собирается ли игра (ready === null), новичок уже под замком, но приглашения нет: иначе кнопка
//    «Изучить фразу» мелькнула бы на секунду и пропала. Игра не собирается — ни замка, ни приглашения;
//  • действующий ученик (есть слова, начатые или пройденные уроки) и админ вне режима «новенький» — без приглашения и замка;
//  • игра сыграна, рассказ не досмотрен (шаг played) — при любом открытии приложения сразу вкладка и рассказ с начала.
import { introOffer } from '../pitrace/intro/introOffer.js'
import { MAX_DECLINES } from '../../shared/lib/intro/introState.js'
import { INTRO_TEXTS, mistakesText, mistakesKey } from '../../shared/lib/intro/introTexts.js'
import { STORY_LINES_OF } from '../pitrace/intro/introStoryLines.js'

export const READY_WAIT_MS = 10000 // столько ждём ответа «игра собирается»; дольше — считаем, что нет (замок снимается)
export const STORY_DELAY_MS = 900  // вкладка «Память» появилась — столько она видна на панели до шторки рассказа
export const SEED_WAIT_MS = 4000   // столько рассказ ждёт записи слов-ошибок в память; дольше — Пит о словах не говорит

/** Действующий ученик: слова в памяти, закреплённые или начатые фразы, пройденные уроки (learnView + локальные отметки). view === null — ещё не знаем;
 *  память не загрузилась (failed) — считаем действующим: без данных знакомство не навязываем и ленту не запираем */
export function isExisting(view, completedCount = 0, failed = false) {
  if (!view) return failed ? true : null
  return !view.empty || (view.phraseList?.length ?? 0) > 0 || (view.startedPhrases?.length ?? 0) > 0 || completedCount > 0
}

/** Нужна ли вообще проверка «игра собирается» (она грузит слова модулей): только тому, кому знакомство ещё можно предложить */
export function needsReady({ state, existing, admin }) {
  if (!state || existing !== false || admin) return false
  return state.step !== 'played' && state.step !== 'done' && state.declines < MAX_DECLINES
}

/**
 * Что сейчас видит человек. state — состояние знакомства (null — ещё грузится), ready — ответ introReady (null — не знаем),
 * existing — isExisting (null — память не загрузилась), admin — настоящий админ вне режима «новенький»,
 * completed — сколько уроков отмечено пройденными на этом устройстве.
 * → { invite, again, lock, story, manual, done }:
 *   invite — показать приглашение Пита; again — оно повторное (другой текст); lock — замок ленты;
 *   story — игра сыграна, ждёт рассказа во вкладке; manual — можно запустить вручную (настройки); done — знакомство пройдено.
 */
export function flowView({ state = null, ready = null, existing = null, admin = false, now = Date.now(), completed = 0 } = {}) {
  const none = { invite: false, again: false, lock: false, story: false, manual: false, done: false }
  if (!state) return none
  if (state.step === 'done') return { ...none, done: true }
  if (state.step === 'played') return { ...none, story: true }
  // Память ещё грузится: на самом первом открытии приложения на этом устройстве замок уже стоит — иначе вход в уроки мелькнул бы и пропал
  if (existing === null) return { ...none, lock: !admin && state.visits <= 1 && completed === 0 && state.declines === 0 }
  const d = introOffer({ state, ready, existing: existing || admin, now })
  const waiting = ready === null && needsReady({ state, existing, admin }) && state.declines === 0
  return { ...none, invite: d.ok, again: d.ok && state.declines > 0, lock: d.lock || waiting, manual: true }
}

/**
 * Что знакомство показывает в ленте (решения владельца 2026-12-30: приглашение — не попап, а слайд ленты после трёх просмотренных).
 * flow — flowView; later — в этой сессии Питу уже ответили «позже» (кнопка, пролистал слайд, бросил игру).
 * От слоя игры, заставки и слоя урока состав ленты не зависит: слайд, однажды вставший в ленту, из неё не выпадает (лента под слоем не прыгает).
 * → { warm, slide, plate }:
 *   warm — тихий режим первых слайдов: новичок ещё не ответил Питу — входов в модули, игр ленты, постов, проверок слов и вопросов нет, на слайдах по одной подсказке;
 *   slide — слайд Пита в ленте: 'invite' (первое приглашение) | 'again' (повторное по расписанию) | 'later' («сыграем позже — вернуться можно») | null;
 *   plate — маленькая плашка «Пит ждёт: сыграем?» наверху ленты: человек уже отвечал «позже», игра собирается, знакомство не пройдено.
 *     После MAX_DECLINES отказов плашка в новых сессиях не появляется (дальше — только вручную из профиля).
 */
export function feedView({ flow, state = null, existing = null, later = false } = {}) {
  const none = { warm: false, slide: null, plate: false }
  if (!flow || !state || flow.done || flow.story) return none
  const slide = flow.invite ? (flow.again ? 'again' : 'invite') : later && flow.manual ? 'later' : null
  const plate = !flow.invite && flow.manual && existing === false && state.declines > 0 && (later || state.declines < MAX_DECLINES)
  return { warm: flow.lock, slide, plate }
}

/**
 * Лента спит (не видна оболочке: ролики на паузе и без звука), пока идёт знакомство поверх неё: слой игры, окно итога, рассказ в «Моей памяти».
 * Без этого после игры слайд Пита выпадал из ленты (шаг «сыграно»), на его место вставал следующий ролик — и звучал из-под окна итога.
 */
export const feedHeld = ({ overlay = false, result = false, inStory = false } = {}) => !!(overlay || result || inStory)

/**
 * Рассказ Пита во вкладке: четыре фразы и фраза про слова из игры — ТОЛЬКО по фактически положенным словам:
 * seeded — слова, которые записались в память; total — сколько ошибок было в игре. Ошибок не было — «сильное начало»;
 * ошибки были, но запись не удалась (нет сети) — Пит о словах молчит (не говорит, что положил);
 * ownOnly — все ошибки пришлись на свои слова лесенки (в уроках их нет, в память не кладутся): нейтральная фраза, без «положил» и без «ошибок не было».
 * → { lines, says (по строке — какие реплики каталога голоса её говорят, introStoryLines.js), tail (ключ фразы про слова или null), cta }
 */
export function storyOf({ seeded = [], total = 0, ownOnly = false } = {}) {
  const key = seeded.length ? mistakesKey(seeded, total) : total === 0 ? 'mistakesNone' : ownOnly ? 'mistakesOwn' : null
  const tail = !key ? null : seeded.length ? mistakesText(seeded, total) : INTRO_TEXTS[key]
  return { lines: [...INTRO_TEXTS.story, ...(tail ? [tail] : [])], says: [...STORY_LINES_OF.story, ...(key ? [STORY_LINES_OF[key]] : [])], tail: tail ? key : null, cta: INTRO_TEXTS.toFeed }
}
