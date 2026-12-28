// Диалоги, по которым ходят тесты walk*.test.js: образцы (оба визита, где есть второй) и пробный финал «Завтрак»
import { MIKAFE } from '../engine/mikafeSample.js'
import { MIKAFE_PARTS } from '../engine/mikafeParts.js'
import { MIKAFE_EASY } from '../engine/mikafeEasy.js'
import { breakfastFinal } from '../data/breakfastFinal.js'
import { visitDialog } from '../revisit/dialogRevisit.js'
import { migrateDialog } from '../data/migrateDialog.js'

const BASE = { MIKAFE, MIKAFE_PARTS, MIKAFE_EASY, breakfast: breakfastFinal() }

/** [имя, диалог визита, исходный диалог (по нему озвучка)] */
export const SAMPLES = Object.entries(BASE).flatMap(([name, source]) => {
  const base = migrateDialog(source)
  return [[name, visitDialog(source, 1) ?? base, base], ...(visitDialog(source, 2) ? [[`${name} визит 2`, visitDialog(source, 2), base]] : [])]
})
