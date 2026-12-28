// Ноды финала-диалога на настоящем холсте урока (вкладка «Финал»): общий словарь для сборки нод из диалога (finalNodes.js), обратной сборки (finalNodesCompile.js) и редакторов нод
// (features/canvas/finalTab/nodes/). Чат Пита до сцены — обычные ноды урока (text / audio / circle / system), сцена — ноды dlg_* (типы — canvas/nodeTypes.js).
// Выход ноды = триггер, как в уроке: { id, if, then }. Здесь — что значит каждый `if` у нод сцены. Чистые данные, без React.
// Ещё — данные нод хода и ответа из диалога (askData / sayData): ими пользуется и раскладка, и обратная сборка — та сравнивает правку с тем, что было, и нетронутое поле оставляет как в JSON.
import { asList, linesOf } from '../engine/dialogLines.js'

/** Подписи выходов: «Если …» */
export const OUT_LABEL = {
  dlg_tap: 'нажали кнопку',
  dlg_answer: 'ученик ответил',
  dlg_silent: 'молчит или «sorry?»',
  dlg_miss1: 'ответ не понят, 1-й раз',
  dlg_miss2: 'ответ не понят, 2-й раз',
  dlg_miss3: 'не вышло, 3-й раз',
  dlg_next: 'сцена идёт дальше',
  dlg_near1: 'почти верно, 1-й раз',
  dlg_near2: 'почти верно, 2-й раз',
  dlg_pickto: 'Мия выбирает ответ',
  dlg_then: 'следующее сообщение',
}

/** Цвета связей: ответ — зелёный, «не по сценарию» — красный, Пит — бирюзовый, обычный ход вперёд — лайм (как в уроке) */
export const OUT_COLOR = {
  dlg_tap: '#8a90a0', dlg_answer: '#4ade80', dlg_silent: '#f87171', dlg_miss1: '#f87171', dlg_miss2: '#f87171', dlg_miss3: '#f87171',
  dlg_next: '#b6fe3b', dlg_near1: '#f87171', dlg_near2: '#f87171', dlg_pickto: '#f87171', dlg_then: '#b6fe3b',
}

/** Какое поле хода пишет нода «Мия: ответ не по сценарию», подключённая к этому выходу. dlg_miss2: обычный ход — pick (Мия выбирает сама), ход с целью — choices */
export const EVENT_FIELD = { dlg_silent: 'rephrase', dlg_miss1: 'reprompt', dlg_miss3: 'giveUp', dlg_near1: 'nearPrompt', dlg_near2: 'nearRecast' }

export const CHAT_TYPES = ['text', 'audio', 'circle', 'system']
export const isChatNode = n => CHAT_TYPES.includes(n?.type)
/** Нода «авто» (dlg_auto): сообщение чата до сцены, которое плеер ставит сам. В цепочку сообщений автора не входит и в dialog.intro не пишется */
export const AUTO_NOTE = 'Это сообщение приложение добавляет само (задание, условие билета, вопрос о репетиции) — на этом месте в чате. В диалог оно не записывается и здесь не правится; удалите ноду — при игре сообщение всё равно придёт'
export const dataOf = n => n?.typeData?.[n.type] ?? {}

export const out = (kind, then = null, extra = {}) => ({ id: crypto.randomUUID(), if: kind, then, color: OUT_COLOR[kind], ...extra })

/** Строки «английский + перевод» без пустых */
export const cleanLines = list => (list ?? []).map(l => ({ text: String(l?.text ?? '').trim(), ru: String(l?.ru ?? '').trim() })).filter(l => l.text).map(l => (l.ru ? l : { text: l.text }))

/** Реплики для полей ноды: «английский + перевод», пустой список — одна пустая строка для ввода */
export const lines = list => { const l = linesOf(list).map(x => ({ text: x.text ?? '', ru: x.ru ?? '' })); return l.length ? l : [{ text: '', ru: '' }] }

/** Данные ноды «Мия спрашивает» из хода; raw — ход как в JSON (без ответов): всё, чего нет в полях ноды, едет в нём */
export const askData = turn => { const { intents: _i, ...raw } = turn; return { id: turn.id, label: turn.label ?? '', role: turn.role ?? '', ask: lines(turn.ask), visualKind: turn.visual?.kind ?? '', visualItems: (turn.visual?.items ?? []).join(', '), raw } }

/** Данные ноды «Ответ ученика» из ответа; rule — правило перехода списком (со счётчиком), иначе null */
export const sayData = (it, rule = null) => ({ id: it.id, say: asList(it.say).join('\n'), ideal: it.ideal ?? '', ru: it.ru ?? '', fillers: (it.fillers ?? []).join(', '), target: !!it.target, transfer: !!it.transfer, retry: !!it.retry,
  react: lines(it.react), recast: linesOf(it.recast).length ? lines(it.recast) : [], raw: it, rule: Array.isArray(rule) ? rule : null })

export const RULES_NOTE = 'Картинка: как устроена сцена (микрофон, Пит, огоньки)'

const cut = s => String(s ?? '').trim()
const plain = say => cut(say).replace(/\([^()]*\)\?/g, ' ').replace(/\(([^()|]*)\|[^()]*\)/g, '$1').replace(/[()]/g, '').replace(/\s+/g, ' ').trim() // шаблон простыми словами: «(a)? (large|big) (one)?» → «large»

/** Что делает нода сцены — одной-двумя строками для свёрнутой ноды: [{ who, text }]. Свёрнутая нода урока показывает только тип; у нод сцены без этого не видно, что случится */
export function nodeSummary(n, npc = 'Мия') { // npc — имя собеседника сцены из данных финала (scene.npc / scene.names): на холсте другого финала вместо «Мия» стоит его собеседник
  const d = dataOf(n)
  if (n.type === 'dlg_ask') return [{ who: `${npc} спрашивает`, text: cut(d.ask?.[0]?.text) || '— вопроса нет —' }]
  if (n.type === 'dlg_say') return [{ who: d.target ? 'Ученик · целевая фраза' : d.transfer ? 'Ученик · перенос' : 'Ученик', text: cut(d.ideal) || plain(String(d.say ?? '').split('\n')[0]) || '— ответа нет —' },
    { who: d.retry ? `${npc} (ход не двигается)` : npc, text: cut(d.react?.[0]?.text) || '—' }]
  if (n.type === 'dlg_mia') return [{ who: `Если: ${cut(d.what) || 'ответ не по сценарию'}`, text: '' }, { who: d.auto ? `${npc} (стандартная реплика)` : npc, text: cut(d.lines?.[0]?.text) || '—' },
    { who: (n.triggers ?? []).some(t => t.if === 'dlg_pickto') ? '→ сама выбирает ответ, сцена идёт дальше' : '→ снова ждёт ответ ученика', text: '' }]
  if (n.type === 'dlg_outro') return [{ who: `Пит в чате${d.voice ? ' · голосовое' : ''}`, text: cut(d.title) }]
  if (n.type === 'dlg_auto') return [{ who: 'Пит · авто (ставит приложение)', text: cut(d.content) }]
  if (n.type === 'dlg_go') return [{ who: 'Кнопка в чате', text: cut(d.label) || cut(d.labelAuto) }]
  return []
}
