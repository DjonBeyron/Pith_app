// Линтер независимости финала (зовёт dialogLintMeta.js): у каждого финала свой id (opts.takenIds — id финалов других уроков; без списка проверка пропускается), явный предмет
// в конце, свои тексты (не оставшиеся от образца «Микафе»), подписи ходов, заполненные заглушки каркаса «Новый финал» и ссылки подробного разбора заказа (wish.misses / item)
// на настоящие ответы сцены. Копия образца (его id и его ходы — data/sampleCopy.js) своих правил не нарушает. Чистые функции, без React.
import { asList } from './dialogLines.js'
import { MIKAFE_ID } from './mikafeBrief.js'
import { MIKAFE_TEXTS, MIKAFE_NAMES, MIKAFE_ORDER, MIKAFE_REVISIT } from './mikafeData.js'
import { MIKAFE_PARTS } from './mikafeParts.js'
import { PICKUPS } from '../pickups/pickupRegistry.js'
import { isSampleCopy, hasSampleTurns } from '../data/sampleCopy.js'

/** Заглушка каркаса «Новый финал» (data/newFinal.js): пока она стоит в тексте, финал не записать */
export const FILL = 'ЗАПОЛНИТЕ'
const err = (path, text) => ({ level: 'error', path, text })
const warn = (path, text) => ({ level: 'warn', path, text })
const same = (a, b) => a != null && b != null && JSON.stringify(a) === JSON.stringify(b)
const MAX_FILL = 12

/** Пути всех строк с заглушкой */
function fillPaths(v, path, out) {
  if (typeof v === 'string') { if (v.includes(FILL)) out.push(path) } else if (Array.isArray(v)) v.forEach((x, i) => fillPaths(x, `${path}[${i}]`, out))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (k !== 'voice') fillPaths(x, path ? `${path}.${k}` : k, out)
  return out
}

/** Тексты, дословно оставшиеся от образца, у финала с другими ходами */
function sampleLeftovers(d) {
  const p = []
  const left = (path, what) => p.push(warn(path, `${what} дословно как у образца «Микафе», а сцена другая — перепишите под свой финал`))
  for (const [k, v] of Object.entries(d.texts ?? {})) if (same(v, MIKAFE_TEXTS[k])) left(`texts.${k}`, 'текст')
  for (const [k, v] of Object.entries(d.outro ?? {})) if (same(v, MIKAFE_PARTS.outro[k])) left(`outro.${k}`, 'заготовка разбора')
  for (const k of ['misses', 'item', 'doneExtra']) if (same(d.wish?.[k], MIKAFE_ORDER[k])) left(`wish.${k}`, 'разбор заказа')
  if (same(d.scene?.brief?.ru, MIKAFE_PARTS.scene.brief.ru)) left('scene.brief', 'задание Пита')
  if (same(d.lesson, MIKAFE_PARTS.lesson)) left('lesson', 'репетиция')
  else if (d.lesson && typeof d.lesson === 'object') for (const k of ['intro', 'outro', 'key']) if (same(d.lesson[k], MIKAFE_PARTS.lesson[k])) left(`lesson.${k}`, 'текст репетиции')
  for (const k of ['wish', 'outro']) if (same(d.revisit?.[k], MIKAFE_REVISIT[k])) left(`revisit.${k}`, 'текст второго визита')
  if (same(d.scene?.names?.place?.sign, MIKAFE_NAMES.place.sign)) p.push(warn('scene.names.place.sign', `вывеска «${MIKAFE_NAMES.place.sign}» осталась от образца — впишите свою или уберите поле (возьмётся из места)`))
  return p
}

/** @param {{ takenIds?: string[] }} [opts] takenIds — id финалов ДРУГИХ уроков @returns {{ level, path, text }[]} */
export function lintOwn(d, opts = {}) {
  const p = []
  const id = typeof d.id === 'string' ? d.id.trim() : ''
  const sample = isSampleCopy(d)
  if (id && Array.isArray(opts.takenIds) && opts.takenIds.includes(id)) p.push(err('id', `id «${id}» уже занят финалом другого урока: по id хранятся озвучка, замечания и отметки ученика — дайте этому финалу свой id`))
  else if (id === MIKAFE_ID && !sample) p.push(warn('id', `id «${MIKAFE_ID}» — это образец «Микафе», а ходы уже другие: новый финал с этим id делит с «Микафе» озвучку и замечания — дайте свой id`))
  if (d.scene && typeof d.scene === 'object' && d.scene.pickup == null && !sample) p.push(err('scene.pickup', `укажите предмет в конце сцены (scene.pickup: ${PICKUPS.map(x => x.id).join(' или ')}) — панель «Сцена» → «Предмет в конце»`))
  const fills = fillPaths(d, '', [])
  for (const path of fills.slice(0, MAX_FILL)) p.push(err(path, 'заполните: здесь осталась заглушка нового финала'))
  if (fills.length > MAX_FILL) p.push(err('', `заполните: заглушек нового финала ещё ${fills.length - MAX_FILL}`))
  if (!hasSampleTurns(d)) p.push(...sampleLeftovers(d))
  ;[['turns', d.turns], ['revisit.turns', d.revisit?.turns]].forEach(([at, turns]) => (turns ?? []).forEach((t, i) => {
    if (t && !(typeof t.label === 'string' && t.label.trim())) p.push(warn(`${at}[${i}].label`, `дайте ходу «${t.id ?? i}» подпись (label, например «про напиток»): по ней Пит называет место в разборе — без неё будет общее «в разговоре»`))
  }))
  // подробный разбор заказа: ответы, на которые он ссылается, должны быть в сцене (у копии образца не сверяем: одно описание заказа на все версии «Микафе», лишние ссылки там безвредны)
  const intentIds = new Set([...(d.turns ?? []), ...(d.revisit?.turns ?? [])].flatMap(t => (t?.intents ?? []).map(i => i?.id)))
  const check = (path, ids, what) => { if (sample) return; for (const x of asList(ids)) if (!intentIds.has(x)) p.push(err(path, `${what}: ответа «${x}» в сцене нет — это условие не сработает никогда`)) }
  const wish = d.wish && typeof d.wish === 'object' ? d.wish : {}
  if (wish.misses != null && !Array.isArray(wish.misses)) p.push(err('wish.misses', 'разбор заказа (wish.misses) должен быть списком групп { unless, cases: [{ got, text }] }'))
  for (const [gi, g] of (Array.isArray(wish.misses) ? wish.misses : []).entries()) {
    check(`wish.misses[${gi}].unless`, g?.unless, 'разбор заказа, «кроме случаев»')
    if (!Array.isArray(g?.cases) || !g.cases.length) p.push(err(`wish.misses[${gi}].cases`, 'в группе разбора заказа нет случаев (cases: [{ got, text }])'))
    for (const [ci, c] of (Array.isArray(g?.cases) ? g.cases : []).entries()) {
      check(`wish.misses[${gi}].cases[${ci}].got`, c?.got, 'разбор заказа')
      if (!(typeof c?.text === 'string' && c.text.trim())) p.push(err(`wish.misses[${gi}].cases[${ci}].text`, 'у случая разбора заказа нет текста — Питу нечего сказать'))
    }
  }
  if (wish.item != null) {
    if (!(typeof wish.item?.name === 'string' && wish.item.name.trim())) p.push(err('wish.item.name', 'у принесённого нет названия (wish.item.name) — оно подставляется в {заказ}'))
    for (const k of ['before', 'after']) for (const [i, part] of (Array.isArray(wish.item?.[k]) ? wish.item[k] : []).entries()) check(`wish.item.${k}[${i}].got`, part?.got, 'название принесённого')
  }
  return p
}
