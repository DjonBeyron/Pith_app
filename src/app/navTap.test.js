import { describe, it, expect, vi } from 'vitest'
import { navTapAction, profileTap, DOUBLE_TAP_MS } from './navTap.js'

describe('navTapAction', () => {
  it('нажатие на активную вкладку профиля = «домой» (назад из достижений/настроек)', () => {
    expect(navTapAction('profile', 'profile')).toBe('home')
  })
  it('нажатие на другую вкладку = переключение', () => {
    expect(navTapAction('feed', 'profile')).toBe('switch')
    expect(navTapAction('profile', 'rating')).toBe('switch')
    expect(navTapAction('admin', 'profile')).toBe('switch')
  })
})

describe('profileTap: «Профиль» и жесты админа', () => {
  const make = () => ({ setTab: vi.fn(), requestHome: vi.fn() })
  it('обычный пользователь: профиль сразу, на открытом профиле — «домой»; двойное нажатие ничего не меняет', () => {
    const h = make()
    expect(profileTap('feed', { ...h, now: 1000 })).toBe(1000)
    expect(h.setTab).toHaveBeenLastCalledWith('profile')
    expect(h.requestHome).not.toHaveBeenCalled()
    profileTap('profile', { ...h, lastTapAt: 1000, now: 1100 })
    expect(h.requestHome).toHaveBeenCalledTimes(1)
    expect(h.setTab).toHaveBeenLastCalledWith('profile')
  })
  it('админ: одиночное нажатие открывает «Админ» сразу', () => {
    const h = make()
    expect(profileTap('feed', { ...h, isRealAdmin: true, now: 1000 })).toBe(1000)
    expect(h.setTab).toHaveBeenLastCalledWith('admin')
    expect(h.requestHome).not.toHaveBeenCalled()
  })
  it('админ: второе нажатие в окне открывает профиль и сбрасывает время', () => {
    const h = make()
    const first = profileTap('feed', { ...h, isRealAdmin: true, now: 1000 })
    expect(profileTap('admin', { ...h, isRealAdmin: true, lastTapAt: first, now: 1000 + DOUBLE_TAP_MS })).toBeNull()
    expect(h.setTab).toHaveBeenLastCalledWith('profile')
  })
  it('админ: нажатие позже окна — снова «Админ»', () => {
    const h = make()
    profileTap('profile', { ...h, isRealAdmin: true, lastTapAt: 1000, now: 1000 + DOUBLE_TAP_MS + 1 })
    expect(h.setTab).toHaveBeenLastCalledWith('admin')
  })
})
