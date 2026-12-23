import { Languages } from 'lucide-react'

// Кнопка перевода репетиции — ПОСТОЯННЫЙ слой экрана (владелец 2026-12-21: «после появления её никогда не скрываем»), не часть уезжающей фразы: стоит слева под фразой сверху и не пропадает при смене шага и ленты.
// ОДИН элемент .plsnTrMorph (lessonRun.js ведёт trMode): 'none' — её ещё нет; 'appear' — пилюля «Показать перевод» под фразой, пульсирует и пускает волны на всём объяснении Пита; 'morph' — тот же элемент сужается в кружок
// и едет на место (clip-path + translate); 'icon' — кружок. Нечего переводить (фразы нет, быстрая фраза, шаг без перевода) — кружок плавно становится серым и тусклым и не нажимается (idle), есть что — загорается. По вертикали едет к строке перевода (y — центр, px). Нажатие — зона .plsnTrHit 38 px.
export default function LessonTrDock({ y = null, mode = 'none', open = false, idle = false, pulse = false, blink = false, onToggle = null }) {
  const label = open ? 'Скрыть перевод' : 'Показать перевод'
  return (
    <div className="plsnTrDock" data-m={mode} style={y == null ? undefined : { '--ty': `${y - 11}px` }}>
      <span className="plsnTrMorph" data-m={mode} data-open={open ? '' : undefined} data-idle={idle ? '' : undefined} data-blink={blink && mode === 'icon' ? '' : undefined} data-pulse={pulse && mode === 'icon' && !open && !idle ? '' : undefined} aria-hidden="true" data-testid="lesson-tr-big">
        <i className="plsnTrO" /><i className="plsnTrF" />
        <span className="plsnTrIn"><i><Languages size={14} /></i><b>Показать перевод</b></span>
      </span>
      <button type="button" className="plsnTrHit" disabled={mode !== 'icon' || idle} tabIndex={mode === 'icon' && !idle ? 0 : -1} aria-pressed={open} aria-label={label} onClick={() => onToggle?.()} data-testid="lesson-tr" />
    </div>
  )
}
