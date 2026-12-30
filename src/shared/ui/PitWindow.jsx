import PitAvatar from './PitAvatar.jsx'
import '../../styles/pit-window.css'

// Единый вид окон Пита (знакомство, 2026-12-30): фон с узором игры «Встряхни память», Пит слева в кружке, его слова — в «облачке»
// как реплика (без заголовков), одна главная салатовая кнопка, второе действие — текстовой ссылкой.
// variant: 'slide' — на весь слайд ленты; 'sheet' — окно поверх экрана (появление popSpringIn; closing — схлопывание hudPopOut,
//   его считает хозяин: app/hudPopupState.useHudPopupExit); 'plate' — маленькая плашка-кнопка (одна строка, вся нажимается).
// lines — реплики Пита (строка или массив: каждая — своё облачко, последняя — «текущая»);
// main / link — { label, onClick, testid, disabled }; children — доп. строка между репликами и кнопками (например, «+N XP»).
export default function PitWindow({ variant = 'sheet', lines, main = null, link = null, closing = false, testid, label = 'Пит', children = null }) {
  const list = (Array.isArray(lines) ? lines : [lines]).filter(Boolean)
  if (variant === 'plate') {
    return (
      <button type="button" className={`pitWin pitWin--plate${closing ? ' pitWin--out' : ''}`} onClick={main?.onClick} data-testid={testid}>
        <span className="pitWinPit"><PitAvatar size={28} /></span>
        <span className="pitWinPlateText">{list[0]}</span>
      </button>
    )
  }
  const card = (
    <div className={`pitWin pitWin--${variant}${closing ? ' pitWin--out' : ''}`} role={variant === 'sheet' ? 'dialog' : 'group'} aria-label={label} data-testid={testid} onClick={e => e.stopPropagation()}>
      <div className="pitWinRow">
        <span className="pitWinPit"><PitAvatar size={56} /></span>
        <div className="pitWinBubbles" aria-live="polite">
          {list.map((text, i) => <p key={`${i}:${text}`} className={`pitWinBubble${i === list.length - 1 ? ' pitWinBubble--now' : ''}`}>{text}</p>)}
        </div>
      </div>
      {children}
      {(main || link) && (
        <div className="pitWinActs">
          {main && <button type="button" className="pitWinMain" onClick={main.onClick} disabled={!!main.disabled} data-testid={main.testid}>{main.label}</button>}
          {link && <button type="button" className="pitWinLink" onClick={link.onClick} data-testid={link.testid}>{link.label}</button>}
        </div>
      )}
    </div>
  )
  return variant === 'sheet' ? <div className="pitWinBack">{card}</div> : card
}
