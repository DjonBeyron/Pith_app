import { boolRow, noDataRow } from './launchRows.js'
import { isShortLadder } from '../ladder/ladderPreset.js'

// Условие «Первая игра новичка» в общем счёте вкладки «Запуск»: готово, если игра-знакомство собирается (своя лесенка или
// автоподбор). Связывает два раздела вкладки: озвучил и сохранил слова игры — счёт условий вырос на одно.
export const INTRO = {
  title: 'Первая игра новичка',
  why: 'Новый человек при первом входе играет короткую «Встряхни память»: так он знакомится с приложением, а оно понимает его уровень и подстраивает ленту. Пока игра не собирается, новичку её не предлагают.',
}
const TODO = 'Настрой в разделе «Первая игра новичка» выше: слова → озвучка → сохранить.'

/** now — ladderForm.ladderNow ({ ok }); null — слова игры ещё загружаются */
export function introRow(now) {
  if (!now) return noDataRow(INTRO, 'intro', 'bool', 'слова игры ещё загружаются')
  const row = boolRow(INTRO, 'intro', !!now.ok, { items: [], hint: now.ok ? '' : TODO })
  // Игра собирается, но своя лесенка короче 15 слов: условие выполнено (в счёт входит), а строка остаётся на виду жёлтой — «стоит поправить»
  const short = now.ok && now.source === 'setting' && Array.isArray(now.words) && isShortLadder(now.words)
  return short ? { ...row, soft: true, note: `Слов в игре ${now.words.length}. Для точной оценки уровня нужно 15 — по три на ступень: нажми «Дополнить до 15 слов» в разделе «Первая игра новичка» выше.` } : row
}
