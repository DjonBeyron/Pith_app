// Сборка словаря уровней для формы «Лесенка первой игры» (Админ → «Запуск»): CSV словаря CEFR-J → компактный JSON.
// Источник: CEFR-J Wordlist Version 1.5, сост. Yukio Tono (Tokyo University of Foreign Studies), файл
// cefrj-vocabulary-profile-1.5.csv из https://github.com/openlanguageprofiles/olp-en-cefrj (условия: бесплатно для исследований
// и коммерческого использования при корректной ссылке на источник; авторские права — Tono Laboratory, TUFS).
// Файл Octanove C1/C2 из того же репозитория НЕ берём: у него лицензия CC BY-SA (требует распространять производное так же).
// Запуск: node scripts/build-cefr-words.mjs путь/к/cefrj-vocabulary-profile-1.5.csv
// Результат: src/features/admin/ladder/cefr/cefrj-words.json — { source, A1, A2, B1, B2 }: слова уровня одной строкой через «|».
// У слова с несколькими частями речи берётся самый низкий уровень; варианты написания через «/» — отдельные слова.
import { readFileSync, writeFileSync } from 'node:fs'

const LEVELS = ['A1', 'A2', 'B1', 'B2']
const src = process.argv[2]
if (!src) { console.error('Укажи путь к cefrj-vocabulary-profile-1.5.csv'); process.exit(1) }
const best = new Map()
for (const line of readFileSync(src, 'utf8').split(/\r?\n/).slice(1)) {
  const [head, , level] = line.split(',')
  const rank = LEVELS.indexOf(level)
  if (!head || rank < 0) continue
  for (const v of head.split('/')) {
    const w = v.trim().toLowerCase().replace(/[’‘`]/g, "'")
    if (!/^[a-z][a-z0-9' -]*$/.test(w)) continue
    if (!best.has(w) || rank < best.get(w)) best.set(w, rank)
  }
}
const out = { source: 'CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies. http://www.cefr-j.org/ (via github.com/openlanguageprofiles/olp-en-cefrj)' }
for (const [i, l] of LEVELS.entries()) out[l] = [...best].filter(([, r]) => r === i).map(([w]) => w).sort().join('|')
const file = new URL('../src/features/admin/ladder/cefr/cefrj-words.json', import.meta.url)
writeFileSync(file, JSON.stringify(out) + '\n')
console.log(`слов: ${best.size} (${LEVELS.map(l => `${l} ${out[l].split('|').length}`).join(', ')}) → ${file.pathname}`)
