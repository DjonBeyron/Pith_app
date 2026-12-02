import { useEffect } from 'react'

// Экранная клавиатура iPhone не должна закрывать поле ответа текстом: панель стоит у нижнего края, а клавиатура поверх неё. Высота клавиатуры = innerHeight − visualViewport.height −
// offsetTop — пишется переменной --dlg-kb на корне экрана (панель: bottom: var(--dlg-kb)). Сцена при этом НЕ двигается (панель лежит поверх неё). Без state: React клавиатуру не видит.
export function useKeyboardInset(rootRef) {
  useEffect(() => {
    const vv = typeof window !== 'undefined' ? window.visualViewport : null
    const el = rootRef.current
    if (!vv || !el) return undefined
    const apply = () => el.style.setProperty('--dlg-kb', `${Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))}px`)
    apply()
    vv.addEventListener('resize', apply)
    vv.addEventListener('scroll', apply)
    return () => { vv.removeEventListener('resize', apply); vv.removeEventListener('scroll', apply); el.style.removeProperty('--dlg-kb') }
  }, [rootRef])
}
