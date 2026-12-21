import { memo, useEffect, useRef, useState } from 'react'
import { Check, Heart } from 'lucide-react'
import pitHead from '../../../shared/assets/pitHead.webp'
import './pitHeadPreload.js'

// Пит «на связи» в сцене финала (владелец 2026-12-11): аватар в правом верхнем углу (голова в кружке, уши и зелёная точка «онлайн» выходят за кружок) и его ПРОСЬБА —
// свой интерес Пита в сцене (dialog.scene.brief). В начале сцены просьба пару секунд видна плашкой под аватаром (up), потом сжимается в него; тап по аватару показывает
// её снова (open), тап мимо — прячет. steps — просьба по шагам [{ ru, done }] (engine/dialogBrief.js): мини-список дел с зелёными галочками. Шаг закрыт — окно со ВСЕМ списком
// открывается само на FLASH_MS: галочка шага зеленеет, текст зачёркивается тонкой линией, а Пит радуется (сердечки в глазах и над головой, .is-love); окно уходит само или по тапу в любое место экрана,
// лицо Пита снова обычное (владелец 2026-12-19). Аватар лежит ВНУТРИ окна, в его правом верхнем углу. Подсказок, чата и «Пит, помоги» здесь больше нет: помощь ученику — варианты ответа после заминки и перевод слова по тапу.
const FLASH_MS = 3400

function PitTask({ task = null, steps = null, up = false, open = false, onToggle, hold = false, onShow = null }) {
  const toggleRef = useRef(onToggle)
  useEffect(() => { toggleRef.current = onToggle })
  const doneKey = steps?.map(s => (s.done ? 1 : 0)).join('') ?? ''
  const wasKey = useRef(doneKey)
  const [flash, setFlash] = useState(null) // только что закрытые шаги: { key, fresh: Set(номера) } — окно списка открыто само, Пит радуется
  useEffect(() => {
    const was = wasKey.current
    wasKey.current = doneKey
    const fresh = [...doneKey].map((c, k) => (c === '1' && was[k] !== '1' ? k : -1)).filter(k => k >= 0)
    if (!fresh.length) return undefined
    setFlash({ key: doneKey, fresh: new Set(fresh) })
    const t = setTimeout(() => setFlash(null), FLASH_MS)
    return () => clearTimeout(t)
  }, [doneKey])
  const auto = !!flash && !hold
  useEffect(() => {
    if (!open && !auto) return undefined
    const onDown = e => { if (auto) setFlash(null); else if (!e.target.closest?.('.dlgPit')) toggleRef.current?.() } // окно «шаг выполнен» уходит по тапу в любое место; открытое рукой — по тапу мимо. Сам тап не глушим
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [open, auto])
  const shown = !!task && (up || open || auto) && !hold // hold — на экране сообщения Пита (PitToasts): окно задач уступает им место
  const want = shown
  const toasts = useRef(onShow)
  useEffect(() => { toasts.current = onShow })
  useEffect(() => { if (want) toasts.current?.() }, [want]) // окно задач показалось — сообщения Пита плавно уходят
  return (
    <div className={`dlgPit${auto ? ' is-love' : ''}`}>
      {task && (
        <div className={`dlgPitTask${shown ? ' is-up' : ''}`} role="status" aria-hidden={!shown} data-testid="dialog-pit-task">
          <b>Просьба от Пита</b>
          {steps?.length ? <ul className="dlgPitSteps">{steps.map((s, i) => <li key={i} data-done={s.done ? '' : undefined} data-new={flash?.fresh.has(i) ? '' : undefined}><i aria-hidden="true">{s.done && <Check size={11} strokeWidth={3.6} />}</i><span><em>{s.ru}</em><span className="dlgStrike" aria-hidden="true"><em>{s.ru}</em></span></span></li>)}</ul> : task}
        </div>
      )}
      <button type="button" className="dlgPitBtn" onClick={task ? onToggle : undefined} aria-label="Просьба от Пита" aria-expanded={shown} data-popup-pass="" data-testid="dialog-pit">
        <span className="dlgPitRing" aria-hidden="true" />
        <span className="dlgPitHead" aria-hidden="true"><img src={pitHead} alt="" draggable={false} decoding="async" />{auto && <span className="dlgPitEyes"><Heart size={11} fill="currentColor" strokeWidth={0} /><Heart size={11} fill="currentColor" strokeWidth={0} /></span>}</span>
        {auto && <span className="dlgPitHearts" aria-hidden="true"><Heart size={10} fill="currentColor" strokeWidth={0} /><Heart size={8} fill="currentColor" strokeWidth={0} /><Heart size={9} fill="currentColor" strokeWidth={0} /></span>}
        <span className="dlgPitDot" aria-hidden="true" />
      </button>
    </div>
  )
}

export default memo(PitTask)
