import { useEffect, useState } from 'react'

// Лого стартового сплэша уже улетело (событие pithy:splash-gone из index.html; флаг window.__pithySplashGone — если улетело
// до монтирования оболочки). Пока оно на экране, ленту не паузим (сплэш снимается по первому кадру видео, и на паузе он
// висел бы до страховки в 3.5 секунды), окно серии не «готово», а знакомство не зовёт (features/intro). Вынесено из ShellV2.jsx
export function useSplashGone() {
  const [gone, setGone] = useState(() => !!window.__pithySplashGone)
  useEffect(() => {
    if (gone) return undefined
    const onGone = () => setGone(true)
    window.addEventListener('pithy:splash-gone', onGone)
    return () => window.removeEventListener('pithy:splash-gone', onGone)
  }, [gone])
  return gone
}
