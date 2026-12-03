import { makeDefaultTriggers, getLastNodeType } from './nodeDefaults.js'

// Ширина развёрнутой (max) ноды — см. .canvasNodeMax в src/styles/canvas/nodes.css
export const NODE_W = 308
// Зазор между соседними нодами — 20% ширины ноды: новая нода встаёт рядом,
// но не вплотную, чтобы связь между ними была видна
export const NODE_GAP = Math.round(NODE_W * 0.2)
// Шаг сетки по горизонтали = нода + зазор. Общий для CanvasBoard
// (drag/insert) и ProductionList.
export const NODE_SLOT = NODE_W + NODE_GAP
// Вертикальный шаг между ветками одной ноды: вторая и следующая связи
// уходят вниз, а не расталкивают граф вправо
export const NODE_ROW = 420

// Порядковые номера следуют порядку графа: вход (нода без входящих связей) = #1,
// дальше — обход по триггерам. Несвязанные ноды идут после, в старом порядке.
// Общая для canvas и production-списка: оба вида одного и того же урока должны
// нумеровать ноды одинаково.
export function computeSeqMap(nodes) {
  const incoming = new Set()
  nodes.forEach(n => (n.triggers ?? []).forEach(t => { if (t.then) incoming.add(t.then) }))
  const byId  = Object.fromEntries(nodes.map(n => [n.id, n]))
  const bySeq = nodes.slice().sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0))
  const order = []
  const seen  = new Set()
  function visit(n) {
    if (!n || seen.has(n.id)) return
    seen.add(n.id)
    order.push(n.id)
    ;(n.triggers ?? []).forEach(t => visit(byId[t.then]))
  }
  bySeq.filter(n => !incoming.has(n.id)).forEach(visit) // корни графа
  bySeq.forEach(visit)                                  // циклы и осколки
  return new Map(order.map((id, i) => [id, i + 1]))
}

// Применяет перенумерацию к списку нод (без изменений — возвращает тот же массив)
export function renumber(list) {
  const seqMap = computeSeqMap(list)
  if (list.every(n => seqMap.get(n.id) === n.seq)) return list
  return list.map(n => ({ ...n, seq: seqMap.get(n.id) }))
}

// Патч одной ноды: объект полей ИЛИ функция (node) => объект. Функцию шлёт
// NodeContentEditor.updateTypeData — патч считается от актуальной ноды
// (PROJECT.md «Гонка обновлений typeData»); просто распаковать её нельзя —
// у функции нет своих полей, правка молча терялась бы
export function applyNodePatch(node, patch) {
  return { ...node, ...(typeof patch === 'function' ? patch(node) : patch) }
}

// wantType — тип выбран в меню создания; без него берётся последний
// использованный
export function makeNode(seq, x, y, wantType) {
  const type = wantType ?? getLastNodeType()
  return {
    id: crypto.randomUUID(),
    seq,
    x,
    y,
    size: 'max',
    type,
    triggers: makeDefaultTriggers(type),
    typeData: {
      audio:       { file_id: null },
      photo:       { file_id: null, crop: { x: 0, y: 0, scale: 1 } },
      video:       { file_id: null, crop: { x: 0, y: 0, scale: 1 } },
      circle:      { file_id: null, crop: { x: 0, y: 0, scale: 1 } },
      // Сцена «два кота»: встроенный снимок v2 (scene/v2/sceneNode.js), режим пузырь/кружок, облачки,
      // запуск авто через 500 мс после появления сообщения (или вручную)
      scene:       { scene: null, sceneId: null, mode: 'bubble', showBubbles: true, start: 'auto', startDelayMs: 500 },
      text:        { content: '', replyToSeq: null, hardWrap: false },
      word_choice:     { options: [], responseCorrect: '', responseWrong: '', sendPickToChat: false },
      phrase_assembly: { words: [], distractors: [], responseCorrect: '', responseWrong: '', replyToSeq: null },
      // Составь предложение: фраза с пропусками ("___" в тексте, буквально
      // три подчёркивания) — пропуск может быть целым словом или буквами
      // внутри слова, механика (и поле blanks) для обоих случаев одна
      // translation — необязательный русский перевод той же фразы (те же
      // "___"), для кнопки-подсказки в плеере (см. FillBlanksPanel.jsx)
      fill_blanks:     { template: '', blanks: [], translation: '', responseCorrect: '', responseWrong: '', replyToSeq: null },
      // Напечатай слово: слово + дополнительные буквы (светятся на клавиатуре вместе с буквами
      // слова, выбираются вручную, см. TypeWordPanel.jsx)
      type_word:       { word: '', extraLetters: '', responseCorrect: '', responseWrong: '', replyToSeq: null },
      // Сказать фразу: phrase — английский эталон (проверяемый текст «под капотом»; ученику панель его не показывает — задание формулирует
      // сообщение автора перед модулем); translation — справочный перевод; keywords — ключевые слова через запятую (должны прозвучать
      // обязательно); threshold — % слов эталона для «засчитано»; lang — язык распознавания; listenAudio — кнопка «Послушать» (озвучка
      // из базы слов; по умолчанию включена, поле не нужно); strict — «Строго» (100% слов, без опечаток, консенсус interim+final):
      // у НОВЫХ нод включено, у существующих отсутствие поля = выключено (поведение не меняется); hintsOn — подсказки в чат после неудачной
      // попытки (нет поля = включены; тексты hintSilence/hintMismatch/hintPartial пустые = стандартные, см. sayTexts.js); voiceReply — «голосовое с текстом» (реплика ученика ещё и голосовым; нет поля = только текст, по умолчанию не пишем)
      say_phrase:      { phrase: '', translation: '', keywords: '', threshold: 70, lang: 'en-US', strict: true, hintsOn: true },
      pin_message:     { content: '' },
      system:          { content: '' },
      // Реакция как в мессенджере: своего пузыря нет, эмодзи прилипает к
      // сообщению выше. target: 'student' — к ответу ученика (справа),
      // 'teacher' — к реплике учителя (слева)
      reaction:        { emoji: '👍', target: 'student' },
      sticker:         { file_id: null, crop: { x: 0, y: 0, scale: 1 }, muted: true, isVideo: false, replyToSeq: null, caption: '', autoSound: false },
      photo_choice:    { photos: [], correctIndexes: [], responseCorrect: '', responseWrong: '' },
      // Подпись по умолчанию — коротко объясняет саму суть карточки с первого
      // раза (что это не обязательная часть текущего урока, можно открыть
      // сейчас или сохранить закладкой). Автор может стереть/переписать
      lesson_ref:      { isModule: false, targetId: null, targetTitle: '', caption: 'Открой сейчас или сохрани на потом' },
      rotate_phone:    { content: 'Повтори за диктором' },
      // Новая таблица — ручной режим: диктант требует озвучки и монтажа, а
      // ставится он куда реже. Старые ноды без поля mode остаются диктантом
      table:           { mode: 'manual' },
      dlg_go:          { label: '', hello: '' },
      dlg_ask:         { id: '', label: '', role: '', ask: [{ text: '', ru: '' }], visualKind: '', visualItems: '' },
      dlg_say:         { id: '', say: '', ideal: '', fillers: '', react: [{ text: '', ru: '' }], recast: [] },
      dlg_mia:         { lines: [{ text: '', ru: '' }] },
      dlg_pit:         { hints: ['', '', ''], choices: [] },
      dlg_outro:       { step: '', texts: {} },
    },
  }
}

// Свободное место под новую ноду рядом с исходной.
//
// Раньше вставка расталкивала соседей: всё, что правее, уезжало на слот вправо.
// На собранном графе это перекраивало расстановку целиком — автор терял свою
// раскладку из-за одной новой ноды. Теперь никого не двигаем: ставим ноду на
// желаемое место, а если оно занято — спускаемся ниже, пока не найдём пустое.
const GAP_X = NODE_SLOT * 0.8
const GAP_Y = NODE_ROW * 0.6

export function findFreeSpot(nodes, x, y) {
  const taken = ny => (nodes ?? []).some(n =>
    Math.abs((n.x ?? 0) - x) < GAP_X && Math.abs((n.y ?? 0) - ny) < GAP_Y)
  let ny = y
  // Потолок на всякий случай: пустое место найдётся задолго до него
  for (let i = 0; i < 60 && taken(ny); i++) ny += NODE_ROW
  return { x, y: ny }
}
