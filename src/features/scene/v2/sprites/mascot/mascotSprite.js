import { el, part } from '../svgTree.js'
import { parseMarkup, findByClass, walk, cloneTrees } from './markupTree.js'
import { MASCOT_PACKS, BASE_FACE, isSkin, isFaceOf } from './mascots.js'
import { mouthShapeFor } from './mascotMouth.js'

// Маскот (кот Пит, кошка Мия) как спрайт конструктора: то же дерево svgTree и те же именованные части, что у обычного кота
// (tail / body / head / eyes / mouth) и те же CSS-классы cat-tail / cat-body / cat-head / cat-eyes — дыхание, покачивание головы,
// моргание и хвост идут общими стилями scene-v2-cat.css. Отличия:
//   • рот — не три виземы, а четыре узла (mm, mt, mf, ml) с таблицей из 9 форм Rhubarb: форму пишет mascotMouth.js прямо в DOM;
//   • лицо — состояние (face): глаза + брови + декор + рот в покое + наклон головы + реакция зрачка, подставляются в дерево
//     при сборке (смена реплики перерисовывает кота, как смена эмоции у обычного);
//   • реакция зрачков (pupilReaction) — масштаб зрачка по состоянию и пульс сердечек; extraFace=false — только обычное лицо.
// Спрайт в коробке 200×240, как у кота; родная сторона взгляда — влево (поэтому зеркалится левый персонаж, а не правый).

const parsed = new Map() // skin -> разобранный пакет (деревья), разбор один раз

function parsedPack(skin) {
  let p = parsed.get(skin)
  if (!p) {
    const src = MASCOT_PACKS[skin]
    p = {
      tail: parseMarkup(src.tail), body: parseMarkup(src.body), head: parseMarkup(src.head),
      states: Object.fromEntries(Object.entries(src.states).map(([k, s]) => [k, {
        eyes: parseMarkup(s.eyes), brows: parseMarkup(s.brows), deco: parseMarkup(s.deco),
      }])),
    }
    parsed.set(skin, p)
  }
  return p
}

// Заменяет пустую группу-контейнер (brows / dc) её содержимым: пустая группа в DOM не нужна
function fillContainer(trees, cls, kids) {
  const i = trees.findIndex(t => (t.attrs.class ?? '').split(' ').includes(cls))
  if (i >= 0) { trees.splice(i, 1, ...kids); return }
  for (const t of trees) fillContainer(t.children, cls, kids)
}

function setPupils(eyes, st, pupilReaction, isLove) {
  const [sx, sy] = pupilReaction ? st.pupil : [1, 1]
  walk(eyes, t => {
    if (!(t.attrs.class ?? '').split(' ').includes('pu')) return
    delete t.attrs['data-x']; delete t.attrs['data-y'] // центр зрачка в DOM не нужен: масштаб идёт вокруг fill-box
    // Масштаб вокруг центра зрачка: CSS у .pu задаёт transform-box: fill-box и transform-origin 50% 50% (scene-v2-cat.css), поэтому
    // достаточно scale(); так же складываются translate (взгляд) и scale (расширение) «живого Пита v2» — fill-box центр = (data-x, data-y)
    if (sx !== 1 || sy !== 1) t.attrs.transform = `scale(${sx} ${sy})`
    if (pupilReaction && isLove) t.attrs.class = 'pu mx-pulse'
  })
}

// Глаза ближе друг к другу (пак: eyeShift, единицы пака; Мия — 6, владелец 2026-11-19 «чуточку ближе»): узлы глаз идут подряд, первая половина — один глаз, вторая — другой;
// каждый глаз — в свою группу со сдвигом по x навстречу. Зрачки и их взгляд (CSS внутри группы) не страдают. Без eyeShift (у Пита) дерево глаз не меняется
function shiftEyes(eyes, d) {
  if (!d || eyes.length < 2 || eyes.length % 2) return eyes
  const h = eyes.length / 2
  return [el('g', { transform: `translate(${d} 0)` }, eyes.slice(0, h)), el('g', { transform: `translate(${-d} 0)` }, eyes.slice(h))]
}

// Начальная форма рта в дереве: закрытый рот состояния лица (или форма Rhubarb для превью с mouth half / open)
function setMouth(head, skin, face, shape) {
  const e = mouthShapeFor(skin, face, shape)
  const set = (cls, attrs) => { const n = findByClass(head, cls); if (n) Object.assign(n.attrs, attrs) }
  set('mm', { d: e.m.d, fill: e.m.fill, strokeWidth: e.m.sw })
  set('mt', { d: e.t }); set('mf', { d: e.f })
  set('ml', e.l ? { d: e.l.d, strokeWidth: e.l.sw } : { d: '' })
}

// Четыре узла рта (mm, mt, mf, ml) без общей группы (у Мии они лежат прямо в голове) — оборачиваем в <g class="mouth">, как у Пита:
// «живой Пит v2» масштабирует широкие формы от группы рта (scene-v2-pit.css), и поиск частей по классам остаётся прежним. +1 узел
function wrapMouth(head) {
  const MOUTH = ['mm', 'mt', 'mf', 'ml']
  const isMouth = t => MOUTH.includes(t.attrs?.class)
  let found = null
  walk(head, t => { if (!found && t.children?.some(isMouth)) found = t })
  const kids = found ? found.children : head
  const i = kids.findIndex(isMouth)
  if (i < 0) return null
  let j = i
  while (j < kids.length && isMouth(kids[j])) j++
  const group = el('g', { class: 'mouth' }, kids.slice(i, j))
  kids.splice(i, j - i, group)
  return group
}

// Полное дерево маскота. flip — персонаж справа (взгляд влево): у маскотов это «родная» сторона
// Фартук бариста (apron, сцена кафе финала): лямки у шеи, нагрудник, бейджик «Mia» и строчка; лежат в теле ПОД ошейником (он поверх), над стойкой видны лямки и верх нагрудника. Координаты пакета Мии
const APRON = [
  { tag: 'path', attrs: { d: 'M214 418C208 436 207 452 211 470L226 466C224 452 227 436 234 424ZM386 418C392 436 393 452 389 470L374 466C376 452 373 436 366 424Z', fill: '#c9885a', stroke: '#7a4a2b', strokeWidth: '3', strokeLinejoin: 'round' }, children: [] },
  { tag: 'path', attrs: { d: 'M211 440H389C394 490 404 530 410 575H190C196 530 206 490 211 440Z', fill: '#fff1d6', stroke: '#7a4a2b', strokeWidth: '4', strokeLinejoin: 'round' }, children: [] },
  // бейджик с именем на нагруднике, слева для зрителя (владелец 2026-12-10: имя убрано из облачка): белая табличка и «Mia»
  { tag: 'rect', attrs: { x: '324', y: '456', width: '50', height: '21', rx: '5', fill: '#fff', stroke: '#7a4a2b', strokeWidth: '2' }, children: [] },
  { tag: 'text', attrs: { x: '349', y: '472', transform: 'translate(698 0) scale(-1 1)', fontSize: '16', fontWeight: '800', textAnchor: 'middle', fill: '#5b3fd6', fontFamily: 'Montserrat, sans-serif', children: 'Mia' }, children: [] }, // Мия в сцене отражена (смотрит на зрителя слева направо) — текст отражён обратно, чтобы читался
  { tag: 'path', attrs: { d: 'M204 512H396', stroke: '#c9885a', strokeWidth: '3', strokeDasharray: '7 5', strokeLinecap: 'round', fill: 'none' }, children: [] }, // строчка
]
function withApron(body) {
  const i = body.findIndex(t => t.attrs.fill === '#bc82fa') // ошейник
  return i < 0 ? body : [...body.slice(0, i), ...APRON.map(t => ({ ...t, attrs: { ...t.attrs } })), ...body.slice(i)]
}

export function buildMascot(skin, { face = BASE_FACE, flip = false, pupilReaction = true, extraFace = true, mouth = 'closed', apron = false } = {}) {
  if (!isSkin(skin)) throw new Error(`Неизвестный маскот '${skin}'`)
  const pack = MASCOT_PACKS[skin]
  const name = extraFace && isFaceOf(skin, face) ? face : BASE_FACE
  const st = pack.states[name]
  const p = parsedPack(skin)
  const head = cloneTrees(p.head)
  const eyes = cloneTrees(p.states[name].eyes)
  fillContainer(head, 'brows', cloneTrees(p.states[name].brows))
  fillContainer(head, 'dc', cloneTrees(p.states[name].deco))
  const mouthGroup = findByClass(head, 'mouth') ?? wrapMouth(head) // у Мии рот лежит прямо в голове — оборачиваем сами (+1 узел)
  if (mouthGroup) mouthGroup.attrs = { 'data-part': 'mouth', ...mouthGroup.attrs } // data-part первым — так же пишет part()
  if (st.mouth || mouth !== 'closed') setMouth(head, skin, name, mouth)
  setPupils(eyes, st, pupilReaction, name === 'love')

  const [bx, by] = pack.tailBase
  const faceKids = [...head, part('eyes', { class: 'cat-eyes' }, shiftEyes(eyes, pack.eyeShift))]
  // Слой наклона головы есть ВСЕГДА (а не только у лиц с наклоном): иначе при смене лица у головы меняется состав детей, она перемонтируется,
  // а наклон прыгает сразу на несколько градусов. Постоянный слой + CSS-переход (.mx-tilt) — наклон плавно доезжает за 0,3 с
  const headKids = [el('g', { class: 'mx-tilt', style: `transform:rotate(${st.tilt}deg)` }, faceKids)]
  const { k, tx, ty } = pack.fit
  return el('g', {
    'data-part': 'cat', 'data-skin': skin, 'data-gender': pack.gender, 'data-face': name, 'data-mouth': mouth, class: 'cat',
    transform: `${flip ? '' : 'translate(200 0) scale(-1 1) '}translate(${tx} ${ty}) scale(${k})`,
  }, [
    part('tail', { transform: `translate(${bx} ${by})` }, [el('g', { class: 'cat-tail' }, cloneTrees(p.tail))]),
    part('body', { class: 'cat-body' }, apron && skin === 'mia2' ? withApron(cloneTrees(p.body)) : cloneTrees(p.body)),
    part('head', { class: 'cat-head' }, headKids),
  ])
}
