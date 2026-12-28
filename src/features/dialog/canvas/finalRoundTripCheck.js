// Проверка кругового пути холста финала: диалог → ноды (finalNodes.js) → диалог (finalNodesCompile.js) должен вернуться тем же, кроме положения нод (dialog.canvas).
// Если нет — холст при первой же правке (или перетаскивании ноды) молча изменит финал. Зовёт шлюз scripts/final-gate.mjs; чистая функция, работает в node.
import { dialogToNodes } from './finalNodes.js'
import { nodesToDialog } from './finalNodesCompile.js'

const canon = v => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x)) // порядок ключей не важен
const noCanvas = d => { const { canvas: _c, ...rest } = d; return rest }

/** Что изменилось между диалогами: пути полей верхнего уровня и ходов */
function diffPaths(a, b, visit) {
  const out = []
  const turns = d => (visit === 2 ? d.revisit?.turns : d.turns) ?? []
  const at = visit === 2 ? 'revisit.turns' : 'turns'
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (canon(a[k]) === canon(b[k])) continue
    if (k !== (visit === 2 ? 'revisit' : 'turns')) { out.push(k); continue }
    const was = turns(a), now = turns(b)
    if (visit === 2) for (const f of new Set([...Object.keys(a.revisit ?? {}), ...Object.keys(b.revisit ?? {})])) if (f !== 'turns' && canon(a.revisit?.[f]) !== canon(b.revisit?.[f])) out.push(`revisit.${f}`)
    if (was.length !== now.length) out.push(`${at} (ходов было ${was.length}, стало ${now.length})`)
    was.forEach((t, i) => {
      const n = now.find(x => x.id === t.id)
      if (!n) { out.push(`${at}[${i}] «${t.id}» пропал`); return }
      for (const f of new Set([...Object.keys(t), ...Object.keys(n)])) if (canon(t[f]) !== canon(n[f])) out.push(`${at}[${i}] «${t.id}».${f}`)
    })
  }
  return out
}

/** @returns {{ level: 'error', path: string, text: string }[]} — пусто: холст диалог не меняет */
export function roundTripProblems(dialog) {
  const p = []
  for (const visit of dialog?.revisit?.turns?.length ? [1, 2] : [1]) {
    let back
    try { const { nodes, zones } = dialogToNodes(dialog, visit); back = nodesToDialog(dialog, visit, nodes, zones) } catch (e) { p.push({ level: 'error', path: 'canvas', text: `холст не смог разложить диалог (визит ${visit}): ${e?.message ?? e}` }); continue }
    for (const path of diffPaths(noCanvas(dialog), noCanvas(back), visit)) p.push({ level: 'error', path, text: `холст меняет это поле при первой же правке (визит ${visit}): диалог → ноды → диалог вернулся другим` })
  }
  return p
}
