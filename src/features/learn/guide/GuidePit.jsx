import { memo } from 'react'
import { characterSprite } from '../../scene/v2/sprites/spriteRegistry.js'
import { renderTree } from '../../scene/v2/renderTree.js'

// Пит-проводник: ГОЛОВА штатного маскота (тот же спрайт, что в сценах и на слайде ленты — ассеты не копируются) без туловища и хвоста,
// под ней дымка-хвостик, как у привидения. Моргание и покачивание — стили memory-guide.css; рот пишет драйвер сцен (mouthDriver.setMouth)
// прямо в узел [data-part="cat"] — React его не перерисовывает (memo без пропсов).
const PIT = { kind: 'cat', gender: 'male', name: 'Пит', skin: 'kit', pupilReaction: true, extraFace: true }
const BODY_PARTS = new Set(['tail', 'body'])
let head = null
function headTree() {
  if (!head) {
    const cat = characterSprite(PIT).build({ palette: PIT.palette, stripes: true, emotion: 'happy', flip: false, face: 'base', pupilReaction: true, extraFace: true, apron: false })
    head = { ...cat, children: cat.children.filter(c => !BODY_PARTS.has(c.attrs?.['data-part'])) }
  }
  return head
}

// Коробка: голова маскота занимает x 14…170, y 22…140 (коробка спрайта 200×240); ниже — дымка до y 196
function GuidePit() {
  return (
    <svg className="mgHead" viewBox="4 12 176 190" aria-hidden="true">
      <defs>
        <linearGradient id="mgWispFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9353dd" />
          <stop offset="0.55" stopColor="#bc82fa" stopOpacity="0.7" />
          <stop offset="1" stopColor="#bc82fa" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path className="mgWisp" fill="url(#mgWispFill)" d="M50 116 C54 146 66 158 76 172 C82 182 74 192 62 194 C84 202 104 194 108 176 C114 160 130 146 134 116 Z" />
      {renderTree(headTree())}
    </svg>
  )
}
export default memo(GuidePit)
