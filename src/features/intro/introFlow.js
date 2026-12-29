// «Знакомство» в оболочке приложения (этапы 3–4, решения владельца 2026-12-28) — чистая логика без React:
// что показывать новому пользователю сейчас. Состояние и расписание — shared/lib/intro/introState.js (через introOffer),
// здесь — то, что из них следует для ленты, нижней панели и вкладки «Моя память».
//
// Сценарий: первое посещение → Пит зовёт в игру (IntroInvite) → «Играем» → игра (IntroOverlay) → реплика Пита отзвучала →
// вкладка «Моя память» появляется и открывается, Пит там же договаривает (MemoryStory, рассказ-знакомство) → «В ленту».
//  • замок ленты (lock): у нового пользователя до первого ответа на приглашение нет входов в модули уроков, «Ловли»,
//    проверок слов, игр ленты и их пояснений; ролики листаются. «Не сейчас» замок СНИМАЕТ (человека не держим без уроков
//    до завтра) — приглашение вернётся по расписанию (на следующий день, ещё через день), потом только вручную;
//  • пока не знаем, собирается ли игра (ready === null), новичок уже под замком, но приглашения нет: иначе кнопка
//    «Изучить фразу» мелькнула бы на секунду и пропала. Игра не собирается — ни замка, ни приглашения;
//  • действующий ученик (есть слова, начатые или пройденные уроки) и админ вне режима «новенький» — без приглашения и замка;
//  • игра сыграна, рассказ не досмотрен (шаг played) — при любом открытии приложения сразу вкладка и рассказ с начала.
import { introOffer } from '../pitrace/intro/introOffer.js'
import { MAX_DECLINES } from '../../shared/lib/intro/introState.js'
import { INTRO_TEXTS, mistakesText } from '../../shared/lib/intro/introTexts.js'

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

/** Приглашение для шторки Пита (shared/ui/PromptSheet): первое или повторное */
export function invitePrompt(again = false) {
  return {
    id: again ? 'intro_again' : 'intro', kind: 'intro', text: again ? INTRO_TEXTS.inviteAgain : INTRO_TEXTS.invite,
    answers: [{ id: 'play', label: INTRO_TEXTS.play }, { id: 'later', label: INTRO_TEXTS.later }],
    reply: { later: INTRO_TEXTS.declined },
  }
}

/**
 * Рассказ Пита во вкладке: четыре фразы и фраза про слова из игры — ТОЛЬКО по фактически положенным словам:
 * seeded — слова, которые записались в память; total — сколько ошибок было в игре. Ошибок не было — «сильное начало»;
 * ошибки были, но запись не удалась (нет сети) — Пит о словах молчит (не говорит, что положил);
 * ownOnly — все ошибки пришлись на свои слова лесенки (в уроках их нет, в память не кладутся): нейтральная фраза, без «положил» и без «ошибок не было».
 * → { lines, voiced (сколько первых строк покрывает файл озвучки), cta }
 */
export function storyOf({ seeded = [], total = 0, ownOnly = false } = {}) {
  const tail = seeded.length ? mistakesText(seeded, total) : total === 0 ? INTRO_TEXTS.mistakesNone : ownOnly ? INTRO_TEXTS.mistakesOwn : null
  return { lines: [...INTRO_TEXTS.story, ...(tail ? [tail] : [])], voiced: INTRO_TEXTS.story.length, cta: INTRO_TEXTS.toFeed }
}
