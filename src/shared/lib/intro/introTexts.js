// Тексты «знакомства» для ленты и вкладки «Моя память» (этапы 3–4; тексты владельца, 2026-12-28). Только константы и выбор текста — показ делают лента и вкладка.
// Реплики Пита ВНУТРИ игры — не здесь: features/pitrace/intro/introLines.js (каталог озвучки).
export const INTRO_TEXTS = {
  /** Приглашение в ленте (первое посещение) и его кнопки */
  invite: 'Привет! Я Пит. Давай сыграем в небольшую игру, чтобы определить твой уровень и подобрать подходящий способ погружения в английский.',
  play: 'Играем',
  later: 'Не сейчас',
  /** Слайд Пита после «Не сейчас» и после того, как его пролистали: вернуться можно и зачем */
  declined: 'Хорошо, сыграем позже. Вернуться можно в любой момент — я жду наверху ленты. Игра займёт минуту: по ней я пойму твой уровень и подберу ленту под тебя.',
  playNow: 'Сыграть сейчас',
  /** Окно после досрочного выхода из игры */
  aborted: 'Игра не закончена — твой уровень я пока не понял. Вернуться можно в любой момент: я жду наверху ленты. Это минута — и лента подстроится под тебя.',
  playAgain: 'Сыграть заново',
  backLater: 'Позже',
  /** Плашка наверху ленты (под шапкой, слева — внизу место занято фразой и «Изучить фразу»), пока знакомство отложено */
  plate: 'Пит ждёт: сыграем?',
  /** Первые три слайда ленты новичка: по одной подсказке на слайд, по нарастающей (features/intro/feed/introFeed.js) */
  coach: ['Это лента живых фраз. Смотри и листай вверх', 'Тапни по шарикам — откроется фраза', 'Тапни слово во фразе — увидишь перевод'],
  coachOpenFirst: 'Открой фразу и тапни слово — увидишь перевод',
  /** Повторное приглашение (на следующий день и ещё через день) */
  inviteAgain: 'Небольшая игра поможет подобрать погружение в английский именно под твой уровень.',
  /** Рассказ Пита во вкладке «Моя память» после игры — по порядку */
  story: [
    'Это твоя память. Здесь живут слова, которые ты учишь.',
    'Я напомню о слове ровно тогда, когда оно начнёт забываться. Повторяешь вовремя — слово поднимается по лестнице, пока не останется с тобой надолго.',
    'Новые слова попадают сюда из ленты — из уроков и роликов, которые ты смотришь.',
    'Ленте нужно немного времени, чтобы подстроиться под тебя. Просто полистай её.',
  ],
  /** Про слова-ошибки игры, которые Пит положил в память */
  mistakesNone: 'Ошибок в игре не было — сильное начало. Слова появятся здесь, как только начнёшь уроки.',
  /** Ошибки были, но все — в своих словах лесенки (их нет в уроках, в память не кладутся): Пит не говорит ни «положил», ни «ошибок не было» */
  mistakesOwn: 'Слова из игры были для знакомства — сюда я их не кладу. Здесь появятся слова из уроков, как только начнёшь.',
  mistakesFew: 'Я уже положил сюда слова, которые дались тебе труднее: {words}. С них и начнём.',
  mistakesMany: 'Я положил сюда несколько слов из игры — те, что были для тебя труднее всего. Остальные подтянем по дороге.',
  /** Кнопка в конце рассказа */
  toFeed: 'В ленту',
  /** Итог игры (окно Пита сразу после игры; во вкладку «Моя память» ведёт только кнопка): первая строка — то, что Пит только что сказал голосом */
  resultLead: 'Отлично, теперь я знаю, с чего начать.',
  resultKnown: 'Ты знаешь {n} из {m} слов.',
  resultAll: 'Ты знаешь все слова из игры — сильное начало.',
  resultNone: 'Эти слова пока новые для тебя — с них и начнём.',
  resultZero: 'Начнём с самых основ — шаг за шагом, без спешки.',
  next: 'Далее',
}

/** Строки окна итога игры: реплика Пита и результат по-человечески (без оценок). outcome — introOutcome (words[].b: 'ok' — знает; null — слово не выезжало) */
export function resultLines(outcome) {
  const played = (outcome?.words ?? []).filter(w => w?.b != null), known = played.filter(w => w.b === 'ok').length
  const zero = outcome?.metrics?.stopped && (outcome.metrics.level == null || outcome.metrics.level === 'A0') // игра остановилась рано: человек только начинает
  const score = !played.length ? null : zero ? INTRO_TEXTS.resultZero : known === played.length ? INTRO_TEXTS.resultAll : known === 0 ? INTRO_TEXTS.resultNone : INTRO_TEXTS.resultKnown.replace('{n}', known).replace('{m}', played.length)
  return [INTRO_TEXTS.resultLead, ...(score ? [score] : [])]
}

export const MISTAKES_FEW_MAX = 3 // до стольких слов Пит называет их поимённо
export const MISTAKES_SEED_MAX = 4 // «несколько слов из игры»: больше в память за раз не кладём (предложение — владелец может поменять)

/** Ошибки, которые можно положить в память: только слова модулей — у них есть урок-слово (lessonId). У своих слов лесенки урока нет */
export const seedableMistakes = mistakes => (Array.isArray(mistakes) ? mistakes : []).filter(m => m?.lessonId)
/** Ошибки были, и все они — в своих словах лесенки (класть в память нечего) */
export const onlyOwnMistakes = mistakes => Array.isArray(mistakes) && mistakes.length > 0 && seedableMistakes(mistakes).length === 0

/** Какие слова-ошибки класть в память: слова модулей, самые трудные первыми (introOutcome.mistakes уже так отсортированы), не больше MISTAKES_SEED_MAX */
export const mistakesToSeed = mistakes => seedableMistakes(mistakes).slice(0, MISTAKES_SEED_MAX)

/** Какой это случай фразы про слова-ошибки: 'mistakesNone' | 'mistakesFew' | 'mistakesMany' */
export function mistakesKey(words = [], total = words.length) {
  const n = words.map(w => (typeof w === 'string' ? w : w?.word)).filter(Boolean).length
  return !n ? 'mistakesNone' : total <= MISTAKES_FEW_MAX && n <= MISTAKES_FEW_MAX ? 'mistakesFew' : 'mistakesMany'
}

/** Текст Пита про слова-ошибки: words — слова, которые положены в память (строки или { word }); total — сколько ошибок было всего */
export function mistakesText(words = [], total = words.length) {
  const list = words.map(w => (typeof w === 'string' ? w : w?.word)).filter(Boolean)
  if (!list.length) return INTRO_TEXTS.mistakesNone
  if (total <= MISTAKES_FEW_MAX && list.length <= MISTAKES_FEW_MAX) return INTRO_TEXTS.mistakesFew.replace('{words}', list.join(', '))
  return INTRO_TEXTS.mistakesMany
}
