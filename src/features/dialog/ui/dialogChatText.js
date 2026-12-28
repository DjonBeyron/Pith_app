// Сообщения Пита в обычном чате ВОКРУГ сцены (владелец 2026-12-01): ПЕРЕД кафе — нормальный диалог с видео-кружком Пита, текстом, голосовым и картинкой-схемой правил, по очереди, не шквалом;
// ПОСЛЕ кафе — Пит возвращается в чат и разбирает пройденное по НАСТОЯЩЕЙ статистике (dialogStats.js): сколько раз обращались за помощью, что вышло неточно, что пропущено. Всё по-русски (английский —
// только сама сценка и фразы). Написано по правилам уроков: живо, как в мессенджере; текст — одна-две короткие фразы (≈120 знаков), длиннее — голосовое; без родовых форм («сказал/сказала»);
// озвучиваемое — без точек, многоточий, восклицательных знаков и тире. Автор может задать своё вступление: dialog.intro — массив сообщений. Чистые функции.
// Шпаргалки перед сценой НЕТ (была до v3.3.443: пачка фраз заранее не помогала ни владельцу, ни тестеру) — вместо неё помощь в самой сцене: перевод слова по тапу и варианты ответа после заминки.
// После сцены разбор начинается с того, что ученик сказал САМ, дальше — фраза, перенос, ОДНО замечание на следующий раз, звёзды и награда. Оценок «плохо» и счёта ошибок нет.
// После кафе (владелец 2026-12-19): голосовое «вернулись» без текста → «картинка»-итог (report) → кружок. Виды сообщений: report { data } (итог-инфографика) | go { title, text } (карточка перехода в сцену) | text { text, tone? } | voice { text, bare? } (голосовое, текст — расшифровка; bare — без неё) | circle { lines: [text] } (видео-кружок Пита) | rules (картинка-схема правил).
import { tokenize } from '../../../shared/lib/speech/speechMatch.js'
import { turnLabel } from './dialogStats.js'
import { lessonOf } from '../lesson/lessonScript.js'
import { starsText } from './dialogStarsText.js'
import { orderText } from './dialogOrderText.js'
import { migrateDialog } from '../data/migrateDialog.js'
import { npcNames, placeNames, placeTitle, textOf, cap } from '../data/dialogNames.js'
import { circleText } from '../circleText.js'
import { placeById } from '../places/placeRegistry.js'

/** Подпись перехода в сцену: своя (scene.go), для известного места — «Отправиться в <название>», иначе запасная */
export const goLabel = dialog => dialog?.scene?.go || (placeById(dialog?.scene?.place) ? `Отправиться ${inPlace(dialog)}` : 'Начать сценку')

/** Надпись полноэкранного перехода в сцену: «Отправляемся в Микафе» */
export const departLabel = dialog => (placeById(dialog?.scene?.place) ? `Отправляемся ${inPlace(dialog)}` : goLabel(dialog))
const inPlace = dialog => (dialog.scene.names?.place?.title || dialog.title ? `в ${placeTitle(dialog)}` : placeNames(dialog).to)

/** Сообщение-карточка перехода в сцену (в чате, в виде ссылки на урок; владелец 2026-12-03): заголовок — куда идём, подпись — задание по-русски */
export const goMessage = dialog => ({ id: 'go', kind: 'go', title: goLabel(dialog), text: dialog?.scene?.brief?.ru ?? '' })

/** Голосовые заготовки заключения (конечный набор: озвучиваются заранее, в чате играют по ситуации) */
export const OUTRO_VOICE = {
  clean: 'вот это и есть живая речь, без подсказок и без запинок, фраза теперь твоя',
  helped: 'с подсказкой тоже считается, главное что фраза прозвучала, повтори её ещё раз без подсказки',
  assisted: 'в одном месте мне пришлось подсказать целиком, это нормально, повтори фразу вслух ещё раз',
  unsaid: 'сегодня часть ответов прозвучала не от тебя, это нормально, в следующий раз скажи их вслух', // собеседник выбирал за ученика (summary.chosen): хвалить «живую речь» нечестно
}

const custom = list => list.map((m, i) => (typeof m === 'string' ? { id: `i${i}`, kind: 'text', text: m } : { id: `i${i}`, kind: 'text', ...m }))

/** Кружок Пита перед сценой (минимум две реплики) и вопрос текстом после него — нейтральный запасной вариант; свой — dialog.texts.hello / rehearse / ask */
export const INTRO_LINES = ['модуль почти позади, круто справляешься', 'давай применим всё это в настоящем разговоре на английском']
export const INTRO_REHEARSE = 'можем сначала немного порепетировать'
export const introHello = dialog => { const own = migrateDialog(dialog)?.texts?.hello; return Array.isArray(own) && own.length ? own : INTRO_LINES }
export const askText = dialog => textOf(dialog, 'ask', `порепетируем или сразу ${placeNames(dialog).to}?`)

/** Задание — текстом, БЕЗ смайликов звёзд (владелец 2026-12-25; свои слова — dialog.texts.task). Звёзды объясняет сообщение после кафе (dialogStarsText.js). short — повторный визит */
export function rulesStarsText(dialog, short = false) {
  if (short) return 'Звёзды те же: дойти до конца, всё как я прошу и без подсказок'
  const main = migrateDialog(dialog)?.scene?.brief?.steps?.length ? 'сделай всё, как я прошу' : 'вставь главную фразу модуля'
  return textOf(dialog, 'task', `Задание простое: дойди до конца разговора, ${main} и справься без подсказок`)
}

/** Напоминание о ситуации на повторном визите (свои слова — dialog.texts.again2 / again3) */
function againText(dialog) {
  const npc = npcNames(dialog, { chat: true }), place = placeNames(dialog)
  if (dialog.visit === 2) return textOf(dialog, 'again2', `${npc.self ? `я снова жду тебя ${place.at}` : `${npc.name} снова ждёт ${place.at}`}, ситуация новая, фраза та же`)
  return textOf(dialog, 'again3', `прошла неделя, заглянем ${place.to} ещё раз, проверим, что фраза на месте`)
}

/** Билет за финал (award_module_ticket — один раз на модуль). Коротко УСЛОВИЕ получения (владелец 2026-12-25): дойти до конца, подсказки не мешают (dialogFinish.js), один раз на модуль; на что тратится — не рассказываем */
export const TICKET_TEXT = 'Чтобы получить золотой билет 🎟, достаточно довести разговор до конца, даже с подсказками. Билет даётся один раз за модуль'

const rulesStars = (dialog, short = false) => ({ id: 'rulesStars', kind: 'text', text: rulesStarsText(dialog, short) })
const ticketNote = { id: 'ticket', kind: 'text', text: TICKET_TEXT } // следом за правилами; точки перед ним идут, пока читают правила (dialogChatPace.dotsMs)

/** Свои сообщения автора: правила и билет — после первого кружка (нет кружка — в конце); своя схема правил или свой текст со звёздами — правила не дублируем */
function withRules(list, dialog, ticket) {
  const own = list.some(m => m.kind === 'rules' || String(m.text ?? '').includes('⭐'))
  const add = [...(own ? [] : [rulesStars(dialog)]), ...(ticket ? [ticketNote] : [])]
  const at = list.findIndex(m => m.kind === 'circle' || m.kind === 'rules')
  const after = at < 0 ? list.length : list.findLastIndex(m => m.kind === 'rules') > at ? list.findLastIndex(m => m.kind === 'rules') + 1 : at + 1
  return [...list.slice(0, after), ...add, ...list.slice(after)]
}

/** Сообщения до сцены. Свои сообщения автора: dialog.intro (первый визит) и dialog.visitIntro (второй визит — приходит из dialog.revisit.intro, см. revisit/dialogRevisit.js) */
export function introMessages(dialog, { ticket = false } = {}) { // ticket — финал даёт золотой билет (finalTicket у PitDialogFinal)
  if (dialog?.visit > 1) {
    if (Array.isArray(dialog.visitIntro) && dialog.visitIntro.length) return custom(dialog.visitIntro) // повторный визит билета не даёт
    return [ // повторный визит: правила уже знакомы — одна строка о ситуации и напоминание про помощь
      { id: 'again', kind: 'text', text: againText(dialog) },
      { id: 'brief', kind: 'text', text: dialog?.scene?.brief?.ru || 'Говорить нужно по-английски' },
      rulesStars(dialog, true),
      { id: 'help', kind: 'text', text: 'если что-то не выходит, нажми на мою иконку сверху, я подскажу' },
    ]
  }
  const ask = lessonOf(dialog) ? [{ id: 'ask', kind: 'text', text: askText(dialog) }] : [] // есть репетиция — Пит коротко спрашивает текстом, выбор — панелью внизу
  if (Array.isArray(dialog?.intro) && dialog.intro.length) return [...withRules(custom(dialog.intro), dialog, ticket), ...ask]
  // Кружок без приветствия — это конец модуля (владелец 2026-12-17): похвала → нужда («захотелось пиццы») → задача; есть репетиция — зовёт на неё и следом коротко спрашивает текстом,
  // а выбор «порепетировать / сразу в кафе» — панелью внизу (PitDialogFinal). Раньше (2026-12-03) был только кружок-приветствие, а задание — на карточке перехода в сцену (goMessage) — она идёт следом
  return [{ id: 'hi', kind: 'circle', lines: [...introHello(dialog), ...(ask.length ? [textOf(dialog, 'rehearse', INTRO_REHEARSE)] : [])] }, rulesStars(dialog), ...(ticket ? [ticketNote] : []), ...ask]
}

/** Реплики кружка в конце разбора: заключение по статистике и прощание (озвучиваются одним файлом — circleText) */
const closingLines = (dialog, key) => [outroText(dialog, key), outroText(dialog, 'bye')]

/** Всё, что Пит говорит голосом в чате, по одному тексту на сообщение (кружок — целиком, голосовые): для озвучки и «Разбора» */
export function chatVoiceLines(dialog) {
  const out = []
  for (const m of introMessages(dialog)) { if (m.kind === 'circle') out.push(circleText(m.lines)); else if (m.kind === 'voice') out.push(m.text) }
  return [...out, outroText(dialog, 'back'), ...Object.keys(OUTRO_VOICE).map(k => circleText(closingLines(dialog, k)))].filter(Boolean) // голосовое «вернулись» и три кружка в конце (заключение + прощание)
}

/** Заготовки разбора Пита после сцены. В фигурных скобках — то, что подставит статистика. Автор может переписать любую: dialog.outro[ключ] (холст финала, зона «Чат после кафе») */
export const OUTRO_TEXT = {
  back: 'ну вот мы и вернулись, я всё записал, смотри, как прошло', // голосовое Пита в том же чате: объясняет «картинку»-итог, которая придёт следом
  inexact: 'в одном месте вышло {услышано}{не хватило}, в следующий раз попробуй целиком',
  unclear: '{кто} переспрашивал{род} {сколько}, так бывает и в жизни, это нормально',
  skippedSome: '{где}: тут фразу целиком дал я, в следующий раз попробуй без меня',
  note: 'заметил: слово {слово} (артикль) иногда пропускалось, мелочь, но в живой речи звучит иначе',
  phraseSelf: 'фраза {фраза} прозвучала сама, без подсказок',
  phraseHelped: 'фраза {фраза} прозвучала с моей подсказкой',
  phraseMissed: 'фраза {фраза} пока не прозвучала, загляни {куда} ещё раз, она уже близко',
  wishDone: 'и всё ровно как я просил, спасибо тебе', // просьба Пита (dialog.wish) исполнена
  wishMissed: 'вышло не совсем как я просил, эх. но разговор на английском прошёл без меня, и это уже успех', // не исполнена: Пит грустит, но хвалит — сцену это не ломает (владелец 2026-12-11)
  wishChosen: 'Тут решили за тебя, вслух это не прозвучало: {что}. В следующий раз скажи это вслух, я в тебя верю', // часть просьбы выбрал собеседник (softPick), а не сказал ученик
  ...OUTRO_VOICE,
  bye: 'ты молодец, до встречи', // вторая реплика кружка в конце (кружку нужно минимум две реплики)
}

/** Текст заготовки: своя (dialog.outro) или стандартная; vars — что подставить вместо {…}. {кто}, {род}, {куда} берутся из данных собеседника и места */
export function outroText(dialog, key, vars = {}) {
  const d = migrateDialog(dialog)
  const own = d?.outro?.[key]
  const raw = String(typeof own === 'string' && own.trim() ? own : OUTRO_TEXT[key] ?? '')
  if (!raw.includes('{')) return raw
  const npc = npcNames(d, { chat: true })
  const all = { кто: cap(npc.name), род: npc.end, куда: placeNames(d).to, ...vars }
  return raw.replace(/\{([^{}]+)\}/g, (m, name) => (name in all ? all[name] : m))
}

const stateOf = help => (help === null ? 'missed' : help === 0 ? 'self' : 'helped')

/**
 * Данные «картинки» Пита — итог-инфографика одним сообщением (DialogReportCard.jsx): звёзды, что сказано, части фразы (сам / с подсказкой / пока нет), счётчики, награда.
 * goals — [{ label, state: 'self' | 'helped' | 'missed' }]: слово из фразы и конструкция-перенос (режим частей) или фраза целиком.
 */
/** Слова модуля (слова целевой фразы) и прозвучали ли они у ученика хоть раз (владелец 2026-12-19: «please, to — все слова модуля нужно указывать, если я их использовал») */
export function moduleWords(dialog, spoken = []) {
  const said = new Set(spoken.flatMap(t => tokenize(t)))
  const seen = new Set()
  return String(dialog?.target?.phrase ?? '').split(/\s+/).map(w => w.replace(/^[^\p{L}']+|[^\p{L}']+$/gu, '')).filter(w => w && !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase()))
    .map(w => ({ w, used: tokenize(w).every(x => said.has(x)) }))
}

export function reportData({ stats, summary, reward = null, dialog = null }) {
  const parts = [...(dialog?.target?.parts ?? [])].sort((a, b) => a.length - b.length)
  const goals = []
  const main = parts[0] ?? dialog?.target?.phrase
  if (main) goals.push({ label: main, state: stateOf(stats.goals.target) })
  if (stats.goals.transfer !== null || dialog?.turns?.some(t => t.role === 'transfer')) goals.push({ label: parts.length > 1 ? `${parts.at(-1)} …` : 'фраза в новой ситуации', state: stateOf(stats.goals.transfer) })
  return { title: dialog?.title || cap(placeNames(dialog).title), at: placeNames(dialog).at, stars: summary.stars ? { count: summary.stars.count, total: summary.stars.total ?? 3, list: summary.stars.list ?? null } : null, said: stats.said ?? [], saidRu: stats.saidRu ?? {}, gaps: stats.gaps ?? [], order: stats.order ?? [], words: moduleWords(dialog, stats.spoken ?? []), goals, helps: summary.stars?.hints ?? stats.helps ?? 0, unclear: stats.unclear ?? 0, xp: reward?.awarded > 0 ? reward.awarded : 0 } // про билет в сводке не говорим вообще (владелец 2026-12-19)
}

/** Голосовое «вернулись» — первое сообщение разбора, БЕЗ расшифровки (bare: только плеер). От итога не зависит: финал показывает его сразу, пока сервер считает начисления */
export const backMessage = dialog => ({ id: 'back', kind: 'voice', bare: true, text: outroText(dialog, 'back') })

/**
 * Разбор Пита после сцены — продолжение истории, начатой кружком до кафе (владелец 2026-12-19): голосовое «вернулись» без текста (сводка ждёт, пока его дослушают) → текстом: что принёс ученик (dialogOrderText.js) → пока читают (dialogChatPace.js): звёзды и почему (dialogStarsText.js; владелец 2026-12-23) → «картинка» с итогом
 * (report) → через 4 с (dialogChatPace.js) мотивирующий кружок, и всё. Других текстовых строк (замечание, слово о фразе) в разборе нет — всё это в «картинке»;
 * их заготовки в OUTRO_TEXT остаются для холста финала. Кроме этих двух текстом идёт только служебная строка о сбое начислений.
 * @param {{ stats: object, summary: object, reward?: object, dialog?: object }} a
 */
export function outroMessages({ stats, summary, reward = null, dialog = null }) {
  const order = orderText(summary, dialog, { done: outroText(dialog, 'wishDone'), missed: outroText(dialog, 'wishMissed'), chosen: outroText(dialog, 'wishChosen') })
  const stars = starsText(summary, dialog)
  const texts = [order && { id: 'order', kind: 'text', text: order }, stars && { id: 'stars', kind: 'text', text: stars }].filter(Boolean)
  const out = [backMessage(dialog), ...texts, { id: 'report', kind: 'report', data: reportData({ stats, summary, reward, dialog }) }]
  if (reward?.failed) out.push({ id: 'fail', kind: 'text', text: 'начисления не дошли до сервера, проверь связь и нажми «Повторить» в итоге урока', tone: 'muted' })
  const hinted = (summary.stars?.hints ?? stats.helps) > 0 // подсказки — один счёт на звезду, карточку, кружок и билет (dialogStars.hintsUsed)
  const unsaid = summary.chosen?.length && (!hinted || (stats.goals.target === null && stats.goals.transfer === null)) // «без подсказок» и «фраза прозвучала» — только про сказанное самим
  const closing = stats.skipped.length ? 'assisted' : unsaid ? 'unsaid' : hinted ? 'helped' : 'clean'
  out.push({ id: 'closing', kind: 'circle', lines: closingLines(dialog, closing) }) // в конце — мотивирующий кружок Пита
  return out
}

export { turnLabel }
