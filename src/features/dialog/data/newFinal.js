// Начало нового финала без образца: «Новый финал» — пустой каркас (свой id, место и собеседник из реестров, без предмета, два хода — приветствие и прощание; тексты — заглушки,
// которые линтер не даёт записать, пока они не заполнены) и «Копия как новый» — тот же диалог под новым id (озвучка остаётся рабочей, но унаследованной: файлы оригинала копия
// не удаляет; метки версии образца нет). Ничего из образца «Микафе» в каркас не попадает. Чистые функции, без React.
import { FILL } from '../engine/dialogLintOwn.js'
import { markInherited } from '../dialogVoiceInherit.js'

const norm = s => String(s ?? '').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '')

/** Свободный id на основе base: сам base, иначе base-2, base-3… (taken — id финалов других уроков) */
export function freeId(base, taken = []) {
  const root = norm(base).replace(/-\d+$/, '') || 'final'
  const busy = new Set(taken)
  if (!busy.has(norm(base)) && norm(base)) return norm(base)
  for (let n = 2; ; n++) if (!busy.has(`${root}-${n}`)) return `${root}-${n}`
}

const line = (text, ru) => [{ text, ru }]

/** Пустой каркас финала: проходит разбор и открывается на холсте; записать можно после того, как заглушки «ЗАПОЛНИТЕ» заменены своим текстом */
export function newFinalDialog(taken = []) {
  return {
    format: 'pit-dialog', v: 1, id: freeId('final-new', taken), title: `${FILL}: название финала`,
    scene: { place: 'cafe', npc: 'mia', coach: 'pit', pickup: 'none', brief: { ru: `${FILL}: задание Пита — что сделать в сцене, одна-две короткие фразы` } },
    texts: { hello: [`${FILL}: первая реплика кружка Пита перед сценой`, `${FILL}: вторая реплика кружка`], task: `${FILL}: задание одной фразой (текстом после кружка)` },
    target: { phrase: `${FILL}: главная фраза модуля по-английски`, ru: `${FILL}: её перевод` },
    start: 'hello',
    turns: [
      { id: 'hello', label: 'про приветствие', role: 'warmup', pickIntent: 'hi', ask: line('Hello!', 'Здравствуйте!'), pick: line('Okay. Hello.', 'Ладно. Здравствуйте.'), intents: [{ id: 'hi', say: ['(hi|hello)'], ideal: 'Hello', ru: 'здравствуйте', react: [] }], next: 'bye' },
      { id: 'bye', label: 'про прощание', role: 'close', pickIntent: 'thanks', ask: line('Goodbye!', 'До свидания!'), pick: line('Okay. Bye!', 'Ладно. Пока!'), intents: [{ id: 'thanks', say: ['(thanks|thank you|bye|goodbye)'], ideal: 'Thank you', ru: 'спасибо', react: [] }], next: 'end' },
    ],
  }
}

/** Тот же диалог под новым свободным id: озвучка (вшитая + свежая voice) остаётся и помечается унаследованной, метка версии образца снимается */
export function copyAsNew(dialog, voice = {}, taken = []) {
  const { sampleRev: _rev, voice: own, ...rest } = JSON.parse(JSON.stringify(dialog))
  const map = markInherited({ ...(own ?? {}), ...(voice ?? {}) })
  return { ...rest, id: freeId(`${dialog.id || 'final'}-copy`, [...taken, dialog.id]), ...(Object.keys(map).length ? { voice: map } : {}) }
}
