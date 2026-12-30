import PitWindow from '../../../shared/ui/PitWindow.jsx'
import { INTRO_TEXTS } from '../../../shared/lib/intro/introTexts.js'
import '../../../styles/intro-feed.css'

// Плашка «Пит ждёт: сыграем?» наверху ленты (знакомство отложено): маленькая, не закрывает кнопки слайда, по тапу — игра.
// plate — { onPlay } или null (useIntroFeed().plate: на самом слайде Пита плашки нет).
export default function IntroPlate({ plate }) {
  if (!plate) return null
  return <div className="introPlate"><PitWindow variant="plate" testid="intro-plate" lines={INTRO_TEXTS.plate} main={{ onClick: plate.onPlay }} /></div>
}
