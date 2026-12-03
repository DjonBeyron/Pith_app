// Ноды финала-диалога на настоящем холсте урока (вкладка «Финал»): общий словарь для сборки нод из диалога (finalNodes.js), обратной сборки (finalNodesCompile.js) и редакторов нод
// (features/canvas/finalTab/nodes/). Чат Пита до сцены — обычные ноды урока (text / audio / circle / system), сцена — ноды dlg_* (типы — canvas/nodeTypes.js).
// Выход ноды = триггер, как в уроке: { id, if, then }. Здесь — что значит каждый `if` у нод сцены. Чистые данные, без React.

/** Подписи выходов: «Если …» */
export const OUT_LABEL = {
  dlg_tap: 'нажали кнопку',
  dlg_answer: 'ученик ответил',
  dlg_silent: 'молчит или «sorry?»',
  dlg_miss1: 'ответ не понят, 1-й раз',
  dlg_miss2: 'ответ не понят, 2-й раз',
  dlg_miss3: 'не вышло, 3-й раз',
  dlg_help: 'зовёт Пита',
  dlg_next: 'сцена идёт дальше',
  dlg_near1: 'почти верно, 1-й раз',
  dlg_near2: 'почти верно, 2-й раз',
  dlg_pickto: 'Мия выбирает ответ',
  dlg_then: 'следующее сообщение',
}

/** Цвета связей: ответ — зелёный, «не по сценарию» — красный, Пит — бирюзовый, обычный ход вперёд — лайм (как в уроке) */
export const OUT_COLOR = {
  dlg_tap: '#8a90a0', dlg_answer: '#4ade80', dlg_silent: '#f87171', dlg_miss1: '#f87171', dlg_miss2: '#f87171', dlg_miss3: '#f87171',
  dlg_help: '#35c2c9', dlg_next: '#b6fe3b', dlg_near1: '#f87171', dlg_near2: '#f87171', dlg_pickto: '#f87171', dlg_then: '#b6fe3b',
}

/** Какое поле хода пишет нода «Мия: ответ не по сценарию», подключённая к этому выходу. dlg_miss2: обычный ход — pick (Мия выбирает сама), ход с целью — choices */
export const EVENT_FIELD = { dlg_silent: 'rephrase', dlg_miss1: 'reprompt', dlg_miss3: 'giveUp', dlg_near1: 'nearPrompt', dlg_near2: 'nearRecast' }

export const CHAT_TYPES = ['text', 'audio', 'circle', 'system']
export const isChatNode = n => CHAT_TYPES.includes(n?.type)
export const dataOf = n => n?.typeData?.[n.type] ?? {}
/** Текст подсказки Пита из обычной ноды чата: у голосового — text, у текстового — content */
export const helpText = n => String((n?.type === 'audio' ? dataOf(n).text : dataOf(n).content) ?? '').trim()

export const out = (kind, then = null, extra = {}) => ({ id: crypto.randomUUID(), if: kind, then, color: OUT_COLOR[kind], ...extra })

/** Строки «английский + перевод» без пустых */
export const cleanLines = list => (list ?? []).map(l => ({ text: String(l?.text ?? '').trim(), ru: String(l?.ru ?? '').trim() })).filter(l => l.text).map(l => (l.ru ? l : { text: l.text }))

export const RULES_NOTE = 'Картинка: как устроена сцена (микрофон, Пит, огоньки)'

const cut = s => String(s ?? '').trim()
const plain = say => cut(say).replace(/\([^()]*\)\?/g, ' ').replace(/\(([^()|]*)\|[^()]*\)/g, '$1').replace(/[()]/g, '').replace(/\s+/g, ' ').trim() // шаблон простыми словами: «(a)? (large|big) (one)?» → «large»

/** Что делает нода сцены — одной-двумя строками для свёрнутой ноды: [{ who, text }]. Свёрнутая нода урока показывает только тип; у нод сцены без этого не видно, что случится */
export function nodeSummary(n) {
  const d = dataOf(n)
  if (n.help) return [{ who: `Если: зовёт Пита, ${n.help.level}-й раз`, text: '' }, { who: `Пит в мини-чате · ${n.type === 'text' ? 'текст' : 'голосовое'}`, text: helpText(n) || '—' }, { who: '→ Мия снова ждёт ответ', text: '' }]
  if (n.type === 'dlg_ask') return [{ who: 'Мия спрашивает', text: cut(d.ask?.[0]?.text) || '— вопроса нет —' }]
  if (n.type === 'dlg_say') return [{ who: d.target ? 'Ученик · целевая фраза' : d.transfer ? 'Ученик · перенос' : 'Ученик', text: cut(d.ideal) || plain(String(d.say ?? '').split('\n')[0]) || '— ответа нет —' },
    { who: d.retry ? 'Мия (ход не двигается)' : 'Мия', text: cut(d.react?.[0]?.text) || '—' }]
  if (n.type === 'dlg_mia') return [{ who: `Если: ${cut(d.what) || 'ответ не по сценарию'}`, text: '' }, { who: d.auto ? 'Мия (стандартная реплика)' : 'Мия', text: cut(d.lines?.[0]?.text) || '—' },
    { who: (n.triggers ?? []).some(t => t.if === 'dlg_pickto') ? '→ сама выбирает ответ, сцена идёт дальше' : '→ снова ждёт ответ ученика', text: '' }]
  if (n.type === 'dlg_pit') return d.noTarget ? [{ who: 'Если: зовёт Пита', text: '' }, { who: 'Пит в мини-чате подбадривает, Мия называет варианты', text: cut(d.choices?.[0]?.text) }, { who: '→ Мия снова ждёт ответ', text: '' }]
    : [{ who: 'Если: зовёт Пита (1-й, 2-й, 3-й раз)', text: '' }, { who: 'Пит в мини-чате подсказывает', text: [0, 1, 2].map(i => cut(d.hints?.[i]) || cut(d.hintsAuto?.[i])).filter(Boolean).join('  →  ') }, { who: '→ Мия снова ждёт ответ', text: '' }]
  if (n.type === 'dlg_outro') return [{ who: `Пит в чате${d.voice ? ' · голосовое' : ''}`, text: cut(d.title) }]
  if (n.type === 'dlg_go') return [{ who: 'Кнопка в чате', text: cut(d.label) || cut(d.labelAuto) }]
  return []
}
