import { useSyncExternalStore } from 'react'

// Какое окно «?» сейчас открыто на вкладке «Запуск» — одно на всю вкладку: открыл другое — прежнее закрылось.
let openId = null
const subs = new Set()
const emit = () => subs.forEach(fn => fn())
const subscribe = fn => { subs.add(fn); return () => subs.delete(fn) }

export const openHelp = id => { openId = id; emit() }
export const closeHelp = () => { if (openId !== null) { openId = null; emit() } }
/** Открыто ли окно с этим id */
export const useHelpOpen = id => useSyncExternalStore(subscribe, () => openId === id, () => false)
