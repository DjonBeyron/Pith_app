// Проверки «обвязки» финала-диалога для линтера (dialogModel.validateDialog): всё, что вокруг ходов и без чего финал играет не так, как задумал автор, хотя ходы в порядке.
//  • id и название, сцена и просьба Пита (scene.brief: шаги ссылаются на настоящие ответы — иначе вторая звезда недостижима), dialog.wish;
//  • картинки хода и ответов (известный вид и имя картинки — dialogIconNames.js), перевод ru у каждой реплики собеседника, русский в общих репликах (side);
//  • свой чат до сцены (вид сообщений) и заготовки разбора после (известные ключи, длина). Репетиция — dialogLintLesson.js. Чистые функции, без React.
import { asList, linesOf } from './dialogLines.js'
import { VISUAL_KINDS, isKnownIcon } from './dialogIconNames.js'
import { MIKAFE_ID } from './mikafeBrief.js'
import { rulesStarsText, TICKET_TEXT, askText } from '../ui/dialogChatText.js'
import { lintPlace } from './dialogLintPlace.js'

const CYRILLIC = /[Ѐ-ӿ]/
const err = (path, text) => ({ level: 'error', path, text })
const warn = (path, text) => ({ level: 'warn', path, text })
const str = v => (typeof v === 'string' ? v.trim() : '')
const isPrice = id => /^\d+$/.test(String(id ?? '').trim())
const TURN_LINES = ['ask', 'reprompt', 'rephrase', 'choices', 'giveUp', 'pick'], INTENT_LINES = ['react', 'recast', 'nearRecast', 'nearPrompt', 'confirm']
const INTRO_KINDS = ['text', 'voice', 'circle', 'rules']
/** Заготовки разбора (ui/dialogChatText.js → OUTRO_TEXT; совпадение сторожит тест). Голосом звучат back и кружок в конце (заключение + bye) */
export const OUTRO_KEYS = ['back', 'inexact', 'unclear', 'skippedSome', 'note', 'phraseSelf', 'phraseHelped', 'phraseMissed', 'wishDone', 'wishMissed', 'clean', 'helped', 'assisted', 'bye']
/** Какие из них плеер показывает на самом деле (outroMessages): остальные лежат в JSON без дела */
export const OUTRO_LIVE = ['back', 'wishDone', 'wishMissed', 'clean', 'helped', 'assisted', 'bye']
const MAX_OUTRO_TEXT = 200, MAX_CIRCLE = 300
const ID_FORMAT = /^[a-z0-9]+(-[a-z0-9]+)*$/i
/** Ходы образцов «Микафе» (три версии образца с одним id и их второй визит): по ним видно, что под этим id лежит уже другой диалог — своих ходов больше половины */
const MIKAFE_TURNS = [
  ['hello', 'order', 'size', 'taste', 'half', 'dessert', 'drink', 'salad', 'coffee', 'bye', 'bye-more'],
  ['order', 'size', 'taste', 'both', 'drink', 'dessert', 'why', 'bigbill', 'recall', 'bill'],
  ['hello', 'order', 'size', 'taste', 'both', 'dessert', 'why', 'bill'],
  ['drinks', 'both2', 'bigcake', 'bye'],
]
const isMikafeScene = ids => MIKAFE_TURNS.some(s => ids.filter(id => s.includes(id)).length * 2 >= ids.length)

/** Картинки и переводы ходов (первый визит или второй: at — начало пути) */
function lintTurns(turns, at, p) {
  ;(turns ?? []).forEach((t, ti) => {
    const tp = `${at}[${ti}]`
    if (t?.visual) {
      if (!VISUAL_KINDS.includes(t.visual.kind)) p.push(err(`${tp}.visual.kind`, `неизвестный вид картинки хода «${t.visual.kind ?? ''}» — есть: ${VISUAL_KINDS.join(', ')}`))
      for (const id of asList(t.visual.items)) if (!isPrice(id) && !isKnownIcon(id)) p.push(err(`${tp}.visual.items`, `картинки «${id}» нет — карточка будет пустой (список — ui/dialogIcons.js; цена — числом)`))
    }
    for (const f of TURN_LINES) for (const l of linesOf(t?.[f])) if (!str(l.ru)) p.push(err(`${tp}.${f}`, `у реплики «${l.text}» нет перевода (ru)`))
    ;(t?.intents ?? []).forEach((it, ii) => {
      const ip = `${tp}.intents[${ii}]`
      if (it?.icon && !isPrice(it.icon) && !isKnownIcon(it.icon)) p.push(err(`${ip}.icon`, `картинки «${it.icon}» нет — вариант ответа будет без картинки (список — ui/dialogIcons.js)`))
      for (const f of INTENT_LINES) for (const l of linesOf(it?.[f])) if (!str(l.ru)) p.push(err(`${ip}.${f}`, `у реплики «${l.text}» нет перевода (ru)`))
    })
  })
}

/** @returns {{ level, path, text }[]} */
export function lintMeta(d) {
  const p = []
  // id и название
  const id = str(d.id)
  if (!id) p.push(err('id', 'у финала нет id — по нему хранятся озвучка и замечания'))
  else if (!ID_FORMAT.test(id)) p.push(err('id', `id «${id}»: только латиница, цифры и дефис (например cafe-pizza)`))
  else if (id === MIKAFE_ID) {
    if (!isMikafeScene((d.turns ?? []).map(t => t?.id))) p.push(warn('id', `id «${MIKAFE_ID}» — это образец «Микафе», а ходы уже другие: новый финал с этим id делит с «Микафе» озвучку и замечания — дайте свой id`))
  }
  if (!str(d.title)) p.push(err('title', 'нет названия финала (title) — оно стоит на кнопке перехода и в итоге'))
  // сцена и просьба Пита
  if (!d.scene || typeof d.scene !== 'object' || Array.isArray(d.scene)) p.push(err('scene', 'нет сцены (scene: { place, npc, coach, brief })'))
  else if (!str(d.scene.brief?.ru)) p.push(err('scene.brief', 'нет задания Пита (scene.brief.ru) — ученик не узнает, что делать в сцене'))
  const turnIds = new Set((d.turns ?? []).map(t => t?.id)), intentIds = new Set((d.turns ?? []).flatMap(t => (t?.intents ?? []).map(i => i?.id)))
  const steps = d.scene?.brief?.steps
  if (steps != null && !Array.isArray(steps)) p.push(err('scene.brief.steps', 'шаги просьбы Пита должны быть списком'))
  for (const [i, s] of (Array.isArray(steps) ? steps : []).entries()) {
    const sp = `scene.brief.steps[${i}]`
    if (!str(s?.ru)) p.push(err(sp, 'у шага просьбы нет текста (ru)'))
    for (const f of ['got', 'fail']) for (const x of asList(s?.[f])) if (!intentIds.has(x)) p.push(err(`${sp}.${f}`, `шаг «${str(s?.ru)}»: ответа «${x}» в сцене нет${f === 'got' ? ' — шаг не закроется, вторая звезда недостижима' : ''}`))
    for (const f of ['turn', 'reach']) if (s?.[f] != null && !turnIds.has(s[f])) p.push(err(`${sp}.${f}`, `шаг «${str(s?.ru)}»: хода «${s[f]}» в сцене нет — шаг не закроется, вторая звезда недостижима`))
    if (s && !asList(s.got).length && !s.turn && !s.reach && !s.take) p.push(err(sp, `шаг «${str(s?.ru)}»: не сказано, чем он закрывается (got — ответы, turn / reach — ход, take — заказ забран)`))
  }
  if (d.wish != null) {
    const detailed = d.wish?.misses || d.wish?.item // подробный разбор заказа: список ответов не обязателен
    if (!detailed && (!Array.isArray(d.wish?.intents) || !d.wish.intents.length)) p.push(err('wish.intents', 'просьба Пита (wish) без списка ответов, которые её исполняют'))
    else for (const x of asList(d.wish.intents)) if (!intentIds.has(x)) p.push(err('wish.intents', `ответа «${x}» в сцене нет — просьба Пита не исполнится никогда`))
  }
  p.push(...lintPlace(d))
  // картинки и переводы
  lintTurns(d.turns, 'turns', p)
  lintTurns(d.revisit?.turns, 'revisit.turns', p)
  for (const [k, v] of Object.entries(d.side && typeof d.side === 'object' ? d.side : {})) for (const l of linesOf(v)) {
    if (CYRILLIC.test(l.text)) p.push(err(`side.${k}`, `русский в реплике: «${l.text}»`))
    else if (!str(l.ru)) p.push(err(`side.${k}`, `у реплики «${l.text}» нет перевода (ru)`))
  }
  // чат до сцены
  for (const [path, list] of [['intro', d.intro], ['revisit.intro', d.revisit?.intro]]) {
    if (list == null) continue
    if (!Array.isArray(list)) { p.push(err(path, 'свой чат до сцены должен быть списком сообщений')); continue }
    const auto = path === 'intro' ? [rulesStarsText(d), TICKET_TEXT, askText(d)] : [] // первый визит: это плеер ставит сам и к своему вступлению автора
    list.forEach((m, i) => {
      if (auto.includes(str(typeof m === 'string' ? m : m?.text))) p.push(err(`${path}[${i}]`, `сообщение «${str(typeof m === 'string' ? m : m.text).slice(0, 40)}…» приложение ставит само — в чате оно встанет дважды; уберите его из своего чата`))
      if (typeof m === 'string') return
      const kind = m?.kind ?? 'text'
      if (!INTRO_KINDS.includes(kind)) p.push(err(`${path}[${i}]`, `неизвестный вид сообщения «${kind}» — есть: ${INTRO_KINDS.join(', ')}`))
      else if (kind === 'circle' ? !asList(m.lines).some(str) : kind !== 'rules' && !str(m?.text)) p.push(err(`${path}[${i}]`, 'пустое сообщение в чате до сцены'))
    })
  }
  // разбор после сцены
  if (d.outro != null && (typeof d.outro !== 'object' || Array.isArray(d.outro))) p.push(err('outro', 'заготовки разбора (outro) должны быть объектом { ключ: текст }'))
  else for (const [k, v] of Object.entries(d.outro ?? {})) {
    if (!OUTRO_KEYS.includes(k)) { p.push(warn(`outro.${k}`, `неизвестная заготовка разбора «${k}» — плеер её не покажет (есть: ${OUTRO_LIVE.join(', ')})`)); continue }
    if (typeof v !== 'string') { p.push(err(`outro.${k}`, 'заготовка разбора должна быть текстом')); continue }
    if (['wishDone', 'wishMissed'].includes(k) && v.length > MAX_OUTRO_TEXT) p.push(err(`outro.${k}`, `текст в чате слишком длинный (${v.length} знаков из ${MAX_OUTRO_TEXT}) — сократите до одной-двух фраз`))
    if (['back', 'clean', 'helped', 'assisted', 'bye'].includes(k) && v.length > MAX_CIRCLE) p.push(err(`outro.${k}`, `реплика голосом слишком длинная (${v.length} знаков из ${MAX_CIRCLE}) — она озвучивается одним файлом`))
  }
  return p
}
