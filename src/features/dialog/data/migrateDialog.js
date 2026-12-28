// Мягкий перенос при чтении: сохранённая копия «Микафе» старого формата (без dialog.texts) получает тексты и правила, которые раньше брались из кода по id, — играет как прежде.
// Новые копии и чужие финалы не трогаются. Повторный вызов ничего не меняет. Чистая функция, без React.
import { MIKAFE_ID, BRIEF_STEPS } from '../engine/mikafeBrief.js'
import { MIKAFE_TEXTS, MIKAFE_NAMES, MIKAFE_ORDER, MIKAFE_INTENTS, MIKAFE_OUTRO, MIKAFE_REVISIT } from '../engine/mikafeData.js'

const done = new WeakMap()

function upgrade(d) {
  const answers = new Set((d.turns ?? []).flatMap(t => (t.intents ?? []).map(i => i.id)))
  const intents = (d.wish?.intents ?? MIKAFE_INTENTS).filter(id => answers.has(id))
  const steps = d.scene?.brief?.steps?.length ? { brief: { ...d.scene.brief, steps: BRIEF_STEPS } } : {} // список задач копии раньше всегда брался из кода
  const out = {
    ...d,
    texts: { ...MIKAFE_TEXTS },
    scene: { ...d.scene, ...steps, names: MIKAFE_NAMES, pickup: d.scene?.pickup ?? 'pizzaBox' },
    wish: { ...d.wish, ...MIKAFE_ORDER, ...(intents.length ? { intents } : {}) },
    outro: { ...d.outro, ...MIKAFE_OUTRO },
  }
  if (d.revisit?.turns?.some(t => t.id === 'drinks')) out.revisit = { ...MIKAFE_REVISIT, ...d.revisit }
  return out
}

export function migrateDialog(dialog) {
  if (dialog?.id !== MIKAFE_ID || dialog.texts) return dialog
  if (!done.has(dialog)) done.set(dialog, upgrade(dialog))
  return done.get(dialog)
}
