import { keepColor } from '../../../shared/lib/triggerColor.js'
import { dbg } from '../../../shared/lib/debug.js'
import { checkNodes, formatIntegrity } from '../canvasIntegrity.js'
import { applyMarkup } from '../../../shared/lib/lessonMarkup.js'
import { FORMAT } from './lessonSchema.js'
import { NODE_TYPES } from '../nodeTypes.js'
import { makeNode, renumber, findFreeSpot, NODE_SLOT } from '../nodeGraph.js'
import { wordCardFromJson } from '../../wordCard/wordCardIo.js'
import { validateSceneV2 } from '../../scene/v2/sceneValidate.js'

// Обменный JSON → ноды урока. Обратная сторона exportLesson.js: восстанавливаем
// сценарий целиком, кроме файлов — их автор подкладывает в редакторе, ноды
// помечены needs.
//
// Внутренние id (варианты ответа, ячейки, слои) в обмене не участвуют, поэтому
// генерируем их заново; особые переходы по варианту привязываются обратно по
// подписи (variantLabel), а не по id.

const KNOWN_TYPES = new Set(NODE_TYPES.map(t => t.value))
const uid = () => crypto.randomUUID()

// Где у типа лежит список вариантов и по какому полю его узнавать в подписи
const VARIANT_FIELD = {
  word_choice:     ['options', 'text'],
  photo_choice:    ['photos', 'label'],
  phrase_assembly: ['distractors', 'text'],
  table:           ['distractors', 'text'],
}

function withIds(type, data) {
  const out = { ...data }
  const [field] = VARIANT_FIELD[type] ?? []
  if (field && Array.isArray(out[field])) {
    out[field] = out[field].map(v => (typeof v === 'string'
      ? { id: uid(), text: v }
      : { id: v.id ?? uid(), ...v }))
  }
  // Таблица: сетке нужны id колонок, строк и ячеек — на cellId ссылается монтаж
  if (type === 'table' && out.table) {
    const t = out.table
    out.table = {
      ...t,
      columns: (t.columns ?? []).map(c => ({ id: c.id ?? uid(), ...c })),
      rows:    (t.rows ?? []).map(r => ({ id: r.id ?? uid(), ...r })),
      cells:   (t.cells ?? []).map(c => ({
        id: c.id ?? uid(), rowspan: 1, colspan: 1, value: '', ...c,
      })),
    }
  }
  return out
}

// Особый переход по варианту (if: 'variant' + variantLabel) снова становится
// триггером с id этого варианта
function variantIdByLabel(type, data, label) {
  const [field, key] = VARIANT_FIELD[type] ?? []
  if (!field || !label) return null
  const found = (data?.[field] ?? []).find(v => (v?.[key] ?? '') === label)
  return found?.id ?? null
}

const TABLE_PAIR = ['table_correct', 'table_wrong']

export function importLesson(input, { startX = 120, startY = 80 } = {}) {
  const json = typeof input === 'string' ? JSON.parse(input) : input
  if (!json || typeof json !== 'object') throw new Error('Это не JSON-объект')
  if (json.format && json.format !== FORMAT) {
    throw new Error(`Чужой формат: ${json.format}. Ожидался ${FORMAT}`)
  }
  // Файл — это три независимые части (lessonParts.js): скрипт урока (nodes), колода
  // (reviewCards) и справка слова (wordCard). Нужна хотя бы одна
  const rawNodes = Array.isArray(json.nodes) ? json.nodes : []
  const hasCards = Array.isArray(json.reviewCards) && json.reviewCards.length > 0
  const hasWordCard = !!json.wordCard && typeof json.wordCard === 'object'
  if (!rawNodes.length && !hasCards && !hasWordCard) {
    throw new Error('В файле нет массива nodes (и нет ни reviewCards, ни wordCard)')
  }

  dbg('[IMPORT] разбираю файл:', `${rawNodes.length} нод`, `формат ${json.format ?? '—'}`)

  const warnings = []
  const idByRef = new Map()
  const built = []
  // Ноды с одинаковым или почти одинаковым pos из чужого/битого экспорта
  // легли бы точно друг на друга и были бы неотличимы на холсте — findFreeSpot
  // (та же функция, что расставляет ноды при вставке «+»/с порта, см.
  // nodeGraph.js) спускает такую ноду на ряд ниже, остальных не трогая
  let nudged = 0

  rawNodes.forEach((raw, i) => {
    const ref = raw.ref ?? `n${i + 1}`
    if (!KNOWN_TYPES.has(raw.type)) {
      warnings.push(`${ref}: неизвестный тип «${raw.type}» — нода пропущена`)
      return
    }
    const [rawX, rawY] = Array.isArray(raw.pos) ? raw.pos : [startX + built.length * NODE_SLOT, startY]
    const { x, y } = findFreeSpot(built.map(b => b.node), rawX, rawY)
    if (y !== rawY) nudged++
    const node = makeNode(built.length + 1, x, y, raw.type)
    const data = withIds(raw.type, applyMarkup(raw.data ?? {}))
    node.typeData = { ...node.typeData, [raw.type]: { ...node.typeData[raw.type], ...data } }
    // Сцена переносится как есть; битый снимок не отвергаем (нода покажет фолбэк), но предупреждаем
    if (raw.type === 'scene' && data.scene != null) {
      const errs = validateSceneV2(data.scene)
      if (errs.length) warnings.push(`${ref}: сцена не проходит проверку формата v2 (${errs.slice(0, 2).join('; ')}${errs.length > 2 ? '; …' : ''})`)
    }
    if (raw.size) node.size = raw.size
    if (raw.note != null) node.note = raw.note
    idByRef.set(ref, node.id)
    built.push({ node, raw, ref })
  })

  // Второй проход: переходы и сигналы ошибок — все ноды уже есть, ref-ы известны
  for (const { node, raw, ref } of built) {
    const data = node.typeData[node.type]

    // signals[].ref (сигналы ошибок table/phrase_assembly, см. PROJECT.md) —
    // n-ref из файла меняем на реальный id ноды урока, тем же приёмом, что и
    // then у триггеров ниже. Сигнал на исчезнувшую/незнакомую ноду просто не
    // попадает в результат — это не связь основного потока графа, отдельно
    // не предупреждаем
    if (Array.isArray(data?.signals) && data.signals.length) {
      data.signals = data.signals
        .map(s => ({ slot: s.slot, ref: idByRef.get(s.ref) ?? null }))
        .filter(s => s.ref != null)
    }

    let list = Array.isArray(raw.triggers) ? raw.triggers : []
    if (!list.length) continue
    // Таблица в режиме авто/ручной ходит дальше по table_correct/table_wrong: холст при открытии пересобирает её триггеры именно в эту пару и
    // теряет любой другой (timer, played) вместе с переходом — цепочка урока обрывалась на этой ноде. Приводим к паре сразу
    if (node.type === 'table' && (data?.mode ?? 'dictator') !== 'demo' && !list.some(t => TABLE_PAIR.includes(t.if))) {
      const go = list.find(t => t.then)?.then ?? null
      list = [{ if: 'table_correct', then: go }, { if: 'table_wrong', then: null }]
      warnings.push(`${ref}: у таблицы в режиме «${data?.mode ?? 'dictator'}» переход заменён на table_correct (иначе холст теряет связь)`)
    }
    node.triggers = list.map(t => {
      const ifKey = t.if === 'variant'
        ? variantIdByLabel(node.type, data, t.variantLabel)
        : t.if
      if (t.if === 'variant' && !ifKey) {
        warnings.push(`${ref}: не нашёл вариант «${t.variantLabel}» — особый переход пропущен`)
      }
      let then = null
      if (t.then) {
        then = idByRef.get(t.then) ?? null
        if (!then) warnings.push(`${ref}: переход на неизвестную ноду «${t.then}»`)
      }
      return {
        id: uid(),
        if: ifKey ?? t.if,
        ...(t.ms != null ? { ms: t.ms } : {}),
        ...(t.offsetMs != null ? { offsetOn: true, offsetMs: t.offsetMs } : {}),
        then,
        ...keepColor(t),
      }
    }).filter(t => t.if)
  }

  const nodes = renumber(built.map(b => b.node))
  const links = nodes.reduce((sum, n) => sum + (n.triggers ?? []).filter(t => t.then).length, 0)
  // Файл без единой связи — обычно это не «такой сценарий», а забытые then:
  // ноды приедут, но останутся россыпью, и понять это по холсту трудно
  if (nodes.length > 1 && links === 0) {
    warnings.push('В файле нет ни одной связи между нодами (then у всех триггеров пустой)')
  }

  // replyToSeq — сырой номер seq, а не ref: в отличие от триггеров его никто
  // не проверяет автоматически. Ловим два случая брака: ссылка на
  // несуществующий seq и ссылка вперёд (цитата на то, что ещё не прозвучало)
  for (const n of nodes) {
    const replyToSeq = n.typeData?.[n.type]?.replyToSeq
    if (!replyToSeq) continue
    const target = nodes.find(t => t.seq === replyToSeq)
    if (!target) {
      warnings.push(`#${n.seq} ${n.type}: replyToSeq ${replyToSeq} — такой ноды нет`)
    } else if (replyToSeq >= n.seq) {
      warnings.push(`#${n.seq} ${n.type}: replyToSeq ${replyToSeq} указывает вперёд по сценарию — цитата должна быть на уже прозвучавшее`)
    }
  }

  const health = checkNodes(nodes)
  dbg('[IMPORT] собрано:', `${nodes.length} нод`, `${links} связей`,
    warnings.length ? `предупреждений ${warnings.length}` : 'без предупреждений',
    nudged ? `· раздвинул ${nudged} нод, наехавших друг на друга` : '')
  dbg('[IMPORT]', formatIntegrity(health))

  // Зоны — необязательная часть файла (см. exportLesson.js), чисто визуальная
  // разметка холста автора. Id пересоздаём заново, как и у нод: это локальный
  // идентификатор списка, ни на что не ссылается
  const zones = Array.isArray(json.zones)
    ? json.zones
        .filter(z => z && Number.isFinite(z.x) && Number.isFinite(z.y)
          && Number.isFinite(z.width) && Number.isFinite(z.height))
        .map(z => ({
          id: uid(),
          x: z.x, y: z.y,
          width: Math.max(1, z.width),
          height: Math.max(1, z.height),
          label: typeof z.label === 'string' ? z.label : '',
          // Битый/чужой цвет не берём — ZoneBox.jsx сам откатится на цвет по
          // умолчанию без этого поля (см. zoneOps.js, DEFAULT_ZONE_COLOR)
          ...(typeof z.color === 'string' && /^#[0-9a-f]{6}$/i.test(z.color) ? { color: z.color } : {}),
        }))
    : []

  // Колода повтора (см. exportLesson.js): каждая карточка собирается тем же
  // импортом, со своими ref. Битая карточка — предупреждение, не отказ всего файла
  const reviewCards = []
  ;(Array.isArray(json.reviewCards) ? json.reviewCards : []).forEach((card, i) => {
    if (!Array.isArray(card?.nodes) || !card.nodes.length) return
    try {
      const r = importLesson({ nodes: card.nodes })
      r.warnings.forEach(w => warnings.push(`карточка ${i + 1}: ${w}`))
      // Все ноды карточки оказались неизвестного типа — пустую не заводим
      if (r.nodes.length) reviewCards.push({ id: uid(), nodes: r.nodes })
    } catch (e) {
      warnings.push(`карточка ${i + 1}: ${e.message}`)
    }
  })

  // Справка слова (см. wordCardIo.js): годные блоки берём, остальное — предупреждения
  const wc = wordCardFromJson(json.wordCard)
  warnings.push(...wc.warnings)

  return {
    nodes,
    zones,
    links,
    warnings,
    reviewCards,
    wordCard: wc.card,
    // какие части были в файле (для окна импорта): nodes — даже если все они оказались негодными
    has: { lesson: rawNodes.length > 0, reviewCards: hasCards, wordCard: hasWordCard },
    title: json.lesson?.title ?? '',
    lessonId: typeof json.lesson?.lessonId === 'string' ? json.lesson.lessonId : null,
  }
}
