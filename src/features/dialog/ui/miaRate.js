// Темп речи Мии по уровню слуха ученика (разбор системы финалов, PLAN_PIT_DIALOG.md): тому, кто пока плохо понимает на слух, Мия говорит чуть медленнее.
// Уровень — модель ленты (shared/lib/level: ось ear 0…1); скорость ставит движок сцен (SceneRenderer rate: звук с сохранением высоты, рот и подписи идут в том же темпе). Чистая функция.
import { LOW_BELOW } from '../../../shared/lib/level/levelRules.js'

export const SLOW_RATE = 0.88
export const REPEAT_RATE = 0.75 // «Ещё раз»: Мия повторяет заметно медленнее (line.slow, dialogDirector.repeatAsk)

/** level — { ear: { level } } или null → 1 (обычный темп) либо SLOW_RATE (уровень слуха низкий) */
export const miaRate = level => (Number.isFinite(level?.ear?.level) && level.ear.level < LOW_BELOW ? SLOW_RATE : 1)
