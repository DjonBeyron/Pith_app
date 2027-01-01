import { FEED_LINES_OF } from '../../pitrace/intro/introLines.js'

import { STORY_LINES_OF } from '../../pitrace/intro/introStoryLines.js'

// Раскладка реплик «Знакомства» во вкладке «Голос»: три блока по ходу знакомства (лента → игра → после игры), внутри — части по моменту, реплики в порядке речи Пита.
// Чистая функция: rows — строки таблицы озвучки с id реплики (группа intro из useRaceVoiceTable).
const FEED_PARTS = [
  { title: 'Первое приглашение (слайд Пита после трёх роликов)', ids: FEED_LINES_OF.invite },
  { title: 'Повторное приглашение (на следующий день)', ids: FEED_LINES_OF.again },
  { title: 'После «Не сейчас»: вернуться можно', ids: FEED_LINES_OF.later },
]
const GAME_PARTS = [
  { title: 'Начало игры — отвечает голосом', ids: ['intro_start'] },
  { title: 'Начало игры — отвечает пальцами', ids: ['intro_start_tap'] },
  { title: 'Сразу после вводной: «не знаю» — это нормально (голосом / пальцами)', ids: ['intro_pass', 'intro_pass_tap'] },
  { title: 'Конец игры', ids: ['intro_done'] },
]

const S = STORY_LINES_OF
const AFTER_PARTS = [
  { title: 'Окно итога игры: Пит зовёт во вкладку «Моя память» (кнопка «Пойдём»)', ids: S.resultGo },
  { title: 'Рассказ в «Моей памяти» — по порядку', ids: S.story.flat() },
  { title: 'Про слова из игры: ошибок не было', ids: S.mistakesNone },
  { title: 'Про слова из игры: положил 1–3 слова (сами слова — текстом на экране)', ids: S.mistakesFew },
  { title: 'Про слова из игры: положил несколько слов', ids: S.mistakesMany },
  { title: 'Про слова из игры: ошибки только в словах для знакомства', ids: S.mistakesOwn },
  { title: 'Досрочный выход из игры: окно «Игра не закончена» (между двумя репликами звучит «Вернуться можно…» из блока ленты)', ids: S.aborted.filter(id => !Object.values(FEED_LINES_OF).flat().includes(id)) },
]

export function introVoiceBlocks(rows) {
  const by = new Map(rows.map(r => [r.id, r])), used = new Set()
  const parts = list => list.map(p => ({ title: p.title, rows: p.ids.map(id => by.get(id)).filter(Boolean) })).filter(p => p.rows.length)
  const block = (id, title, hint, list) => { const ps = parts(list); ps.forEach(p => p.rows.forEach(r => used.add(r.id))); return { id, title, hint, parts: ps, rows: ps.flatMap(p => p.rows) } }
  const feed = block('intro-feed', 'Знакомство → приглашение в ленте', 'Что Пит говорит на своём слайде в ленте, зовя в первую игру.', FEED_PARTS)
  const game = block('intro-game', 'Знакомство → первая игра', 'Что Пит говорит внутри первой игры «Встряхни память».', GAME_PARTS)
  const after = block('intro-after', 'Знакомство → после игры', 'Что Пит говорит после игры: приглашение в окне итога, рассказ во вкладке «Моя память» и окно при досрочном выходе.', AFTER_PARTS)
  const rest = rows.filter(r => !used.has(r.id)) // новая реплика каталога, которой ещё нет в раскладке, не теряется
  if (rest.length) { game.parts.push({ title: 'Прочее', rows: rest }); game.rows.push(...rest) }
  return [feed, game, after].filter(b => b.rows.length)
}
