// Шлюз качества финала-диалога (pit-dialog): ОДНА команда перед тем, как отдавать финал пользователю или записывать его в модуль.
//   node scripts/final-gate.mjs файл.json
// Принимает: экспорт редактора финала (сам диалог или обёртка с полем pitDialog / final.pitDialog / script.pitDialog) и файлы из ветки logs —
// pithy-final-<id>.json (сам диалог) и pithy-final-notes-<id>.json (диалог в поле dialog). Проверяет: JSON читается; линтер финала (validateDialog: сцена, обвязка, репетиция —
// свод правил src/features/dialog/rules/finalRules.js); круговой путь холста (диалог → ноды → диалог без потерь). Выход 0 — замечаний нет (предупреждения тоже считаются), 1 — есть что исправить.
import { readFileSync } from 'node:fs'
const store = new Map()
globalThis.localStorage ??= { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) }
const { parseDialogJson } = await import('../src/features/dialog/dialogImport.js')
const { roundTripProblems } = await import('../src/features/dialog/canvas/finalRoundTripCheck.js')
const { lessonOf } = await import('../src/features/dialog/lesson/lessonScript.js')
const { FINAL_RULES_VERSION } = await import('../src/features/dialog/rules/finalRules.js')

const [path] = process.argv.slice(2)
if (!path) { console.error('Использование: node scripts/final-gate.mjs финал.json'); process.exit(1) }
let text
try { text = readFileSync(path, 'utf8') } catch (e) { console.error('❌ Файл не читается:', e.message); process.exit(1) }
const { dialog, error, problems } = parseDialogJson(text)
if (error || !dialog) { console.error(`❌ ${error ?? 'Файл пустой: диалога нет'}`); process.exit(1) }

const all = [...problems, ...(problems.some(p => p.level === 'error') ? [] : roundTripProblems(dialog))] // круговой путь холста — только у диалога без ошибок: битая ссылка на ход и так не переживёт холст
const errors = all.filter(p => p.level === 'error'), warns = all.filter(p => p.level !== 'error')
const lesson = lessonOf(dialog)
console.log(`Финал «${dialog.id ?? '?'}» (${dialog.title ?? 'без названия'}): ходов ${dialog.turns?.length ?? 0}${dialog.revisit?.turns?.length ? `, второй визит — ${dialog.revisit.turns.length}` : ''}; чат до сцены — ${Array.isArray(dialog.intro) && dialog.intro.length ? `свой (${dialog.intro.length})` : 'стандартный'}; репетиция — ${lesson ? `${lesson.steps.length} шагов` : 'нет'}; свой разбор — ${Object.keys(dialog.outro ?? {}).length} заготовок; озвучено реплик — ${Object.keys(dialog.voice ?? {}).length}. Свод правил v${FINAL_RULES_VERSION}`)
if (!all.length) { console.log('✅ Шлюз пройден: замечаний нет'); process.exit(0) }
const line = (p, i) => console.log(`${i + 1}. ${p.path ? `${p.path}: ` : ''}${p.text}`)
if (errors.length) { console.log(`❌ Ошибок: ${errors.length}\n`); errors.forEach(line) }
if (warns.length) { console.log(`${errors.length ? '\n' : ''}⚠ Предупреждений: ${warns.length}\n`); warns.forEach(line) }
process.exit(1)
