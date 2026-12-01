// Что делает нажатие на кнопку нижней панели: на уже активной вкладке —
// «домой» (назад из подэкрана этой вкладки), на другой — просто переключение.
export function navTapAction(activeTab, tappedTab) {
  return activeTab === tappedTab ? 'home' : 'switch'
}

// Нажатие на «Память»: отметить первое нажатие (вкладка перестаёт мерцать), на уже активной — «домой»
// (назад из списка слов), затем переключить на неё
export function learnTap(activeTab, { setTab, requestHome, onMemoryTap }) {
  onMemoryTap?.()
  if (navTapAction(activeTab, 'learn') === 'home') requestHome()
  setTab('learn')
}

// Нажатие на «Профиль». Обычному пользователю — профиль (на уже открытом ещё и «домой», назад из подэкрана).
// Настоящему админу кнопки «Админ» в панели нет: ОДИНОЧНОЕ нажатие на «Профиль» открывает «Админ», ДВОЙНОЕ (второе в пределах
// DOUBLE_TAP_MS) — профиль. Первое нажатие не ждёт второго — админка открывается сразу. Возвращает время нажатия для следующего
// вызова (null после двойного).
export const DOUBLE_TAP_MS = 350

export function profileTap(activeTab, { setTab, requestHome, isRealAdmin = false, lastTapAt = null, now = Date.now() }) {
  if (!isRealAdmin) {
    if (navTapAction(activeTab, 'profile') === 'home') requestHome()
    setTab('profile')
    return now
  }
  if (lastTapAt != null && now - lastTapAt <= DOUBLE_TAP_MS) {
    setTab('profile')
    return null
  }
  setTab('admin')
  return now
}
